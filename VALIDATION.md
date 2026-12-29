# Registro de validación

## Fase 0 — 2026-12-28

Alcance: inspección local y documentos. No se ejecutaron generadores, instalaciones, descargas Docker, migraciones, conexiones a bases de datos ni aprovisionamiento cloud. No se modificó `medusa.js`.

| Comprobación ejecutada | Resultado |
| --- | --- |
| `Get-Location`, `rg --files --hidden` excluyendo `.git`, build y dependencias; listado de raíz | Carpeta esperada; único archivo inicial `medusa.js`, 0 bytes |
| `Get-Content medusa.js` | Vacío |
| `git status --short` | Falló: no es un repositorio Git; no se ejecutó `git init` |
| Búsqueda de `AGENTS.md` en raíz y directorios Cognitive Commerce/Cognitive Core | No se encontraron instrucciones previas en esas ubicaciones |
| `node --version` | `v24.16.0` |
| `npm --version` | Bloqueado: PowerShell no permite ejecutar `npm.ps1` |
| `npm.cmd --version` | `11.13.0`, alternativa funcional sin modificar política de ejecución |
| `git --version` | `2.54.0.windows.1` |
| `Get-Command docker,psql,pg_dump,pg_restore` | Ninguno localizado en PATH; no se instaló software |
| Consulta web de fuentes oficiales | Compatibilidad y limitaciones citadas en los documentos; no certifica funcionamiento de paquetes aún no instalados |

Comprobaciones documentales posteriores a la escritura, ejecutadas con Node y `node:assert/strict` mediante stdin (sin instalar herramientas): **PASS**, código de salida 0.

- 8 archivos documentales/plantilla presentes, no vacíos y sin caracteres de sustitución de codificación.
- Encabezados Markdown y bloques de código balanceados; comprobación de destinos locales de enlaces Markdown (los enlaces actuales son externos, no se hizo una prueba HTTP de cada enlace).
- 21 variables activas en `.env.example`, con sintaxis válida y nombres únicos; campos de secretos y URL de conexiones vacíos.
- Sin marcadores de claves privadas en los archivos revisados. Es una comprobación limitada de plantilla, no un escáner completo de secretos.
- `medusa.js` sigue en 0 bytes; no existen `package.json` ni `node_modules` en la raíz.

Revisión de coherencia: las extensiones y variables propias se identifican como propuestas, las pruebas funcionales como pendientes y la ejecución cloud requiere aprobación separada. Estos controles documentales no sustituyen pruebas de una aplicación instalada.

## Pruebas pendientes al cerrar fase 0

No hay código ejecutable, dependencias, Dockerfile ni Compose instalados. Unitarias, integración, contratos, pedidos, inventario, pagos, carga, memoria, compatibilidad completa Upstash y backup/restore **no ejecutados**. Plan y criterios en `ROADMAP.md` y `DEPLOYMENT.md`; requieren las fases correspondientes y aprobación local/cloud según su alcance.

No se ha validado un presupuesto de USD 5/mes ni el consumo de RAM de 1 GiB. No se ha certificado una combinación exacta Medusa/PostgreSQL/Redis/TypeScript por ejecución.

## Fase 1 — instalación local aprobada, 2026-12-28

El usuario aprobó el plan local. Posteriormente aclaró que PostgreSQL en Railway es **producción** y prohibió ejecutar migraciones allí. No se pidió ni usó su conexión; no se realizaron accesos ni cambios cloud.

### Trabajo ejecutado

- Registro npm: `create-medusa-app` y `@medusajs/medusa` publicados en 2.25.6; engine Medusa ≥22.22.0. El starter actual exige ≥22.23.4. Se utiliza Node 24.16.0 en host, npm 11.13.0 y TypeScript 6.0.3.
- Generador oficial: `create-medusa-app@2.25.6 santiago --directory-path .scaffold --version 2.25.6 --skip-db --no-browser --use-npm`; storefront rechazado. Código integrado en `apps/backend`, conservando documentos y archivo inicial.
- Primer intento no interactivo terminó por stdin cerrado. Segundo intento encontró fallo Schannel de Git; se repitió usando `http.sslBackend=openssl` solo en el entorno de ese comando, sin modificar configuración global ni desactivar TLS. Generación final: salida 0.
- Dependencias instaladas en workspace npm y `package-lock.json` único. Corregidos peers heredados del starter según manifests instalados; detalle en `docs/DEPENDENCY_AUDIT.md`.
- Git local inicializado, sin remoto, commit ni publicación. Caches/temporales dentro del workspace, telemetría de herramientas desactivada. Secretos aleatorios generados para recursos locales y excluidos por Git/Docker.
- Configuración explícita de sesiones, caché, eventos, workflow engine y locking Redis. Esto verifica resolución/configuración por compilación, no conectividad ni persistencia en ejecución.
- Compose y Dockerfile multistage **de desarrollo** escritos. Digests de Node 24.24.0, PostgreSQL 16.16 y Redis 7.2.17 comprobados mediante HEAD en Docker Hub; no se descargaron capas.
- OpenAPI Store/Admin descargados de sus enlaces oficiales: ambos `info.version=2.25.6`; 69/293 paths respectivamente. Snapshot y SHA-256 en `contracts/medusa-v2.25.6/manifest.json`.

### Comprobaciones finales ejecutadas

| Comando/control | Resultado real |
| --- | --- |
| `npm.cmd run typecheck` | PASS, salida 0 |
| `npm.cmd run lint` | PASS, sin errores ni warnings |
| `npm.cmd run test:unit` | PASS: 1 suite, 18 pruebas; sin conexión a BD/Redis |
| `npm.cmd run build` | PASS: backend y panel Admin compilados; no arranca ni migra la app |
| `npm ls --all --json` | PASS, salida 0, ningún problema en el árbol final |
| `npm ci --dry-run --ignore-scripts --no-audit` | PASS; manifests/lockfile aceptados. Es un ensayo, no otra instalación limpia completa |
| YAML Compose contra esquema oficial con AJV 2020 | PASS estático; no equivale a `docker compose config` ni a ejecutar contenedores |
| Hashes/versiones OpenAPI vs versión Medusa instalada | PASS; no verifica respuestas HTTP reales |
| Repetir inicialización local con archivos existentes | Rechazo esperado, salida 1; `.env` preservado byte por byte |
| Migración con URL ficticia de host productivo | Rechazo esperado por guard local antes de iniciar CLI; sin conexión de red |
| `git check-ignore` sobre `.env`, `.env.test`, `.local`, dependencias/cache/scaffold | PASS, los ocho destinos comprobados están ignorados |
| Revisión final de 57 archivos candidatos a versionar | PASS: valores secretos locales ausentes, enlaces Markdown locales existentes, UTF-8 válido y secretos vacíos en `.env.example`; comprobación limitada, no escáner universal de secretos |
| Sockets locales 127.0.0.1:5432 y :6379 | Ambos no disponibles |
| `medusa develop --help` | Confirmó `--host`, `--port` y uso de `PORT` en la versión instalada |
| `npm audit --json` | 6 hallazgos abiertos: 5 moderados, 1 alto; salida de auditoría 1. `audit fix` sin force no los corrigió |
| `medusa.js` | Sigue vacío, 0 bytes |

Los primeros intentos de pruebas/lint detectaron fallo de SWC nativo: no podía materializar su binding en caches con las ACL exigidas. Se probó cache en el workspace y WASM publicado de la misma versión; no resolvieron la carga nativa de esta combinación. Se retiró el WASM de prueba y se configuraron ts-node/Jest con TypeScript, sin parchear dependencias ni cambiar ACL externas. Después pasaron las comprobaciones finales. También se corrigieron el tipo union de worker y la inclusión explícita de tipos Jest detectados por el primer typecheck.

### Pendientes y límites actuales

- Docker no localizado; no contenedores construidos/ejecutados ni validación Linux de la imagen.
- Sin PostgreSQL/Redis locales: no migraciones, administrador de desarrollo, arranque HTTP ni pruebas de integración. Hay tres pruebas HTTP escritas (salud, Admin sin credenciales, Store sin publishable key), aún no ejecutadas.
- No pruebas de reinicio/persistencia, workflows/subscribers/jobs, pedidos, inventario, pagos, Upstash, carga, memoria ni backup/restore.
- No se instaló storefront, FastAPI ni integraciones GCS/Mercado Pago/Cloudflare/ERP. El peer PostHog instalado para sanear dependencias no configura ni activa una integración.
- Auditoría de dependencias abierta; no hay entrega productiva aprobada. Presupuesto USD 5 y memoria 1 GiB siguen sin validar.

Estado de la fase 1: base instalada y compilada; aceptación operacional pendiente de un entorno de datos **local y aislado**. La base Railway productiva permanece excluida.

## Preparación Contabo/Coolify — 2026-12-29

Nueva instrucción del usuario sustituye la dependencia de Docker/BD locales: preparar despliegue en Coolify existente, sin tocar servicios Contabo ni ejecutar migraciones Railway. Dominio confirmado por el usuario: `https://commerce.articulosreligiososgarpe.com`. No se conectó a esos servicios ni se publicaron cambios GitHub.

### Auditoría y cambios

Medusa instalado, manifests y lockfile: **2.25.6**, conservado. No había Dockerfile de producción; solo `infra/docker/Dockerfile.dev`. Se preparó Dockerfile raíz multistage (`build`, `runtime-dependencies`, `runtime`) con workspace/lockfile originales, Admin oficial, usuario no privilegiado, puerto 9000 y entrypoint sin migraciones automáticas. No se instalaron dependencias ni software nuevos.

`shared` se permite en `NODE_ENV=production` solo con `APP_DEMO_MODE=true`. Los módulos heredan `REDIS_URL` si no hay override; Redis TCP privado necesita excepción explícita demo, password y host privado. PostgreSQL mantiene verificación TLS, normaliza `sslmode` admitidos y permite CA inline/archivo. Provider local oficial con origen HTTPS y volumen estático para imágenes públicas de demo.

Mantenimiento inicial no carga Medusa ni conecta bases. `/health` permanece 503, mientras un probe separado comprueba disponibilidad para el operador. Los wrappers de preflight/migración/invitación exigen confirmación explícita y destino esperado. Migración además requiere referencia de backup y advisory lock; no garantiza que el operador haya verificado realmente ese backup. Listado completo de cambios en `docs/COOLIFY_AUDIT.md`.

### Verificaciones ejecutadas sin Docker/BD

| Comando/control | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | PASS, salida 0 |
| `npm.cmd run lint` | PASS, 0 issues |
| `npm.cmd run test:unit` | PASS, **31 pruebas** de configuración, TLS, CORS, Redis y demo |
| `npm.cmd run test:deployment` | PASS, **11 pruebas** de aprobación, destino, backup, serialización/cleanup, puertos y health/mantenimiento |
| `npm.cmd run build:production` | PASS, backend y Admin; `NODE_ENV=production`, Admin habilitado y placeholders sin secretos reales |
| Carga del `medusa-config.js` compilado con fixtures | PASS: shared demo, TLS verificado, URL SSL normalizada, Admin `/app`; sin abrir clientes |
| `public/admin/index.html` del artefacto | Existe; Admin oficial incluido |
| Exports runtime `@medusajs/framework/pg` y cliente Redis ya dependiente del framework | Resuelven correctamente; no se crearon conexiones |
| Sintaxis `node --check` de scripts operacionales | PASS |
| Revisión estática Dockerfile | Etapa runtime, USER node, EXPOSE 9000, sin setup/seed/migración en RUN; no equivale a construir/ejecutar Docker |
| `npm ls --all --json` | PASS, sin problemas de dependencias |
| `npm ci --dry-run --omit=dev --ignore-scripts --no-audit` | PASS; ensayo no mutante de layout de producción, no instalación Linux |
| `npm.cmd run verify:release` | PASS sobre 69 candidatos Git: sin `.env` reales, llaves privadas ni secretos locales conocidos |
| Enlaces locales en documentos vigentes | PASS |
| `npm audit --json` | **6 hallazgos abiertos**, 5 moderados/1 alto, 0 críticos; exit 1 de auditoría, no corregidos ni forzados |

Las pruebas de preflight/migración inyectan **clientes falsos**. Sus logs de éxito no demuestran conexión a Railway o Redis reales. Las pruebas HTTP de health/mantenimiento usan un servidor efímero loopback de Node, no un contenedor Medusa. Las tres pruebas HTTP completas originales siguen sin ejecutar, para no crear ni tocar bases.

La verificación detectó/corrigió un delimitador de configuración y el intento de resolver `@medusajs/framework/package.json`, subpath no exportado: ahora se resuelve desde el entrypoint público del framework. También detectó rutas erróneas `/app`, `/store`, `/admin`, `/health` en valores de origen de la plantilla Coolify; se corrigieron a origen HTTPS sin ruta. Las comprobaciones finales usan esos valores corregidos.

### Pendiente del operador autorizado

1. Revisar/publicar GitHub: este repositorio local no tenía commits/remoto al auditar; no se hizo push.
2. Crear únicamente los nuevos recursos Medusa/Redis en Coolify y construir la imagen allí; no se verificó Docker Linux localmente.
3. Confirmar red, password Redis, persistencia, DNS/HTTPS, permisos del volumen y recursos del VPS.
4. Confirmar versión/esquema Railway y confianza CA/SAN para su URL pública TCP. No desactivar validación TLS si falla.
5. Tras autorización concreta: preflight remoto, backup verificado, migración manual controlada e invitación Admin; no ejecutados en esta tarea.
6. Salir de mantenimiento y comprobar `/health`, login/Admin/API, reinicio y persistencia. Resolver auditoría y pruebas de operación antes de cobros reales.

Instrucciones exactas en `docs/COOLIFY_RUNBOOK.md`; no utilizar el Compose histórico de desarrollo para el despliegue.

## Remoto GitHub proporcionado — 2026-12-29

El usuario proporcionó `https://github.com/Marcus2012/medusa-santiago-mcp`. Se registró como `origin` con sufijo `.git`. `git remote get-url origin` confirma la URL; `git ls-remote origin` terminó con salida 0 y sin referencias visibles. No se crearon commits ni se hizo push.

El primer intento de escritura fue bloqueado por permisos de `.git/config`. La excepción de ejecución permitió escribir, pero el usuario del host difería del propietario sandbox; se utilizó `-c safe.directory` con la ruta exacta solo para ese comando. No se cambió configuración global, propietario ni ACL. `verify:release` volvió a pasar sobre 69 candidatos, sin `.env` reales ni secretos locales conocidos.

## Publicación solicitada por el usuario — 2026-12-29

El usuario confirmó que desea subir el proyecto al repositorio proporcionado. La revisión previa y posterior al staging pasó sobre 69 archivos candidatos, excluyendo `.env` reales, dependencias, cachés, datos locales y llaves. El remoto no tenía ramas al comenzar esta publicación. Se utiliza la identidad Git ya configurada, sin modificarla ni cambiar configuración global.

La comprobación de whitespace detectó espacios del README heredado de workflows y de los snapshots oficiales. Se corrigió el README; los OpenAPI se conservan intactos para mantener sus SHA-256 y tienen una excepción de estilo limitada en `.gitattributes`. Ningún paso de publicación ejecuta migraciones ni modifica Contabo/Railway.

## Corrección de confianza TLS PostgreSQL — 2026-12-29

Entorno: Windows/PowerShell, dependencias existentes Medusa 2.25.6, sin Docker ni conexiones a servicios remotos. Se revisaron `medusa-config.ts`, `readEnvironment`, el loader PostgreSQL de Medusa y las implementaciones instaladas de Knex/pg. El anidamiento `databaseDriverOptions.connection.ssl` ya era compatible y el soporte inline básico ya existía. Se reforzaron normalización/validación PEM, errores sin contenido sensible y rechazo de `sslmode` duplicado; se documentó la provisión de la CA auténtica. PostgreSQL local sin TLS sigue admitido en desarrollo sin CA. No se modificaron módulos comerciales, integraciones MCP, Redis, puerto, worker mode ni healthcheck.

| Comando desde la raíz | Resultado ejecutado |
| --- | --- |
| `npm.cmd run typecheck` | PASS, también después del ajuste final |
| `npm.cmd run lint` | PASS final sin advertencias; el primer pase señaló un `Error` genérico dentro de validación PEM, corregido a `MedusaError` |
| `npm.cmd run test:unit` | PASS, 53/53: CA inline/archivo/bundle, saltos reales/escapados, errores PEM/ruta, flags, conflictos SSL y PostgreSQL local |
| `npm.cmd run test:deployment` | PASS, 11/11; incluye healthcheck y operaciones con clientes simulados |
| `npm.cmd run build` | PASS backend/Admin; primer pase previo al ajuste de lint |
| `npm.cmd run build:production` | PASS final backend/Admin, entorno production con placeholders sintéticos y sin servicios |
| `npm.cmd run verify:release` | PASS, 69 candidatos, sin `.env` reales, llaves privadas ni secretos locales conocidos |
| `git diff --check` | PASS |

Tres casos unitarios construyen la conexión mediante `ModulesSdkUtils.createPgConnection` de Medusa, inspeccionan Knex e instancian su driver `pg.Client`, sin llamar a `connect`: prueban que `ca` y `rejectUnauthorized: true` sobreviven a `sslmode=require/verify-ca/verify-full`, conservando la verificación predeterminada de hostname y parámetros ajenos a SSL. Usan certificados públicos incluidos en Node como datos sintéticos; no certifican la identidad de Railway.

Limitaciones: no se obtuvo el certificado real, no se hizo preflight remoto, handshake TLS, despliegue, migración ni prueba HTTP de Medusa con BD. La solución en producción depende de que el operador configure la CA auténtica de su instancia y un certificado servidor válido para el hostname público TCP, y despliegue la imagen actualizada. Procedimiento y fuentes oficiales con fecha en `DEPLOYMENT.md`. Las pruebas de integración con BD siguen pendientes de recursos aislados; Railway producción no se utilizó como entorno de pruebas.

### Revisión completa de la ruta de despliegue y diagnóstico runtime — 2026-12-29

Se revisaron archivos versionables de configuración, Dockerfile/contexto, wrappers de build, arranque/preflight/migración, plantillas y referencias a PostgreSQL/TLS en el repositorio, además de las implementaciones instaladas Medusa/Knex/pg. No se leyeron ni imprimieron credenciales de producción. Se conservó el trabajo TLS previo. Se agregó `infra/docker/db-config-check.cjs` a la imagen para inspeccionar la configuración compilada mediante el constructor real Medusa/Knex/pg con pool mínimo cero y sin `connect`; informa solo host, puerto, modo worker, política TLS, número de CA y huellas/vigencia, sin PEM, usuario, contraseña ni URL.

El Dockerfile conserva puerto, ENTRYPOINT, worker mode y HEALTHCHECK. No incorpora material de confianza de Railway en capas ni requiere modificar el almacén global: la CA privada se suministra por runtime/mount. No se cambiaron proveedores Redis/PostgreSQL, dependencias, lockfile, módulos comerciales ni integraciones MCP. Se ampliaron `DEPLOYMENT.md` y el runbook con extracción administrativa SQL/SSH de CA, huella/SAN, diagnóstico de imagen obsoleta y carga en Coolify sin interpretar PEM como nombres de variables.

Comandos ejecutados nuevamente desde la raíz, Windows/PowerShell, dependencias existentes y wrappers de caché/telemetría del workspace:

| Comando / comprobación | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | PASS |
| `npm.cmd run lint` | PASS sin advertencias |
| `npm.cmd run test:unit` | PASS 53/53 |
| `npm.cmd run test:deployment` | PASS 15/15; cuatro casos nuevos del diagnóstico con Medusa/Knex/pg reales sin conexión; operaciones remotas siguen simuladas |
| `npm.cmd run build` | PASS backend/Admin |
| `npm.cmd run build:production` | PASS backend/Admin con placeholders sintéticos, sin servicios |
| Diagnóstico ejecutado contra `.medusa/server/medusa-config.js` compilado | PASS: `connectionAttempted=false`, `rejectUnauthorized=true`, `customCaCount=1`, `workerMode=shared`; subprocess con entorno sintético y certificado público incluido en Node, sin handshake |
| `node --check infra/docker/db-config-check.cjs` | PASS |
| `npm.cmd run verify:release` | PASS 71 candidatos Git, sin `.env` reales, llaves privadas ni secretos locales conocidos |
| `git diff --check` | PASS |

No se construyó Docker Linux, no se hizo commit/push y no se modificó Coolify/Railway. No se ejecutaron pruebas HTTP/integración con BD ni migraciones, porque no hay servicios aislados autorizados disponibles. La CA real y SAN del PostgreSQL público siguen sin verificarse: los certificados sintéticos prueban propagación de opciones, no conectividad ni identidad remota. No declarar producción resuelta hasta obtener CA auténtica, construir/desplegar la imagen actual, comparar la huella cargada, pasar preflight remoto autorizado y comprobar `/health` 200 con Medusa activo. `shared`/Redis privado siguen bajo el perfil demo existente; las condiciones de checkout comercial no cambian.

## CA Base64 y diagnóstico de lectura PEM — 2026-12-29

Se agregó la variable propia `APP_DB_TLS_CA_BASE64` como alternativa exclusiva a PEM inline o archivo montado. Se comprueban alfabeto/padding canónico de Base64 antes de decodificar, se normalizan CRLF/CR y saltos escapados, y cada bloque se valida mediante `crypto.X509Certificate`. Se mantienen `rejectUnauthorized=true`, verificación predeterminada de hostname y protección contra parámetros SSL de URL. El error de lectura indica fuente y motivo sin incluir contenido, ruta ni credenciales. La configuración de producción registra fuente, cantidad, huella SHA-256 y vigencia de los certificados, sin PEM/Base64 ni secretos.

El Dockerfile conserva puerto 9000, USER node, ENTRYPOINT y HEALTHCHECK. El wrapper de build vacía también la fuente Base64 y la CA solo se recibe en runtime. `compose.yaml` no se modificó (`git diff --exit-code -- compose.yaml`: PASS); no se cambiaron proveedores, lógica comercial, MCP, dependencias ni lockfile. Plantillas y documentación actualizadas con obtención confiable de CA, codificación y configuración exacta Coolify.

Comandos ejecutados desde la raíz en Windows/PowerShell, dependencias existentes y wrappers del workspace:

| Comando / verificación | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | PASS |
| `npm.cmd run lint` | PASS sin advertencias |
| `npm.cmd run test:unit` | PASS 67/67, incluidos Base64/PEM malformados, fuentes incompatibles, bundles y paso de la CA decodificada por Medusa/Knex/pg sin conexión |
| `npm.cmd run test:deployment` | PASS 15/15; healthcheck con mantenimiento false comprueba explícitamente la ruta `/health`, acepta 200 y rechaza 503 |
| `npm.cmd run build` | PASS backend/Admin |
| `npm.cmd run build:production` | PASS backend/Admin; logs de build con confianza pública y cero CA personalizadas, sin certificados runtime |
| Diagnóstico real de `.medusa/server/medusa-config.js` compilado con entorno sintético Base64 | PASS: log `source=base64`, una CA, `rejectUnauthorized=true`, `connectionAttempted=false`, `workerMode=shared`; sin PostgreSQL/Redis |
| `npm.cmd run verify:release` | PASS 71 candidatos, sin `.env` reales, llaves privadas ni secretos locales conocidos |
| `git diff --check` | PASS |

Mantenimiento true sigue deteniendo Medusa y `/health` responde 503 deliberadamente; su probe de operador es `/maintenance/ready`. Para el servicio operativo se documenta `APP_MAINTENANCE_MODE=false`, conservando el healthcheck real. No se hace que una API detenida responda como disponible.

No se accedió a Coolify ni Railway, no se obtuvo la CA real, no se hizo handshake remoto, no se construyó/arrancó Docker Linux y no se ejecutaron migraciones ni pruebas con BD. La estructura local de X509 y la huella no prueban por sí solas correspondencia con el servidor remoto; sigue pendiente del operador obtener la CA por canal administrativo, comparar huella y pasar el preflight autorizado contra host/base exactos, y comprobar `/health` 200. Procedimiento en `DEPLOYMENT.md`; fuentes Railway/pg consultadas el 2026-12-29. No hubo commit ni push en esta tarea.

## Diagnóstico del commit 0982743 y conexión Railway de solo lectura — 2026-12-29

Esta fase incorpora la autorización expresa de la nueva tarea para diagnosticar conexión/certificado y `/health`. Los registros previos de «sin conexión remota» describen sus fases, no el resultado de esta comprobación posterior. No autoriza migraciones, cambios de servicios ni pruebas comerciales en producción.

### Causa reproducida y alcance

Se leyó con `git show` el `environment.ts` de `0982743`, se transpilo en memoria y se evaluó con una CA sintética proporcionada únicamente en `APP_DB_TLS_CA_BASE64`. Resultado: `supportsBase64=false`, `rejectUnauthorized=true`, `caReachedPgConfig=false`. El commit no implementa esa variable. El árbol de trabajo sí la implementa y todavía no tiene nuevo commit. Por tanto la imagen de ese SHA ignora la CA cuando Coolify usa solamente Base64. No se inspeccionaron las variables del contenedor remoto; esa conclusión sobre su configuración depende de que sea la fuente única indicada por el operador.

La revisión del código instalado cubrió `pgConnectionLoader`, `prepareSharedResourcesAndDeps` para módulos/migraciones, `mikroOrmConnectionLoader`, `mikroOrmCreateConnection`, pool del dispatcher y wrappers propios de preflight/migración. No hay bases particulares declaradas en los módulos del proyecto; no se parcheó `node_modules`. Nuevas pruebas instancian las configuraciones reales de MikroORM (compartida y no compartida) y dispatcher sin abrir conexiones, comprobando la CA final del cliente pg.

### Conexión externa y HTTP ejecutados

Se ejecutó una única sesión diagnóstica contra Railway usando URL y CA del archivo privado ignorado, el helper **compilado** actualizado y `pg.Client` del framework. Los valores no relacionados con la base (JWT/cookie y Redis ausente) se completaron con placeholders en memoria para validar el entorno del helper; no se usaron para autenticar, conectar Redis ni cambiar el servicio. No se imprimieron credenciales. Se ejecutó únicamente `SELECT 1`, con timeout y cierre del cliente; no se corrieron suites contra Railway ni migraciones.

- `ok=true`, `select1=true`, TLS **1.3**, `authorized=true`, hostname validado.
- Servidor: `CN=localhost`, emisor `CN=root-ca`, SAN incluye `DNS:switchyard.proxy.rlwy.net`; vigencia 2026-12-29 06:39:28 UTC a 2029-03-28 06:39:28 UTC.
- CA cargada y raíz presentada: huella SHA-256 coincidente `5F:F1:B1:10:18:53:B3:93:CE:80:10:8F:48:6C:BE:84:08:B9:24:EB:7E:93:20:B8:6D:06:98:4A:18:DC:D9:DE`, vigente hasta 2036-12-26 01:01:28 UTC.
- GET HTTPS mediante Node, validación TLS normal, a `https://commerce.articulosreligiososgarpe.com/health`: **HTTP 503**. No hay evidencia de arranque exitoso de Medusa ni HTTP 200. El intento inicial mediante web no pudo acceder; el GET de Node sí devolvió ese código.

Esto demuestra que la CA guardada permite verificar el PostgreSQL actual desde este entorno. No demuestra que el contenedor Coolify la esté recibiendo ni modifica su imagen, red o variables. El comando independiente `db-diagnose.cjs` permite comprobarlo dentro del contenedor actualizado, cargando el `medusa-config.js` completo de producción.

### Pruebas y build ejecutados desde la raíz

| Comando / comprobación | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | PASS |
| `npm.cmd run lint` | PASS sin advertencias |
| `npm.cmd run test:unit` | PASS 70/70, incluidos MikroORM y dispatcher sin conexión; Node emite advertencia experimental de VM Modules |
| `npm.cmd run test:deployment` | PASS final 19/19, cero omitidas |
| Fixture TLS real con `pg.Client` | PASS: CA correcta + `SELECT 1`; rechaza CA incorrecta, SAN incorrecto y certificado vencido |
| `npm.cmd run build` | PASS backend/Admin |
| `npm.cmd run build:production` | PASS backend/Admin con placeholders; sin servicios |
| `node --check infra/docker/db-diagnose.cjs` | PASS |
| `git diff --exit-code -- compose.yaml` | PASS, Compose intacto |
| `git diff --check` | PASS |
| `npm.cmd run verify:release` | PASS 73 candidatos, sin `.env` reales, llaves privadas ni secretos locales conocidos |

El fixture TLS es un servidor efímero loopback del protocolo mínimo PostgreSQL, no una instalación/base PostgreSQL. Genera certificados/llaves temporales mediante OpenSSL de Git para Windows dentro de `.cache`, los elimina al terminar y no los versiona. Puede omitirse si falta OpenSSL en otro entorno; **en esta ejecución no se omitió**. El primer intento de generar un certificado vencido con duración negativa fue rechazado por OpenSSL; se corrigió el fixture para usar fechas explícitas con `openssl ca`, y la suite completa pasó después.

El nuevo script independiente solo permite una conexión de diagnóstico y `SELECT 1`, verifica TLS/hostname/vigencia y registra metadatos públicos; los fallos se reducen a etapa/código permitido. Su ejecución exige destino exacto mediante `--approve --expect-host --expect-database` antes de cargar la aplicación. No hay commit/push/deploy en esta tarea, ni cambios comerciales, MCP, Redis, Compose o credenciales. Pendiente publicar el árbol validado, construir el nuevo SHA en Coolify, confirmar CA en runtime, ejecutar el diagnóstico allí y verificar `/health` 200 con `APP_MAINTENANCE_MODE=false`.
