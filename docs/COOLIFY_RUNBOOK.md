# Desplegar API y Admin en Contabo/Coolify

Fecha: 2026-12-29. Proyecto existente **GARPE-Ecommerce**. URL final **https://commerce.articulosreligiososgarpe.com**. Preparación para demo del 2026-12-30. No depende de Docker local, WSL ni Docker Desktop.

## 1. Preparar el repositorio

Medusa existente 2.25.6, no ejecutar el generador. Desde PowerShell, en la raíz:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:unit
npm.cmd run test:deployment
npm.cmd run build:production
npm.cmd run verify:release
```

No ejecutar `local:init`, `local:up`, `compose.yaml`, `db:setup` ni migraciones desde Windows para esta entrega. El build usa placeholders públicos contra puertos no operativos, compila API/Admin y no requiere PostgreSQL/Redis ni secretos reales.

El remoto `origin` está configurado como **https://github.com/Marcus2012/medusa-santiago-mcp.git**. La primera consulta no devolvió referencias. Para publicar cambios revisados desde este workspace, usar esta secuencia; después de la publicación inicial se reutilizan `main` y `origin`:

```powershell
git add .
npm.cmd run verify:release
git diff --cached --name-only
git diff --cached --check
git commit -m "Prepare Medusa demo deployment on Coolify"
git branch -M main
git push -u origin main
```

No volver a añadir `origin`. Si ya existe `main`, reutilizarla. Si Git rechaza la propiedad del repositorio creado por el sandbox, aplicar la excepción solo al comando concreto y a esta carpeta: `git -c safe.directory="C:/Users/Kevin/Documents/Cognitive Core/Cognitive Commerce/Medusa_Santiago_Commerce" status` (sustituir `status` por la operación deseada). No usar `safe.directory=*` ni modificar configuración global para esta tarea.

El scanner incluye archivos staged y tracked: detecta `.env` reales incluso si fueron agregados antes de `.gitignore`. No es un escáner completo de historia o de secretos desconocidos; revisar también GitHub Secret Scanning. No hacer push si hay un secreto en el diff. `.env.example` y `.env.coolify.example` son las únicas plantillas permitidas.

## 2. Redis nuevo y exclusivo de Medusa

Esto lo realiza el operador en Coolify; no modificar recursos existentes de otros servicios.

1. Dentro de **GARPE-Ecommerce**, elegir el entorno de la demo y **New Resource → Database → Redis / Valkey**.
2. Nombre propuesto: `redis-medusa-garpe-demo`. Elegir el mismo servidor Contabo y **Destination/network** que usará Medusa.
3. Campo **Image**: `redis:7.2.17-bookworm` (digest verificado en [IMAGE_VERSIONS.md](IMAGE_VERSIONS.md) si la UI admite fijarlo). Seleccionar explícitamente Redis; no adoptar otro motor/major por defecto sin probarlo.
4. Conservar el password generado. **Public access = Private**, **Port mappings vacío**, volumen persistente **`/data`**.
5. En **Custom Redis configuration**, configurar:

```conf
bind 0.0.0.0
protected-mode yes
port 6379
dir /data
appendonly yes
appendfsync everysec
maxmemory-policy noeviction
```

La documentación actual de Coolify indica que añade el password cuando esta configuración no contiene `requirepass`. Verificar autenticación antes de continuar; no usar un Redis abierto. Iniciar **solo este nuevo recurso**, esperar healthy y copiar su **Redis URL (internal)**. Ejemplo conceptual: `redis://:<password>@<nombre-contenedor>:6379/0`. No copiar su URL pública ni `localhost` como hostname de un contenedor diferente.

Redis es almacenamiento de sesiones, colas, workflows y locks; el volumen/AOF no sustituye backups ni pruebas de recuperación. `noeviction` evita borrar trabajo para hacer espacio, pero puede causar errores de escritura al agotar memoria. Monitorizar capacidad.

Fuentes: [Redis en Coolify](https://coolify.io/docs/databases/redis), [networking/configuración de BD](https://coolify.io/docs/databases/configuration/general).

## 3. Crear la aplicación de Medusa

En **GARPE-Ecommerce**, crear **una aplicación nueva** desde la integración GitHub ya configurada. No reutilizar ni editar un recurso existente de Next.js, FastAPI, Rust o MCP.

| Campo de Coolify | Valor para esta aplicación |
| --- | --- |
| Name | `medusa-garpe-demo` |
| Server / Destination | Contabo y la misma red/destination del Redis nuevo |
| Repository | El repo GitHub que contiene este workspace |
| Branch | `main`, o la rama que realmente publicaste |
| Build Pack / Build strategy | **Dockerfile**; no Compose, Nixpacks ni Railpack |
| Base Directory / Repository root | `/` |
| Dockerfile Location | `Dockerfile` relativo a la raíz; algunas UI muestran `/Dockerfile` |
| Docker Build Stage / Build stage | `runtime` (también es la última etapa del Dockerfile) |
| Install / Build / Start commands | Vacíos: el Dockerfile y ENTRYPOINT controlan estos pasos |
| Publish Directory / Static Site | No aplica / desactivado |
| Ports Exposes / internal container port | **`9000`** |
| Ports Mappings / Host port | **Vacío**; no ocupar el puerto 9000 del host ni puertos de otros servicios |
| Pre-deployment command | **Vacío** |
| Post-deployment command | **Vacío** |
| Automatic Deployments | Desactivado inicialmente; activar después de la demo con proceso de migración revisado |
| Preview Deployments | Desactivado inicialmente; no compartir Railway productivo con previews |

Un solo recurso/replica inicial. Verificar capacidad disponible sin detener ni redimensionar otros servicios. Como referencia de partida, Medusa recomienda al menos 2 GB RAM; no se ha medido esta instancia ni el pico de compilación en Contabo. No asumir que el build cabe en el límite de memoria del runtime.

En **Domains → Add domain** (o el campo Domains de versiones anteriores):

| Campo | Valor |
| --- | --- |
| Protocol | HTTPS |
| Domain | `commerce.articulosreligiososgarpe.com` |
| Internal Port | `9000` |
| Path | Vacío / raíz |
| Redirect HTTP to HTTPS | Activado |

Crear/verificar DNS A del subdominio hacia la IP pública del VPS; AAAA solo si IPv6 funciona. El proxy de Coolify termina HTTPS y enruta al contenedor HTTP 9000. No cambiar el proxy ni otros dominios existentes. No apuntar el dominio al puerto externo `:9000`.

Fuente de campos: [Dockerfile en Coolify](https://coolify.io/docs/applications/builds/dockerfile), [General y dominios](https://coolify.io/docs/applications/configuration/general).

## 4. Variables de entorno, solo Runtime

En **Environment Variables**, usar `.env.coolify.example` como plantilla. Para **todas** las variables: **Runtime=true, Buildtime=false**. Para secretos/URL con `$`, habilitar **Is Literal**. Usar **Normal view** para secretos bloqueados y certificados multilinea; mantener **Environment values in logs = Hide all values**. No pegar un `.env` real en Git ni en el Dockerfile. La imagen no necesita credenciales en build.

| Variable | Valor/acción | Requerida |
| --- | --- | --- |
| `NODE_ENV` | `production` | Sí |
| `PORT` | `9000` | Sí |
| `MEDUSA_WORKER_MODE` | `shared` | Sí, demo |
| `DISABLE_MEDUSA_ADMIN` | `false` | Sí |
| `APP_DEMO_MODE` | `true` | Sí para autorizar shared en producción |
| `APP_MAINTENANCE_MODE` | **`true` en primer despliegue**, después `false` | Sí |
| `APP_PUBLIC_URL` | `https://commerce.articulosreligiososgarpe.com` | Sí |
| `STORE_CORS` | Inicialmente `https://commerce.articulosreligiososgarpe.com`; añadir origen HTTPS exacto del Next.js cuando esté definido | Sí |
| `ADMIN_CORS` | `https://commerce.articulosreligiososgarpe.com` | Sí |
| `AUTH_CORS` | Inicialmente `https://commerce.articulosreligiososgarpe.com`; añadir origen del storefront si autentica clientes | Sí |
| `DATABASE_URL` | **URL pública TCP de Railway**, con credencial de la BD Medusa objetivo | Sí, secreto |
| `APP_DB_TLS_ENABLED` | `true` | Sí |
| `APP_DB_TLS_CA` | Certificado **CA** PEM de confianza si el servidor no encadena a CA pública; multilinea o `\n` escapados | Según certificado |
| `APP_DB_TLS_CA_BASE64` | Alternativa de una línea: Base64 estándar del PEM completo; definir solo una fuente CA/CA_BASE64/CA_PATH | Opcional |
| `APP_DB_TLS_CA_PATH` | Alternativa: ruta absoluta de CA montada, p. ej. `/run/certs/railway-ca.pem`; dejar vacío si usas CA inline | Opcional |
| `APP_DB_POOL_MIN` | `0` | Sí |
| `APP_DB_POOL_MAX` | `5` por pool/proceso; medir conexiones reales totales | Sí |
| `JWT_SECRET` | Secreto aleatorio nuevo, ≥32 caracteres | Sí, secreto |
| `COOKIE_SECRET` | Otro secreto aleatorio distinto, ≥32 caracteres | Sí, secreto |
| `REDIS_URL` | **Redis URL (internal)** generada por el recurso nuevo de Coolify | Sí, secreto |
| `APP_REDIS_ALLOW_PRIVATE_PLAINTEXT` | `true` solo para `redis://` autenticado en red privada demo; `false` si `rediss://` verificado | Sí |
| `CACHE_REDIS_URL`, `EVENTS_REDIS_URL`, `WE_REDIS_URL`, `LOCKING_REDIS_URL` | Omitir o dejar vacíos: heredan `REDIS_URL` | No |

No definir `APP_ALLOW_REMOTE_DATABASE=true`: no es necesario con `NODE_ENV=production`. No definir `MEDUSA_ADMIN_BACKEND_URL`/build URL: el Admin se compila para el mismo origen, por lo que el cambio de dominio no necesita secretos de build.

Para generar cada secreto en un terminal privado, ejecutar dos veces: `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. Copiar resultados distintos directamente a Coolify, sin enviarlos por chat, commits ni logs compartidos.

Las variables `APP_*` son configuración propia de este repositorio, no APIs nativas de Medusa. FastAPI/Rust/MCP llaman Admin API desde servidor con autenticación oficial; sus credenciales administrativas no pertenecen al navegador Next.js. CORS no autentica ni impide llamadas servidor a servidor.

Fuente de scopes, literal y secretos: [variables Coolify](https://coolify.io/docs/applications/configuration/environment-variables).

## 5. Railway y TLS: confirmar antes de migrar

Usar la URL externa que Railway publica para conexiones fuera de su red, no `*.railway.internal`. Si ya existe el acceso público TCP, reutilizarlo; este repositorio no cambia la BD ni su red.

El código permite `sslmode=require`, `verify-ca` o `verify-full`, los retira de la URL y mantiene `ssl.rejectUnauthorized=true`. Rechaza `sslmode=disable/no-verify` y parámetros SSL que puedan reemplazar las opciones verificadas. Eliminar `sslmode` de la URL manualmente no es necesario en esos tres modos admitidos.

Una imagen PostgreSQL «SSL enabled» **no demuestra** que su certificado sea confiable para el hostname público. Si hay CA privada/autofirmada, obtenerla desde una fuente administrativa confiable y configurar CA inline/mount. La CA y el nombre/SAN del certificado deben corresponder al endpoint. Si falla confianza o hostname, **no** usar `rejectUnauthorized=false` ni `NODE_TLS_REJECT_UNAUTHORIZED=0`; resolver la configuración con quien administra Railway. Esta compatibilidad no puede verificarse sin acceso autorizado al endpoint.

Procedimiento SQL/SSH para extraer la CA desde Railway autenticado, configuración de Coolify sin errores de Key y diagnóstico **sin conexión** de la imagen compilada: [corrección TLS en DEPLOYMENT.md](../DEPLOYMENT.md#corrección-postgresql-tls--2026-12-29). El comando `node /app/ops/db-config-check.cjs` permite comparar la huella de la CA cargada con Railway antes de intentar el preflight. Let's Encrypt del dominio HTTPS no sustituye la CA PostgreSQL.

Confirmar también que la base está dedicada a Medusa y que un backup/restauración están disponibles antes de aplicar esquema sobre producción existente. No inferir que Railway está vacío. Fuente: [PostgreSQL Railway](https://docs.railway.com/databases/postgresql).

## 6. Volumen de imágenes para la demo

En la aplicación nueva, **Persistent Storage → Add → Volume Mount**:

- Nombre nuevo/exclusivo, p. ej. `medusa-garpe-static`.
- **Destination Path: `/app/apps/backend/static`**.
- No montar `/app`, `/app/apps/backend` ni `public/admin`: ocultarían la aplicación compilada.
- Usuario del contenedor: `node`, UID/GID 1000. Verificar permiso de escritura en el volumen nuevo; corregir solo ese volumen si hiciera falta, no otros recursos del VPS.

El provider local oficial usa `APP_PUBLIC_URL/static` para imágenes. Solo archivos públicos de catálogo en la demo; no documentos privados. GCS no está implementado aún y no se añade en este cambio. Volumen persistente no equivale a backup. [Almacenamiento Coolify](https://coolify.io/docs/applications/configuration/persistent-storage).

## 7. Healthcheck y primer despliegue en mantenimiento

En **Healthcheck**, habilitar **Check type = CMD**:

| Campo | Valor |
| --- | --- |
| Command | `node /app/ops/healthcheck.cjs` |
| Interval | `30s` |
| Timeout | `5s` |
| Start period | `120s` |
| Retries | `5` |

Alternativamente, desactivar el healthcheck del dashboard y usar el `HEALTHCHECK` ya incluido en el Dockerfile, con los mismos valores. No configurar ambos esperando que se sumen: el dashboard reemplaza el de la imagen. El probe usa Node, no requiere curl/wget. [Health checks Coolify](https://coolify.io/docs/applications/configuration/health-checks).

Con `APP_MAINTENANCE_MODE=true`, seleccionar **Deploy**. Se construye la imagen en Contabo y arranca un servidor mínimo de mantenimiento. **No conecta a PostgreSQL/Redis ni migra**. `/maintenance/ready` responde 200 para el probe operacional; **`/health` y `/app` responden 503**, porque Medusa aún no está activo. Que el contenedor de mantenimiento esté healthy no significa API lista.

Abrir **Terminal** de esa aplicación nueva. Sin autorización de conexión/migración, detenerse aquí y conservar el modo mantenimiento.

## 8. Preflight autorizado, backup y migración manual

Las siguientes operaciones se ejecutan **solo por el operador después de recibir autorización** para el destino concreto. No se han ejecutado durante esta tarea.

Primero, confirmar host/base desde Railway y probar conectividad de forma explícita:

```sh
node /app/ops/runtime.cjs preflight --approve --expect-host HOST_PUBLICO_RAILWAY --expect-database NOMBRE_BASE_MEDUSA
```

Esta acción verifica conexión PostgreSQL con TLS/certificado, consulta únicamente la sesión propia en `pg_stat_ssl`, ejecuta Redis PING y cierra clientes. No migra, no modifica tablas y no imprime URL/password. Si falla, revisar red/credenciales/CA antes de continuar. Campos en mayúsculas son marcadores que debes sustituir.

Antes de migrar: backup verificado de la base correcta, referencia/fecha registrada, esquema actual revisado y sin otra instancia de Medusa atendiendo operaciones sobre ese esquema. Si ya hay una aplicación usando esa BD, coordinar una ventana; este procedimiento no la detiene ni modifica servicios existentes.

Después de autorización explícita para migraciones, ejecutar **una sola vez** en Terminal:

```sh
node /app/ops/runtime.cjs migrate --approve --expect-host HOST_PUBLICO_RAILWAY --expect-database NOMBRE_BASE_MEDUSA --backup-ref REFERENCIA_BACKUP_VERIFICADO
```

El wrapper comprueba aprobación, coincidencia exacta host/base, referencia de backup y obtiene un advisory lock PostgreSQL antes de invocar el **CLI oficial `medusa db:migrate`**. El CLI aplica migraciones y sincronización de links/scripts propios según la versión instalada. No usar `db:setup`, `db:reset`, seeds ni `db:sync-links` adicional a ciegas.

El lock serializa solo quienes usan este wrapper; no impide que otra persona ejecute el CLI directamente. `--backup-ref` registra una afirmación del operador: el script no crea ni verifica remotamente ese backup. La pérdida de conexión del lock termina el subproceso y exige revisar el estado antes de reintentar. Registrar commit, referencia de backup, destino, hora y exit code; **no salir de mantenimiento si la migración falla**.

No configurar migraciones automáticas en ENTRYPOINT, build ni pre/post deployment. Coolify puede omitir pre-deployment en el primer despliegue y lo ejecuta sobre el contenedor previo; post-deployment no determina el éxito del despliegue. Por eso este procedimiento usa el artefacto nuevo, manualmente. [Semántica oficial](https://coolify.io/docs/applications/builds/dockerfile).

## 9. Administrador y activación

Después de migraciones exitosas, crear invitación oficial con la misma confirmación de destino:

```sh
node /app/ops/runtime.cjs invite --approve --expect-host HOST_PUBLICO_RAILWAY --expect-database NOMBRE_BASE_MEDUSA --email TU_CORREO_ADMIN
```

La CLI imprime un token de invitación: tratarlo como credencial privada temporal. En Coolify cambiar **`APP_MAINTENANCE_MODE=false`**, guardar y **Redeploy** sobre el mismo commit. Mantener `NODE_ENV=production`, `APP_DEMO_MODE=true`, `MEDUSA_WORKER_MODE=shared` y Admin habilitado.

Abrir `https://commerce.articulosreligiososgarpe.com/app/invite?token=TOKEN_PRIVADO` y completar el registro. El acceso normal es `https://commerce.articulosreligiososgarpe.com/app`. No escribir la contraseña en argumentos del CLI ni compartir el token por chat.

## 10. Comprobación final y errores

Desde Windows, sin Docker:

```powershell
curl.exe -i https://commerce.articulosreligiososgarpe.com/health
curl.exe -I https://commerce.articulosreligiososgarpe.com/app
curl.exe -i https://commerce.articulosreligiososgarpe.com/admin/products
```

Esperado: `/health` 200 `OK`; `/app` sirve/redirige al Admin y permite login; `/admin/products` sin credenciales responde 401. Store API exige publishable key del canal. No se han sembrado región/PEN/productos ni configurado Mercado Pago: eso es otra fase, no falta de Admin.

`/health` es el endpoint nativo de Medusa y representa el proceso arrancado; no comprueba continuamente disponibilidad PostgreSQL/Redis. Completar login/lecturas autorizadas y observar workers/logs como comprobación funcional. Probar reinicio del recurso nuevo y persistencia del volumen/Redis antes de la demo, sin tocar otros servicios.

| Síntoma | Revisar |
| --- | --- |
| Build no encuentra paquetes | Base Directory raíz, lockfile y copia workspace; no seleccionar `apps/backend` como contexto |
| OOM al compilar | Memoria disponible para build en Contabo; no detener otros servicios para liberar RAM sin autorización |
| 503 y `MAINTENANCE` | Es normal en bootstrap; migrar con autorización y después desactivar mantenimiento |
| TLS `SELF_SIGNED` / `UNABLE_TO_VERIFY` / `ALTNAME` | CA y SAN del certificado Railway; no desactivar verificación |
| Redis `ENOTFOUND` / timeout | Misma destination/network, URL interna y servicio nuevo healthy |
| Redis `NOAUTH` | Credenciales y configuración `requirepass` de ese recurso |
| CORS/login falla | Orígenes HTTPS exactos, `AUTH_CORS`/`ADMIN_CORS`, secretos iguales entre reinicios y HTTPS del dominio |
| Imágenes apuntan localhost o fallan | `APP_PUBLIC_URL` y volumen `static` escribible por UID 1000 |
| No available server / 404 del proxy | Contenedor/healthcheck healthy, puerto interno 9000 y domain routing correcto |

## 11. Alcance posterior a la demo

Contabo ejecuta Medusa continuamente; `shared` reúne API/subscribers/jobs, sin escala a cero. Redis persistente y workflows oficiales ofrecen soporte durable, pero siguen siendo obligatorias pruebas de reintentos, duplicados, interrupción y reconciliación. Un VPS/Redis único no es alta disponibilidad. Antes de cobros reales, resolver hallazgos npm, probar backups/restore y considerar separación server/worker.

Next.js, FastAPI, backoffice Rust y MCP permanecen en Cloud Run. El navegador Next.js usa Store API/publishable key; integraciones de servidor usan Admin API autenticada. No se despliega frontend adicional ni se cambia su infraestructura desde este trabajo.
