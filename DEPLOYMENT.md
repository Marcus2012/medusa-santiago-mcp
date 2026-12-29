# Despliegue Contabo/Coolify — Medusa Santiago Commerce

## Plan vigente — 2026-12-29

Medusa Community **2.25.6**, ya instalado, se desplegará en **Contabo mediante Coolify**, proyecto **GARPE-Ecommerce**. API/Admin compartirán `https://commerce.articulosreligiososgarpe.com`, puerto interno **9000**, modo **shared** autorizado explícitamente para demo. PostgreSQL permanece en Railway con TLS verificado; Redis será un recurso nuevo de Coolify con volumen/AOF, en la misma red privada.

**Guía operativa completa, campos y variables exactos: [COOLIFY_RUNBOOK.md](docs/COOLIFY_RUNBOOK.md).** Plantilla: [.env.coolify.example](.env.coolify.example). Auditoría: [COOLIFY_AUDIT.md](docs/COOLIFY_AUDIT.md). Resultados: [VALIDATION.md](VALIDATION.md).

No se necesita Docker local ni PostgreSQL local. `compose.yaml` y `Dockerfile.dev` se conservan como antecedentes y no se usan para este despliegue. No se reinstala Medusa ni se añade frontend; Next.js/FastAPI/Rust/MCP permanecen en Cloud Run.

| Configuración principal | Valor |
| --- | --- |
| Build strategy | Dockerfile desde GitHub |
| Contexto / Base Directory | Raíz `/` |
| Dockerfile | `Dockerfile` de la raíz |
| Build stage | `runtime` |
| Puerto interno / Ports Exposes | `9000`, sin mapear puerto fijo del host |
| Dominio | `https://commerce.articulosreligiososgarpe.com`, puerto destino 9000 |
| Comando de inicio | ENTRYPOINT de la imagen, sin overrides |
| Pre/post deployment | Vacíos: ninguna migración automática |
| Variables | Solo runtime, buildtime desactivado; secretos literales/bloqueados |
| Healthcheck CMD | `node /app/ops/healthcheck.cjs` |
| Volumen de imágenes demo | `/app/apps/backend/static`, exclusivo del nuevo recurso |

Primer despliegue con `APP_MAINTENANCE_MODE=true`: contenedor operativo para Terminal, sin inicializar Medusa ni conectar bases. `/health` responde 503 deliberadamente y el probe usa `/maintenance/ready`. Tras autorización para destino/backup, ejecutar preflight/migración con el wrapper documentado. Solo después poner mantenimiento en `false` y redeploy. El Medusa activo utiliza su `/health` oficial y Admin `/app`.

Migraciones **no ejecutadas** ni autorizadas por este cambio. La preparación local no toca servidores/BD, no publica GitHub y no modifica servicios existentes. La comprobación TLS/CA/SAN Railway, construcción/arranque de la imagen Linux y pruebas remotas siguen pendientes del operador autorizado. `shared` y Redis TCP privado están limitados a `APP_DEMO_MODE=true`; no se debilita TLS PostgreSQL.

## Corrección PostgreSQL TLS — 2026-12-29

### Diagnóstico comprobado del commit 0982743 — 2026-12-29

**Causa comprobada en código:** `git show 0982743:apps/backend/src/lib/environment.ts` no contiene soporte para `APP_DB_TLS_CA_BASE64`. Se evaluó ese archivo con una CA Base64 sintética: conserva `rejectUnauthorized=true` pero produce opciones sin `ca`. Por tanto, desplegar ese commit con solo Base64 configurado no agrega la confianza privada de Railway. El soporte Base64 del árbol actual debe incluirse en un nuevo commit antes de reconstruir; editar el archivo local o guardar variables no cambia la imagen anterior.

**Comprobación real de solo lectura autorizada por la tarea actual:** con URL/CA del archivo privado y el helper compilado actualizado, `pg.Client` conectó al PostgreSQL Railway, ejecutó `SELECT 1` correctamente y cerró la sesión. TLS 1.3 autorizado, emisor `CN=root-ca`, certificado servidor vigente del 2026-12-29 al 2029-03-28 y SAN que cubre `switchyard.proxy.rlwy.net`. La CA tiene huella SHA-256 `5F:F1:B1:10:18:53:B3:93:CE:80:10:8F:48:6C:BE:84:08:B9:24:EB:7E:93:20:B8:6D:06:98:4A:18:DC:D9:DE` y vence el 2036-12-26. No se ejecutaron migraciones ni operaciones de negocio. El GET HTTPS al `/health` público respondió **503**, no 200: el despliegue aún requiere actualizarse y verificar el arranque. Esta sesión diagnóstica no inspecciona las variables reales del contenedor Coolify.

### Script independiente pg.Client y SELECT 1

El Dockerfile copia `/app/ops/db-diagnose.cjs`. El script carga `medusa-config.js` **compilado** de la aplicación, usa `@medusajs/framework/pg` y las mismas opciones TLS. Rechaza que la URL sobrescriba la CA o la política de verificación. No inicializa módulos, no usa Redis y no tiene comandos de migración. Exige destino exacto para evitar conectar por error a otra base:

```sh
node /app/ops/db-diagnose.cjs --approve --expect-host switchyard.proxy.rlwy.net --expect-database railway
```

Usar esos host/base solo si siguen coincidiendo con `DATABASE_URL` de la aplicación; si cambiaron, sustituirlos. El comando verifica TLS autorizado, cadena mediante Node/OpenSSL, vigencia y hostname, ejecuta únicamente `SELECT 1` y cierra el cliente. Informa `ok=true`, `select1=true`, protocolo y metadatos públicos de la cadena (emisor, sujeto, SAN, fechas y huellas). En fallo informa únicamente código y etapa (`configuration`, `connect`, `certificate`, `select-1`), nunca contraseña, URL, PEM ni mensajes crudos del proveedor. Límites: conexión 15 segundos y consulta 10 segundos. El comprobador anterior `db-config-check.cjs` sigue siendo offline y no ejecuta SQL.

### Cobertura de conexiones PostgreSQL

| Ruta instalada en Medusa 2.25.6 | Configuración efectiva / comprobación |
| --- | --- |
| `pgConnectionLoader` / Knex compartido | `projectConfig.databaseDriverOptions.connection.ssl` pasa a `createPgConnection` y luego `pg.Client`; probado sin red |
| Módulos internos y enlaces con MikroORM | Reutilizan `PG_CONNECTION` mediante `mikroOrmConnectionLoader`; `mikroOrmCreateConnection` conserva las opciones del Knex compartido; probado sin red |
| Opciones de migración / MikroORM sin pool compartido | `MedusaAppLoader.prepareSharedResourcesAndDeps` entrega URL/driverOptions; `loadDatabaseConfig` y `mikroOrmCreateConnection` conservan la CA; probado sin ejecutar migraciones |
| Pool adicional de dispatcher | `createDispatcherPool` toma la URL y driverOptions del proyecto; probado sin red |
| Preflight y lock de migraciones del repositorio | Usan la URL normalizada y `connection.ssl` de la configuración compilada; tests con clientes simulados |
| Diagnóstico independiente | `pg.Client` real, mismo `connection.ssl`, prueba TLS real y `SELECT 1` |

La configuración actual no declara bases particulares en `modules[].options.database`. No agregar overrides `*_DATABASE_URL` / `*_DATABASE_DRIVER_OPTIONS` ni conexiones independientes sin revisar su propia política; los defaults de una conexión aislada no equivalen a esta configuración compartida. No se modifican módulos comerciales ni `node_modules`.

### Siguiente despliegue

Tras pasar las pruebas, publicar el árbol actualizado en un **nuevo commit**, sin `.local/coolify.env`, credenciales ni certificados privados. Coolify debe mostrar ese nuevo SHA, no `0982743`. Variables runtime/literales: `APP_DB_TLS_ENABLED=true`, `APP_DB_TLS_CA_BASE64` con el valor completo del archivo privado, `APP_DB_TLS_CA` y `APP_DB_TLS_CA_PATH` vacías, `APP_MAINTENANCE_MODE=false`, `NODE_ENV=production`, `PORT=9000`, `MEDUSA_WORKER_MODE=shared`, `APP_DEMO_MODE=true`; mantener URL PostgreSQL pública, Redis privado autenticado, secretos y CORS actuales. Para este Redis, conservar `APP_REDIS_ALLOW_PRIVATE_PLAINTEXT=true` dentro de la excepción demo. Overrides Redis vacíos heredan `REDIS_URL`.

Reconstruir desde `/Dockerfile`, stage `runtime`; mantener HEALTHCHECK y pre/post deploy sin migraciones. Verificar log runtime `source=base64`, una CA y huella coincidente. Ejecutar primero el comprobador offline y después el diagnóstico anterior en Terminal de Medusa. Si esa imagen solo puede arrancar en mantenimiento temporal, diagnosticar allí y después cambiar a `APP_MAINTENANCE_MODE=false` y redeploy. No considerar resuelto hasta obtener `SELECT 1` exitoso dentro de Coolify y HTTP **200** en `/health` con Medusa activo. El perfil demo `shared`/Redis privado conserva las limitaciones comerciales ya documentadas.

### CA en Base64 para Coolify — 2026-12-29

El error `must provide readable PEM certificates` se produce **antes de conectar**: archivo ilegible o valor que no es PEM válido. Revisar delimitadores, comillas literales, saltos, texto OpenSSL/JSON/CSV añadido y mounts. No demuestra que Railway haya rechazado la CA.

La variable **propia** `APP_DB_TLS_CA_BASE64` admite Base64 estándar del **PEM completo**, incluidos delimitadores. Definir **solo una** fuente entre `APP_DB_TLS_CA`, `APP_DB_TLS_CA_BASE64` y `APP_DB_TLS_CA_PATH`. Se valida alfabeto/padding canónico, se decodifica a texto, se normalizan CRLF/CR y saltos escapados `\n`/`\r\n` y se valida cada certificado con `crypto.X509Certificate`. Se admiten bundles, sin llaves privadas ni texto fuera de los bloques. Base64 no es cifrado.

En el shell autenticado del **Postgres Railway**, tras confirmar imagen/ruta activa, exportar una sola CA pública sin texto descriptivo de OpenSSL:

```sh
openssl x509 -in /var/lib/postgresql/data/certs/root.crt -outform PEM | base64 | tr -d '\n'
```

No modifica el archivo. Si el administrador proporciona un bundle, codificar su archivo PEM completo (solo bloques de certificados), no usar `openssl x509` para exportar varios certificados. En PowerShell, partiendo del archivo auténtico fuera del repositorio:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\ruta\fuera-del-repositorio\railway-ca.pem"))
```

En **Coolify → Medusa → Environment Variables → Normal view**, usar **Runtime=true, Buildtime=false, Is Literal=true**:

| Name / Key | Value |
| --- | --- |
| `APP_DB_TLS_ENABLED` | `true` |
| `APP_DB_TLS_CA_BASE64` | La línea Base64 anterior, sin comillas ni prefijo `base64:` |
| `APP_DB_TLS_CA` | Vacío o eliminar |
| `APP_DB_TLS_CA_PATH` | Vacío o eliminar |
| `APP_MAINTENANCE_MODE` | `false` para la instancia operativa ya migrada |
| `PORT` | `9000` |
| `MEDUSA_WORKER_MODE` | `shared` |
| `APP_DEMO_MODE` | `true`, requerido por el perfil vigente |

Conservar `NODE_ENV=production`, URL pública TCP Railway, Redis privado autenticado, JWT/cookie, CORS y dominio actuales, detallados abajo. Publicar los cambios revisados con el procedimiento Git autorizado y reconstruir/desplegar ese commit: **Dockerfile** raíz `/Dockerfile`, stage `runtime`, puerto 9000 y pre/post deployment vacíos. No ejecutar migraciones para corregir TLS. Guardar variables sin recrear el contenedor no garantiza actualizar su entorno.

El Dockerfile copia `.medusa/server` y recibe la CA **solo en runtime**. El wrapper de build vacía las tres fuentes de CA para no heredar certificados del host. No se copia confianza privada a capas ni se usa/modifica `compose.yaml`.

Al cargar `medusa-config` en producción, `PostgreSQL TLS configuration` registra fuente (`base64`/`inline`/`file`/`public-trust`), cantidad, huellas SHA-256 y vigencia, sin PEM, Base64, ruta, URL ni credenciales. Los errores contienen solo fuente y motivo: `invalid-base64`, `invalid-pem` o `unreadable-file`. `node /app/ops/db-config-check.cjs` inspecciona el cliente `pg` real y permite comparar huellas sin conectar. `X509Certificate` valida estructura; no demuestra identidad remota.

Para **verificar que la CA corresponde al PostgreSQL de Railway**, comparar su huella con la vía administrativa y ejecutar el preflight autorizado descrito abajo: `pg` exige cadena/vigencia/hostname válidos. Un handshake exitoso prueba que la cadena recibida es aceptada por la confianza configurada. Alternativa desde un entorno autorizado: `openssl s_client -starttls postgres -connect HOST_PUBLICO_TCP:PUERTO -CAfile railway-ca.pem -verify_hostname HOST_PUBLICO_TCP -verify_return_error`. No confiar automáticamente en una CA descargada de una conexión no verificada. No se ejecuta esta comprobación remota durante la entrega.

**Mantenimiento y `/health`:** con `APP_MAINTENANCE_MODE=true`, Medusa está detenido deliberadamente y `/health` devuelve 503; el probe operativo usa `/maintenance/ready`. Para servir Medusa y su `/health` real, usar **`false`** y recrear el contenedor. Se probó que en `false` el healthcheck solicita `/health`, acepta 200 y rechaza 503. No se responde 200 simulando disponibilidad de una API detenida ni se desactiva el healthcheck.

`SELF_SIGNED_CERT_IN_CHAIN` indica que el cliente no confía en la cadena que recibe. No demuestra por sí solo qué certificado usa la instancia ni si su hostname es válido. La corrección requiere la CA auténtica de **esa base de datos**, además de desplegar esta configuración.

Los errores posteriores `Pg connection failed` y `Knex: Timeout acquiring a connection` son compatibles con un pool que no consigue abrir conexiones por ese fallo TLS. No aumentar el pool ni el timeout como corrección de confianza. Let's Encrypt del dominio Medusa termina el HTTPS de navegador/proxy; PostgreSQL TCP presenta un certificado distinto, emitido por su propia CA.

`medusa-config.ts` llama a `readEnvironment` (`apps/backend/src/lib/environment.ts`) y pasa `databaseUrl` y `databaseDriverOptions` a Medusa. En la versión instalada 2.25.6, `pgConnectionLoader`/`ModulesSdkUtils.createPgConnection` toman `databaseDriverOptions.connection.ssl` y lo entregan a Knex; Knex lo pasa a `pg.Client`. El anidamiento actual es correcto. No se modifican dependencias ni módulos comerciales.

`APP_DB_TLS_ENABLED` es una variable propia: acepta `true`/`false`, recorta espacios y rechaza `1`, `0`, `TRUE` u otros valores. Ausente o vacía usa `true` en `NODE_ENV=production`, `false` en desarrollo. Producción y bases remotas requieren TLS; PostgreSQL local de desarrollo permite `false` sin CA.

`APP_DB_TLS_CA` también es propia. Acepta uno o varios certificados PEM, con saltos reales, `\n` o `\r\n` escapados. Se normalizan los saltos, se valida cada certificado y se pasa `ssl: { ca, rejectUnauthorized: true }`. Se conserva la comprobación predeterminada de hostname de Node/pg. Una CA malformada falla antes de intentar conectar, sin mostrar contenido ni rutas. Sin CA explícita se usa la confianza pública de Node. `APP_DB_TLS_CA_PATH` sigue siendo alternativa para un archivo montado; no definir ambas fuentes. No se acepta CA con TLS desactivado.

### Variables exactas en Coolify

En el recurso Medusa, configurar **Runtime=true, Buildtime=false** y **Is Literal=true** para URL/PEM/secretos. Pegar el PEM en Normal view, sin comillas exteriores. Mantener los secretos JWT/cookie, CORS y el resto de variables existentes de la plantilla.

| Variable | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | `9000` |
| `DATABASE_URL` | URL **pública TCP** del servicio PostgreSQL Railway, con usuario, contraseña codificada, host, puerto y base reales; preferiblemente sin parámetros SSL |
| `APP_DB_TLS_ENABLED` | `true` |
| `APP_DB_TLS_CA` | PEM auténtico completo, desde `-----BEGIN CERTIFICATE-----` hasta `-----END CERTIFICATE-----`, incluidos delimitadores; puede ser un bundle |
| `APP_DB_TLS_CA_PATH` | Vacío u omitido cuando se usa CA inline |
| `APP_DB_POOL_MIN` / `APP_DB_POOL_MAX` | `0` / `5` |
| `MEDUSA_WORKER_MODE` | `shared` |
| `APP_DEMO_MODE` | `true` (requisito existente para `shared` en producción) |
| `REDIS_URL` | Conservar el Redis externo al proceso Medusa ya configurado; los overrides Redis existentes se conservan |
| `APP_REDIS_ALLOW_PRIVATE_PLAINTEXT` | Conservar: `false` para `rediss://`; `true` únicamente en la excepción demo autenticada de red privada Coolify |
| `APP_MAINTENANCE_MODE` | Conservar el estado operativo; una instancia ya migrada debe usar `false` para arrancar Medusa |

Para esta aplicación, conservar además `DISABLE_MEDUSA_ADMIN=false`, `APP_PUBLIC_URL=https://commerce.articulosreligiososgarpe.com`, `ADMIN_CORS=https://commerce.articulosreligiososgarpe.com` y `STORE_CORS`/`AUTH_CORS=https://articulosreligiososgarpe.com,https://commerce.articulosreligiososgarpe.com`. `JWT_SECRET` y `COOKIE_SECRET` deben ser diferentes, aleatorios y de al menos 32 caracteres; rotar los valores previamente expuestos. Los overrides `CACHE_REDIS_URL`, `EVENTS_REDIS_URL`, `WE_REDIS_URL` y `LOCKING_REDIS_URL` vacíos heredan el `REDIS_URL` privado autenticado actual.

**Evitar el error de Coolify «The key must start with a letter…»:** en **Normal view**, Name/Key es únicamente `APP_DB_TLS_CA` y Value es el PEM completo, sin comillas exteriores. No pegar líneas PEM sueltas en el editor masivo: pueden interpretarse como nombres de variables. Si se usa el editor masivo, mantener el valor en una sola línea con `\n` escapados. No poner barras `\` al final de líneas ni escapar `https://` o `redis://`. Los secretos de las plantillas permanecen vacíos: no subir el `.env` real.

No establecer `NODE_TLS_REJECT_UNAUTHORIZED=0`. Mantener el healthcheck `node /app/ops/healthcheck.cjs`, el puerto 9000 y el comando de inicio de la imagen.

**Conflictos de URL:** `pg` puede reemplazar el objeto `ssl` al interpretar `sslmode`, `sslcert`, `sslkey` o `sslrootcert` de `DATABASE_URL`, perdiendo la CA explícita. La aplicación acepta un único `sslmode=require`, `verify-ca` o `verify-full` y lo elimina **antes** de pasarlo al driver, aplicando siempre validación de cadena **y hostname**. Rechaza modos inseguros, duplicados y otros parámetros `ssl*`; usar las variables `APP_DB_TLS_*`. Se conservan parámetros ajenos a SSL, como `application_name`. No agregar `sslrootcert` a la URL.

### Obtener la CA correspondiente sin cambiar Railway

Estos pasos los realiza el operador autorizado; esta entrega no accede a Railway ni ejecuta consultas allí.

1. Abrir el servicio PostgreSQL correcto en el proyecto/entorno Railway autenticado y confirmar la imagen y versión desplegadas. Solicitar al administrador la CA que firma el certificado servidor de esa instancia. No existe un PEM universal que pueda deducirse de la URL.
2. En una sesión administrativa ya confiable, consultar `SHOW ssl;`, `SHOW ssl_cert_file;` y `SHOW data_directory;` para identificar el certificado servidor activo. `SHOW ssl_ca_file;` puede orientar, pero ese parámetro configura confianza de certificados de **clientes** y no garantiza que sea la CA que firma al servidor.
3. La imagen oficial `railwayapp-templates/postgres-ssl` consultada guarda su CA pública en `/var/lib/postgresql/data/certs/root.crt`. **Solo si la imagen desplegada y su configuración confirman esa ruta**, leer desde el shell autenticado del servicio: `cat /var/lib/postgresql/data/certs/root.crt`. Otras versiones/imágenes pueden usar rutas distintas: obtener la ruta real del administrador/configuración, sin sustituir ni regenerar certificados. Copiar únicamente los bloques PEM públicos; nunca `root.key`, `server.key` ni otras llaves privadas. Si hay intermediarias, incluir el bundle público indicado por el administrador.
4. Comprobar huella SHA-256 y vigencia con el administrador por un canal confiable (`openssl x509 -in railway-ca.pem -noout -fingerprint -sha256 -dates`). El certificado servidor debe estar firmado por esa CA y sus SAN deben cubrir el host público TCP de `DATABASE_URL`. En imágenes antiguas puede faltar ese nombre; añadir una CA no corrige `ERR_TLS_CERT_ALTNAME_INVALID`. En ese caso el administrador debe preparar un certificado válido para el endpoint, con aprobación separada antes de cambiar el servicio.
5. Pegar el PEM en `APP_DB_TLS_CA` en Coolify y volver a desplegar la imagen que contiene el cambio. No ejecutar migraciones para corregir confianza TLS. Tras la aprobación de acceso remoto, usar el preflight de [COOLIFY_RUNBOOK.md](docs/COOLIFY_RUNBOOK.md#5-railway-y-tls-confirmar-antes-de-migrar), comprobar TLS activo y luego `/health` y logs sin imprimir credenciales. El healthcheck permanece habilitado.

No confiar automáticamente en certificados obtenidos con `openssl s_client` desde una conexión sin verificar: pueden servir para diagnóstico, pero no establecen por sí solos una CA auténtica. Tampoco copiar el certificado HTTPS del panel Railway: no corresponde al PostgreSQL TCP.

### Acceso concreto a la CA en Railway

En el servicio **Postgres** de Railway, si **Console** ofrece un editor SQL autenticado, la imagen oficial documenta esta consulta de solo lectura con privilegios de administrador:

```sql
SELECT pg_read_file('/var/lib/postgresql/data/certs/root.crt') AS postgres_ca_pem;
```

Copiar el valor de la celda, sin cabeceras ni formato JSON/CSV. Si el editor no permite SQL, falta permiso o la ruta no existe, usar el shell autenticado del servicio o consultar al administrador. No ejecutar `cat` en un editor SQL ni en la terminal de Medusa: el archivo pertenece al contenedor PostgreSQL de Railway.

Con Railway CLI **ya instalado** y autenticado, el operador puede abrir el contenedor exacto (sustituir `ID_PROYECTO` por el ID del proyecto y confirmar servicio/entorno):

```sh
railway ssh --project ID_PROYECTO --environment production --service Postgres
```

Dentro del contenedor Railway:

```sh
cat /var/lib/postgresql/data/certs/root.crt
openssl x509 -in /var/lib/postgresql/data/certs/root.crt -noout -fingerprint -sha256 -dates
```

Las versiones recientes de la imagen también registran la huella de la CA al iniciar. Contrastarla con los logs del despliegue en Railway autenticado. Si se consulta el certificado servidor activo (ruta confirmada mediante `SHOW ssl_cert_file;`), el administrador puede validar cadena y host con `openssl verify -CAfile /var/lib/postgresql/data/certs/root.crt -verify_hostname HOST_PUBLICO_TCP /ruta/real/server.crt`. Si falla, no cambiar la confianza del cliente a ciegas: confirmar CA, cadena, vigencia y SAN. Este procedimiento no requiere cambiar variables, reiniciar ni migrar Railway.

Fuentes: [Railway postgres-ssl: Verifying the server](https://github.com/railwayapp-templates/postgres-ssl#verifying-the-server), [Railway CLI ssh](https://docs.railway.com/cli/ssh), consultadas el 2026-12-29. La imagen exacta desplegada puede ser anterior a la rama principal; confirmar rutas y material activo antes de copiar.

### Diagnóstico de la imagen desplegada y criterio de cierre

El Dockerfile copia **la aplicación compilada** desde `.medusa/server`. Actualizar el archivo TypeScript local o guardar variables no actualiza una imagen ya construida. Confirmar que Coolify construye el commit que contiene los cambios y crear un nuevo despliegue. Este trabajo no hace commit/push ni modifica el servicio remoto.

No se incorpora la CA privada de Railway a la imagen ni se instala un certificado global: Node tiene un almacén público incorporado, y `ssl.ca` configura la confianza específica de PostgreSQL en runtime. Instalar `ca-certificates` del sistema por sí solo no agrega la CA privada de esta instancia. `APP_DB_TLS_CA_PATH`, si se usa, debe apuntar a un archivo montado y legible por UID 1000; `.dockerignore` excluye `.pem` y `.key`.

En la Terminal de **Medusa en Coolify**, esta comprobación nueva carga el `medusa-config.js` compilado y las implementaciones reales Medusa/Knex/pg, **sin conectar a PostgreSQL ni Redis**:

```sh
node /app/ops/db-config-check.cjs
```

Debe mostrar `connectionAttempted: false`, `rejectUnauthorized: true`, `customCaCount` mayor que cero para la CA privada y `caCertificates[].fingerprint256` igual a la huella obtenida por la vía administrativa de Railway. También muestra el host/puerto efectivos y `workerMode: shared`, sin usuario, contraseña, URL ni contenido PEM. Si indica cero CA personalizadas, el PEM no llega a la configuración de esa imagen. Si el script no existe, esa imagen no contiene la entrega actual. Esta comprobación no valida el certificado **remoto**.

Después, el operador autorizado ejecuta el preflight existente, que abre una sesión con verificación TLS y consulta únicamente su estado SSL, además de Redis PING:

```sh
node /app/ops/runtime.cjs preflight --approve --expect-host HOST_PUBLICO_TCP --expect-database NOMBRE_BASE
```

Usar el host/base reales de `DATABASE_URL`; no pegar credenciales en comandos ni logs. El cierre requiere preflight exitoso, `APP_MAINTENANCE_MODE=false`, `/health` de Medusa respondiendo 200 y ausencia de errores TLS/pool durante el arranque. Si la aplicación no permanece activa para abrir Terminal, usar mantenimiento temporal siguiendo el runbook: `/health` sigue respondiendo 503 y nunca representa la API como lista. No se desactiva el healthcheck. No ejecutar migraciones para solucionar TLS.

Mantener `shared` y Redis privado actual conserva el perfil **demo autorizado** (`APP_DEMO_MODE=true`); no equivale a aprobar checkout comercial. La continuidad de workers, recursos/recuperación y pruebas críticas de operación siguen sujetas a `SECURITY.md`/`ROADMAP.md` antes de habilitar cobros reales.

Fuentes oficiales consultadas el 2026-12-29: [Medusa databaseDriverOptions](https://docs.medusajs.com/learn/configurations/medusa-config#databasedriveroptions), [pg: SSL y precedencia de connectionString](https://node-postgres.com/features/ssl), [Railway: PostgreSQL](https://docs.railway.com/databases/postgresql) y [script de certificados de la imagen Railway](https://github.com/railwayapp-templates/postgres-ssl/blob/main/init-ssl.sh). La revisión del código instalado fija el comportamiento a Medusa 2.25.6; la rama principal de la imagen Railway puede diferir de la instancia desplegada.

## Historial del plan local/Cloud Run — 2026-12-28 (sustituido)

El texto siguiente conserva decisiones previas para trazabilidad. No es el procedimiento vigente ni requiere instalar Docker Desktop. Para desplegar, seguir la guía Coolify enlazada arriba.

Estado: instalación local aprobada el 2026-12-28. Dependencias instaladas y backend/Admin compilados. Docker no está disponible; no se ejecutaron contenedores ni migraciones. Railway es producción y el usuario prohibió migraciones allí. No se crearon recursos cloud.

## Avance después de la aprobación

- Starter oficial 2.25.6 generado con `--skip-db --no-browser --use-npm`, sin storefront, e integrado en `apps/backend`. Se excluyeron demos, seeds europeos automáticos y búsqueda de muestra.
- Node host 24.16.0, npm 11.13.0, TypeScript 6.0.3; paquetes core Medusa 2.25.6 y lockfile único. Ver [README.md](README.md) para comandos vigentes.
- Configuración de secretos/CORS/TLS/pools/modos y módulos Redis escrita. Secretos de desarrollo generados solo para recursos locales, ignorados por Git y no impresos.
- `typecheck`, lint, 18 unitarias y build backend/Admin pasaron; detalle y limitaciones en [VALIDATION.md](VALIDATION.md).
- Compose y Dockerfile multistage de desarrollo creados. PostgreSQL 16.16, Redis 7.2.17 y Node 24.24.0 fijados por digest verificado en registry; no se descargaron capas ni se construyeron imágenes.
- Pendientes: Docker disponible, servicios locales, migraciones, usuario de desarrollo, arranque, pruebas HTTP y recuperación. No usar Railway como sustituto del entorno aislado.
- Auditoría npm con seis hallazgos abiertos, uno alto; ver [DEPENDENCY_AUDIT.md](docs/DEPENDENCY_AUDIT.md). La entrega no está habilitada para producción.

## Inventario inicial

La carpeta contenía únicamente `medusa.js` (0 bytes), sin `package.json`, lockfile, configuración Medusa ni tests. `git status` indica que no es repositorio Git. No se encontraron `AGENTS.md` en la carpeta ni en los directorios Cognitive Commerce/Cognitive Core consultados.

Herramientas detectadas: Node.js 24.16.0, npm 11.13.0 mediante `npm.cmd`, Git 2.54.0.windows.1. `npm.ps1` está bloqueado por la política de PowerShell; utilizar `npm.cmd`/`npx.cmd` sin cambiar la política del sistema. Docker, `psql`, `pg_dump` y `pg_restore` no se encontraron en PATH; eso no prueba su ausencia fuera de PATH.

## Plan de instalación local aprobado (registro de alcance)

1. Confirmar Docker Desktop/Engine con Compose y contenedores Linux. Si requiere instalar software del sistema, presentar ese paso separado: la aprobación del proyecto no autoriza modificar rutas externas.
2. Revalidar release Medusa candidata v2.25.6, versión publicada del CLI, notas de cambios y parche Node 24 LTS. Fijar versiones exactas, sin usar `latest` en builds reproducibles. TypeScript y herramientas de tests se toman del starter compatible. [Generador oficial](https://docs.medusajs.com/resources/create-medusa-app).
3. Preparar `.gitignore`/`.dockerignore` para `.env*` excepto ejemplos, `.cache`, `.scaffold`, dependencias, `.medusa`, backups, logs, llaves y credenciales. Inicializar Git local si se aprueba como parte de esta fase; no crear remoto ni publicar.
4. Ejecutar el generador oficial con `--skip-db` y `--no-browser` en un subdirectorio de preparación dentro de este workspace. Verificar opciones del CLI fijado antes de ejecutarlo. No incluir storefront. Dirigir caches y temporales de herramientas al workspace para respetar el límite de escritura; no cambiar configuración global.
5. Revisar el árbol generado e integrar su workspace y `apps/backend` en la raíz actual conservando estos documentos y `medusa.js`. Mantener un solo lockfile y gestor. No copiar secretos ni sobrescribir archivos existentes a ciegas.
6. Crear Compose y Dockerfile de desarrollo conforme a la estrategia inferior. Crear secretos locales y `apps/backend/.env` a partir de `.env.example`, con permisos apropiados. Comprobar todas las variables propias contra `medusa-config.ts`; rechazar valores obligatorios vacíos.
7. Levantar solo PostgreSQL/Redis locales aislados. Instalar dependencias del proyecto aprobado, con versiones fijadas; no conectar a producción. Conectar explícitamente sesiones y módulos oficiales Redis, no asumir que `REDIS_URL` los configura todos.
8. Ejecutar migraciones con el CLI instalado (`medusa db:migrate`, confirmar con ayuda de la release) y comandos de links/bootstrap que requiera el starter. Crear administrador de desarrollo con credenciales generadas localmente; no pasarlas en argumentos/logs compartidos. [Configuración Medusa](https://docs.medusajs.com/learn/configurations/medusa-config).
9. Arrancar desarrollo en puerto 9000. Ejecutar build, verificación de tipos y pruebas del starter; probar auth, catálogo vacío y reinicio conservando datos. Registrar versiones y resultados reales en `VALIDATION.md`.
10. Entregar la base local y revisar fase 2. No activar simultáneamente GCS, Mercado Pago, ERP o Cloudflare. No aprovisionar cloud como consecuencia de esta aprobación local.

Los comandos finales del generador/gestor dependen del CLI verificado y se documentarán al instalar. No se ha creado un `package.json` ficticio ni scripts no respaldados por el starter. La disposición monorepo actual del generador será revisada antes de integrar archivos.

## Estrategia Docker local

Compose propuesto con servicios `postgres`, `redis` y perfil opcional `backend`. Alternativa inicial para depuración: Node en Windows y solo datos en Docker. En ese caso las URL usan `localhost`; dentro de Compose usan los nombres de servicio. El backend conserva puerto 9000.

| Servicio | Configuración de desarrollo propuesta |
| --- | --- |
| PostgreSQL | Imagen oficial major 16 con parche/digest fijados; volumen nombrado para datos; base/usuario/password definidos localmente; bind `127.0.0.1:5432`; healthcheck `pg_isready` |
| Redis | Imagen oficial candidata 7.2 con parche/digest fijados; AOF habilitado, volumen nombrado, política `noeviction`; bind `127.0.0.1:6379`; healthcheck `redis-cli ping`; credencial local por archivo ignorado |
| Backend | Imagen Node 24 Debian slim fijada; target `development`, código montado, volumen Linux para dependencias; dependencias sanas antes de arrancar; `MEDUSA_WORKER_MODE=shared` solo local |

No montar `node_modules` de Windows dentro del contenedor Linux. No exponer bases a la red local. Volúmenes de desarrollo ofrecen persistencia entre reinicios, no son backups. Nunca ejecutar `docker compose down -v` como rutina: borra datos. No descargar ni construir estas imágenes hasta aprobar la instalación.

Los tests de integración usarán recursos separados de desarrollo. Migraciones como tarea explícita tras healthchecks, con fallo visible; no asumir que `depends_on` por sí solo garantiza disponibilidad ni correr migraciones concurrentes en cada proceso.

## Imagen de producción multistage propuesta

1. `dependencies`: instalar desde el lockfile con modo reproducible del gestor elegido.
2. `build`: compilar backend y Admin con el comando real del starter, sin credenciales de producción.
3. `runtime-dependencies`: resolver las dependencias del artefacto de producción según su manifest y lockfile; comprobar si el workspace necesita tratamiento especial.
4. `runtime`: usuario sin privilegios, solo artefactos/dependencias necesarias, certificados CA y manejo de señales. Sin código de pruebas, `.env`, dumps ni herramientas de build.

Medusa produce el backend en `.medusa/server`; validar resolución de paquetes de workspace y dependencias del artefacto antes de decidir un simple `COPY`. El proceso final debe ejecutar desde su directorio correcto. La [guía de despliegue Medusa](https://docs.medusajs.com/learn/deployment/general) cubre los pasos de build/runtime.

Usar Linux `amd64` para Cloud Run. Configurar escucha en `0.0.0.0` y `PORT` inyectado; 9000 es el valor local. Probar arranque con `PORT=8080` y `PORT=9000`. No asumir que `EXPOSE 9000` configura el puerto del proceso. [Contrato de Cloud Run](https://cloud.google.com/run/docs/container-contract).

Probar SIGTERM, cierre de pools y trabajo interrumpido. El sistema de archivos es efímero: uploads productivos van a GCS. No almacenar ahí colas, auditoría, archivos permanentes ni secretos escritos por el build. Confirmar que el startup probe tolera el cold start medido.

## Configuración Cloud Run a validar

| Parámetro | Propuesta inicial | Validación/decisión |
| --- | --- | --- |
| CPU | 1 vCPU API | Medir CPU/event-loop bajo carga |
| RAM | 1 GiB API | Experimental: la recomendación Medusa es al menos 2 GB; comenzar referencia en 2 GiB y comparar 1 GiB antes de elegir |
| Mínimo API | 0 | Solo si el worker independiente garantiza progreso de tareas |
| Máximo API | 1 | Límite inicial de coste/capacidad; despliegues y condiciones de escalado pueden solapar instancias, no garantiza singleton |
| Concurrencia | 20 | Comparar 1/5/10/20 con RSS, errores y pool |
| Puerto | `PORT` | Prueba local de puerto alternativo y bind |
| Secretos | Secret Manager | Versiones de secretos y permisos por servicio |
| Imágenes | Artifact Registry | Digest inmutable, retención y escaneo de vulnerabilidades |

La recomendación de RAM y separación servidor/worker procede de la [guía self-host de Medusa](https://docs.medusajs.com/learn/deployment/general). Los parámetros propuestos todavía no son una configuración desplegada.

Medir memoria residente/RSS del contenedor, heap Node, picos al arrancar, importación de 200 productos, lecturas y checkout concurrente, y consumo del worker por separado. Como criterio propuesto, picos <80 % del límite y ninguna tendencia ascendente/OOM durante carga sostenida. Limitar heap no limita toda la memoria de Node. Si falla 1 GiB, subir memoria o reducir carga y recalcular costes, sin declarar el objetivo cumplido.

## Riesgos de escala a cero y Redis

| Riesgo | Consecuencia | Mitigación exigida antes de producción |
| --- | --- | --- |
| API/worker `shared` a cero | No hay consumidores ni scheduler activo | Separar API y worker con ejecución garantizada |
| CPU de servicio solo durante requests | Subscriber se suspende después de responder | CPU disponible al worker y prueba de ausencia prolongada de requests |
| Redis durable sin worker | Tareas almacenadas pero sin progreso | Monitor de antigüedad/backlog y worker continuo; Redis no genera requests de activación |
| Reinicio/OOM/SIGTERM | Operaciones interrumpidas y tareas redeliveradas | Estado durable, idempotencia, reintentos explícitos y reconciliación |
| Cron omitido | Pagos/pedidos sin conciliar a tiempo | Cursor durable y recuperación de ventanas perdidas |
| Upstash REST usado con módulos TCP | Incompatibilidad de cliente | Endpoint Redis TCP TLS; no sustituirlo por SDK REST |
| Sondeo BullMQ | Comandos facturados aunque haya 0 pedidos | Medir comandos en reposo y carga, incluir workers y conexiones extra en presupuesto |
| Evicción/cuota/indisponibilidad Redis | Pérdida de trabajo, sesiones o bloqueo del checkout | Sin evicción para colas; límites, persistencia y plan de recuperación verificados; caché aislada si procede |
| Pools y regiones distintos | Saturación, latencia y egress | Presupuesto global de conexiones y medición de RTT entre Cloud Run, Railway y Redis |

Upstash documenta [compatibilidad BullMQ y coste de sondeo](https://upstash.com/docs/redis/integrations/bullmq). Esto no acredita automáticamente la combinación de todos los módulos Medusa. Ensayo obligatorio: sesiones, eventos con subscriber fallido, workflow asíncrono recuperado, lock concurrente, jobs atrasados, desconexión/reconexión, límites y al menos 24 horas de comandos en reposo. Si falla, evaluar Redis persistente con protocolo compatible y actualizar el coste; no introducir fallback a memoria en producción.

La [política de autoscaling Cloud Run](https://cloud.google.com/run/docs/about-instance-autoscaling) exige considerar actividad fuera de requests. Para worker evaluar un host continuo o un worker pool con facturación y disponibilidad verificadas. CPU permanente y mínimo 1 tienen coste. Un servicio HTTP «keep alive» periódico no constituye garantía durable de ejecución.

## PostgreSQL, backups y restauración

Railway en producción mediante `DATABASE_URL`; desde Cloud Run se necesitará conectividad externa/TCP adecuada, no un hostname privado de Railway inalcanzable. Revisar CA/hostname y egress; no pasar automáticamente de «SSL habilitado» a «TLS verificado». [PostgreSQL Railway](https://docs.railway.com/databases/postgresql).

Configurar pool limitado mediante opciones soportadas de Medusa, comprobar número real de conexiones y reservar capacidad para despliegue/migraciones/soporte. Roles y migraciones versionados, sin extensiones propietarias necesarias. Optimizar a partir de medición; autovacuum, estadísticas y margen de disco forman parte de la operación.

Política propuesta: dump diario, 7 copias diarias y 4 semanales cifradas fuera del volumen de la BD; retención/coste por aprobar. RPO objetivo 24 h y RTO objetivo 4 h, pendientes de ensayo. Copia previa a migraciones sensibles. Las imágenes GCS y el estado durable Redis requieren protección/reconciliación separadas: `pg_dump` no los incluye.

Ejemplo de procedimiento futuro, **no ejecutado**. Directorios/roles/base vacía deben prepararse dentro del alcance aprobado. Inyectar conexión vía variables `PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE` y archivo de credenciales seguro, con `PGSSLMODE=verify-full`/CA en producción. No poner password/URL secreta en argumentos ni imprimir entorno.

```powershell
# Con cliente major 16 y conexión segura ya configurada:
pg_dump --format=custom --no-owner --no-acl --file=backups/medusa-YYYYMMDD.dump
pg_restore --list backups/medusa-YYYYMMDD.dump

# En un entorno aislado y con PGHOST apuntando al servidor de restauración:
# medusa_restore_validation debe existir y estar vacía; nunca usar la BD productiva.
pg_restore --dbname=medusa_restore_validation --no-owner --no-acl --exit-on-error backups/medusa-YYYYMMDD.dump
```

Implementar un guard obligatorio de host/base destino y manifiesto/checksum antes de automatizar restore. No usar `--clean` en el procedimiento inicial. Validar roles/permisos porque se omiten propietario/ACL; `pg_dump` de una BD tampoco incluye roles globales. Después: verificar conteos, relaciones, totales y arranque Medusa, sin enviar emails ni cobros externos. Cronometrar y registrar RPO/RTO reales. [pg_dump 16](https://www.postgresql.org/docs/16/app-pgdump.html) y [pg_restore 16](https://www.postgresql.org/docs/16/app-pgrestore.html).

## Presupuesto: objetivo sin validar

La [tarifa Railway consultada](https://docs.railway.com/pricing) indica Hobby USD 5/mes con crédito de consumo, no PostgreSQL ilimitado. Como ejemplo hipotético, 0,3 GB RAM a USD 10/GB-mes y 5 GB de volumen a USD 0,15/GB-mes suman USD 3,75 antes de CPU/egress; bajo Hobby seguirían aplicando USD 5 como mínimo. No es una medición de esta base ni una recomendación de memoria para PostgreSQL.

| Partida | Qué medir/cotizar |
| --- | --- |
| Railway | RAM/CPU real, volumen, margen WAL y tráfico externo |
| API Cloud Run | CPU/RAM-segundos, solicitudes y cold starts |
| Worker | Ejecución continua, CPU/memoria y reinicios |
| Upstash/Redis | Plan, comandos en reposo/trabajo, almacenamiento, conexiones y transferencia |
| GCS/backups | Tamaño, operaciones, retención y salida de red |
| Operación GCP | Artifact Registry, Secret Manager, logs, build y tareas programadas si se añaden |
| Otros servicios de plataforma | Next.js/FastAPI, notificaciones, dominio/CDN y pagos según su ámbito de facturación |

Total = Railway + API + worker + Redis + almacenamiento/backups + operación + demás componentes dentro del presupuesto global. No duplicar la suscripción Railway y su crédito como dos costes independientes. Los free tiers dependen de región, cuenta y uso; no garantizan coste cero. [Precios Cloud Run](https://cloud.google.com/run/pricing).

Con Hobby consumiendo ya USD 5, no hay margen garantizado para el resto. La combinación de worker continuo, recuperación y servicios externos no está acreditada dentro de USD 5 globales. Si el límite es rígido, aprobar primero laboratorio local y después comparar cambios de topología/servicios con cifras; no reducir garantías de pedidos para declarar cumplimiento.

## CI/CD y publicación futura

GitHub Actions: instalación reproducible, tipos/build, unitarias, integración con PostgreSQL/Redis aislados, contratos y escaneo de secretos/imagen. Construir una imagen por commit y publicar por digest en Artifact Registry con OIDC. Promover el mismo artefacto de staging a producción tras checks y aprobación del entorno.

Migraciones como ejecución única finita antes de promover tráfico; registrar resultado, no repetirlas en cada cold start. Confirmar comando de migración y sincronización de links con la release. Usar cambios compatibles hacia adelante; rollback de imagen no revierte esquema ni efectos de pago. Tener backup probado y estrategia de corrección hacia adelante.

El despliegue cloud requiere aprobación explícita posterior con región, topología de worker, coste, secretos y controles validados. Ninguno está autorizado por este documento.
