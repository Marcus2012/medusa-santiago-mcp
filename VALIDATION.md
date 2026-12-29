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


## Inventario de esquema Railway ? 2026-12-29

Tras confirmar el operador que la base es exclusiva para Medusa y no tiene backup, se consultaron identidad, cat?logo de relaciones y presencia de tablas mediante pg con TLS verificado, dentro de BEGIN READ ONLY seguido de ROLLBACK. Resultado: base railway, esquema public, search_path habitual, cero tablas/vistas/secuencias/foreign tables de usuario en el cat?logo; tax_provider, payment_provider y region_country ausentes. La base inspeccionada no est? inicializada para Medusa. No se leyeron filas comerciales ni se ejecutaron migraciones o escrituras. No existe a?n un respaldo verificado; el inventario no sustituye un backup. Pendiente respaldo inicial y autorizaci?n expl?cita de migraciones, conforme a AGENTS.md.


## Inicializacion Railway autorizada por el usuario - 2026-12-29

El usuario autorizo explicitamente preparar el respaldo y aplicar migraciones sobre la base railway exclusiva de Medusa. Tambien confirmo que puede abrir Terminal de Coolify para la fase que necesita Redis privado. No se modificaron servicios Contabo/Coolify desde este entorno, Compose, codigo comercial, MCP, dependencias o lockfile.

### Respaldo inicial ejecutado

Se confirmo PostgreSQL remoto 18.7 (Debian 18.7-1.pgdg13+5), con cero tablas de usuario antes de migrar. No habia pg_dump/pg_restore en PATH. Se descargaron binarios portatiles EDB 18.7-4 dentro de .cache/pg-tools, verificados contra el SHA-256 oficial c9bf7cec5fc3943bd89a3212db22d23394b1b14fa021432395bd1cbd05e77347. Se extrajeron unicamente pg_dump.exe, pg_restore.exe y DLL de cliente (30 archivos); no se instalo un servidor PostgreSQL ni Docker ni se creo una base local. Fuente consultada: https://www.enterprisedb.com/download-postgresql-binaries y sidecar https://get.enterprisedb.com/postgresql/postgresql-18.7-4-windows-x64-binaries.zip.sha256.

pg_dump 18.7 ejecuto un backup CUSTOM con snapshot serializable-deferrable, lock-wait-timeout=10s y TLS libpq verify-full con la CA confirmada. Credenciales suministradas solo por entorno del proceso, nunca argumentos. Archivo privado: backups/railway-initial-20261229/railway-before-medusa.dump (860 bytes; la base estaba vacia). Creado 2026-12-29T18:21:24.787Z; SHA-256 623d20515e0bdec199c66dad89b0611d799b66fb4045169c26b2c79dd691da2e. pg_restore --list y extraccion completa del archivo a SQL pasaron. Esto verifica lectura/integridad estructural del backup, NO es una restauracion real ejecutada. Manifest y SQL de verificacion conservados junto al backup, todos ignorados por Git. Referencia: railway-before-medusa-20261229-sha256-623d20515e0bdec199c66dad89b0611d799b66fb4045169c26b2c79dd691da2e.

### Esquema y enlaces ejecutados

Se uso infra/docker/migrate.cjs con --approve, host/base esperados, referencia del backup y advisory lock 731427900. El callback llamo al CLI oficial instalado Medusa 2.25.6 desde la aplicacion compilada con db:migrate --skip-scripts --execute-safe-links --concurrency 1. El wrapper comprobo nuevamente que la base seguia vacia antes de escribir. Exit code 0, esquema y sincronizacion segura de enlaces completados; 192 migraciones registradas por el log. No se ejecuto db:setup, seeds ni invitaciones Admin.

El CLI tambien ejecuto su fase oficial de indices de busqueda: el subproceso cargo modulos y emitio avisos de Redis inaccesible en el placeholder local 127.0.0.1:1, pero reporto Search indexes already up-to-date y termino con codigo 0. No se cambio el Redis real ni se abrio su puerto privado. Los scripts de migracion de datos se omitieron expresamente en esta fase y siguen pendientes dentro de Coolify, donde Redis es accesible. No presentar esta fase como db:migrate completo con scripts.

Verificacion posterior ejecutada en transaccion de solo lectura (2026-12-29T18:29:00.855Z): 150 tablas de usuario, 192 entradas en mikro_orm_migrations; presentes tax_provider, payment_provider, region_country, currency, locale, fulfillment_provider, notification_provider, product, customer, store y order. script_migrations aun no existe, consistente con scripts pendientes. TLS activo TLSv1.3. Lock del wrapper liberado al finalizar. Log privado: .local/migration-schema-20261229.log.

### Validaciones y siguiente paso pendiente

Antes de operar: npm.cmd run test:deployment PASS 19/19. pg_dump --version y pg_restore --version: 18.7. node --check sobre runners privados: PASS. npm.cmd run verify:release: PASS 73 candidatos, sin secretos ni archivos privados. No se recompilo ni se cambiaron fuentes de aplicacion: se uso el artefacto ya validado de f50ccc9.

Se pidio al operador mantener APP_MAINTENANCE_MODE=true, desplegar el mismo commit y ejecutar en Terminal el comando guardado en .local/coolify-finish-migrations.txt. Ese comando usa runtime.cjs migrate con --approve, destino fijo y la referencia real del backup, sin skip-scripts; revisara el esquema idempotentemente y completara los scripts oficiales con Redis privado. Aun no se recibio el resultado. Despues de exito, cambiar mantenimiento a false, redeploy y verificar /health 200. No se declara completada la inicializacion operativa ni HTTP 200 mientras esos pasos esten pendientes.

Comprobacion HTTPS posterior: /maintenance/ready = HTTP 200; /health = HTTP 503. El contenedor esta disponible para Terminal en mantenimiento; no representa Medusa activo. Sigue pendiente recibir salida de los scripts finales ejecutados por el operador.


## Scripts finales ejecutados en Coolify por el operador - 2026-12-29

El operador aporto la salida del wrapper runtime.cjs migrate con destino y backup correctos. El log confirma esquema y enlaces al dia, conexiones Redis establecidas, indices de busqueda al dia y Migration scripts completed a las 18:32:03. La sesion volvio al prompt sin error visible. Una consulta posterior de solo lectura verifico seis filas en script_migrations, todas con finished_at informado: backfill-refund-status, normalizacion de moneda, enlaces de opciones, shipping profile, proveedor de impuestos y reconciliacion de stock. Los otros cuatro scripts listados pertenecen a RBAC/cloud RBAC y se omiten mediante isDisabled cuando RBAC no esta instalado, segun el codigo oficial inspeccionado. No se alteraron marcadores ni se ejecutaron scripts manualmente fuera del CLI.

Inicializacion de esquema, enlaces y scripts aplicables completada. Falta activar Medusa con APP_MAINTENANCE_MODE=false, redeploy y comprobar /health HTTP 200. No hubo otro commit ni cambios de codigo en esta comprobacion.


## Arranque confirmado tras salir de mantenimiento - 2026-12-29

El operador mostro /app/login cargado por HTTPS tras el redeploy. GET HTTPS independiente a /health el 2026-12-29T18:36:11.322Z: HTTP 200, cuerpo "OK". Inicializacion y arranque de Medusa verificados. No se probo login de administrador, flujo comercial, pagos ni recuperacion; no se creo cuenta Admin en esta comprobacion.


## Diagnostico de aceptacion de invitacion Admin - 2026-12-29

El operador reporto formulario de invitacion con mensaje generico. Sus logs muestran POST /auth/user/emailpass/register HTTP 200 y POST /admin/invites/accept HTTP 401 (no se comprobo un error 500). Consultas de solo lectura verificaron cero usuarios para el correo solicitado, una invitacion vigente sin aceptar y una identidad emailpass sin user_id asociado. No se consultaron hashes de contrasena ni se modificaron registros. El token guardado tiene 288 caracteres; no se imprimio su valor. El flujo oficial captura excepciones de aceptacion y devuelve Unauthorized, por lo que el log HTTP aportado no identifica la causa interna.

Se inspeccionaron dashboard invite, middlewares, workflow accept-invite y validateInviteToken del User Module. Se preparo .local/check-admin-invite-command.txt, ignorado por Git: comprobacion temporal de solo lectura para ejecutar en Terminal Coolify, validar firma del token guardado con JWT configurado y devolver solo booleanos/metadatos. Sintaxis JavaScript comprobada con vm.Script; no ejecutada aun dentro del contenedor ni considerada solucion. Pendiente salida del operador para distinguir enlace/token y fallo de workflow. No se cambiaron core, autenticacion, permisos ni contrasenas.


## Comprobacion de invitacion y procedimiento administrativo oficial preparado - 2026-12-29

La captura del diagnostico ejecutado en Coolify informa inviteFound=true, accepted=false, unexpired=true, storedTokenLength=288 y storedSignatureValid=true. Esto valida el token almacenado con la configuracion actual, no compara el token de la URL del navegador ni identifica por si solo la excepcion oculta por HTTP 401.

Dado que existe una identidad emailpass sin usuario y la contrasena anterior fue expuesta, se preparo un procedimiento temporal privado en .local/complete-admin-account-command.txt. Se ejecuta con medusa exec dentro del contenedor, verifica destino, correo exacto, ausencia de usuario, una invitacion activa y una identidad correspondiente; valida la invitacion mediante User Module; actualiza la contrasena mediante Auth Module updateProvider; ejecuta acceptInviteWorkflow oficial y verifica la vinculacion. No escribe SQL manual ni modifica core o rutas HTTP. Si ya existe usuario, no lo duplica ni cambia su contrasena. En fallo devuelve etapa, bandera passwordChanged y mensaje redactado.

La contrasena nueva se introduce dos veces con read -s desde /dev/tty (minimo 16 caracteres), solo en el entorno de un proceso CLI; no queda en archivos, argumentos, historial ni logs previstos. Sintaxis CJS y Bash comprobadas. Cuatro comprobaciones aisladas con mocks pasaron: exito, cuenta ya existente, destino incorrecto y redaccion de errores de workflow. El procedimiento no se ha ejecutado contra produccion; aun no se declara creada la cuenta. Pendiente ejecucion del operador y resultado seguro.


## Correccion del contrato de exportacion de medusa exec - 2026-12-29

La salida del operador mostro File doesn't default export a function to execute antes de que el CLI cargara recursos y ejecutara el callback. El procedimiento anterior usaba module.exports=function; fue un error del helper preparado. El dynamicImport instalado devuelve require del CJS y exec consume .default, por lo que la exportacion correcta es exports.default=function. No se atribuye este fallo a la base, TLS ni al operador.

Se corrigieron el helper privado y el procedimiento de copia. Prueba con dynamicImport real: exportacion anterior default=undefined, exportacion corregida default=function. Cuatro checks aislados del helper corregido pasaron (exito, ya existente, destino incorrecto y fallo redactado), mas node --check. Se preparo .local/fix-admin-export-command.txt: cambia la linea en el contenedor, comprueba el export con el cargador real y ejecuta el wrapper de contrasena oculta. Todavia no se ejecuta la funcion en produccion ni se declara creada la cuenta.


## Repeticion de preflight de contrasena: diagnostico de transporte - 2026-12-29

El operador reporto dos ejecuciones con export corregido que alcanzaron preflight y devolvieron passwordChanged=false y longitud insuficiente. No se asume una contrasena concreta ni se pide compartirla. Se preparo un wrapper privado con IFS= read -s, conservacion de espacios, confirmacion doble y verificacion anterior al CLI que muestra solo presencia y cantidad de caracteres; rechaza entradas menores de 16 antes de cargar Medusa. Se transfiere como payload Base64 de codigo sin credenciales para evitar alteraciones del pegado multilinea.

Bash -n PASS. Cuatro casos aislados de transporte/umbral (0, 15, 16 y 24 caracteres sinteticos) PASS; roundtrip del payload contra el wrapper local PASS. No se ejecuto en produccion y no se cambio ninguna cuenta. Pendiente recibir charactersReceived y el resultado del CLI para distinguir entrada incompleta de perdida durante la carga.


## Cuenta administradora completada - 2026-12-29

El operador ejecuto el procedimiento oficial desde Coolify con una contrasena nueva de 20 caracteres introducida de forma oculta. Salida a las 19:10:53: ok=true, accountCreated=true, passwordChanged=true, identityLinked=true y Finished executing script. Una consulta posterior de solo lectura confirmo exactamente un usuario activo para el correo solicitado, con identidad emailpass vinculada al mismo user_id. No se consultaron hashes, contrasenas o tokens. No se cambio core, rutas de autenticacion ni logica comercial. Creacion de cuenta completada; pendiente que el operador compruebe su inicio de sesion en el navegador con la nueva contrasena.
