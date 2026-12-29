# Medusa Santiago Commerce

**Destino vigente, 2026-12-29: Contabo + Coolify, sin Docker local.** Seguir [DEPLOYMENT.md](DEPLOYMENT.md) y la [guía Coolify con campos, variables y pasos](docs/COOLIFY_RUNBOOK.md).

API/Admin: **https://commerce.articulosreligiososgarpe.com**, puerto interno **9000**, Admin **`/app`**. Medusa existente **2.25.6**; imagen de runtime desde `Dockerfile` raíz, Redis nuevo en Coolify y Railway por TLS. Migraciones remotas solo mediante autorización y procedimiento controlado; ninguna ejecutada desde este workspace.

Comprobaciones sin Docker ni BD local:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:unit
npm.cmd run test:deployment
npm.cmd run build:production
npm.cmd run verify:release
```

Configurar [.env.coolify.example](.env.coolify.example) **en Coolify**, sin credenciales de build. Primer despliegue en mantenimiento para preparar la BD tras autorización. No ejecutar los comandos locales históricos de abajo para esta entrega. Auditoría y limitaciones en [COOLIFY_AUDIT.md](docs/COOLIFY_AUDIT.md).

## Antecedentes locales (sustituidos por Coolify)

Motor transaccional de Cognitive Commerce / Cognitive Core, basado en Medusa v2 Community. Primer comercio previsto: articulosreligiososgarpe.com, Perú, PEN.

Fase 1: dependencias instaladas y compilación verificada. **El backend todavía no está en ejecución**: faltan PostgreSQL/Redis de desarrollo. Railway contiene una base productiva que el usuario excluyó expresamente de migraciones y pruebas. No se ha conectado a esa base ni creado infraestructura cloud.

## Entorno

- Node 24 LTS (`>=24.16.0 <25`); host verificado: 24.16.0.
- npm 11.13.0; único lockfile: `package-lock.json`.
- Medusa/framework/CLI: 2.25.6; TypeScript: 6.0.3.
- Docker con Compose y contenedores Linux para PostgreSQL 16.16 y Redis 7.2.17. Docker no está disponible en el entorno actual.
- Imagen Node propuesta para Docker: 24.24.0; digests en [IMAGE_VERSIONS.md](docs/IMAGE_VERSIONS.md).

En PowerShell usar `npm.cmd` en lugar de `npm.ps1`; no cambiar la política de ejecución del sistema. La caché npm se dirige al proyecto. Los wrappers de Medusa/Jest mantienen temporales y configuración de telemetría en `.cache` y desactivan telemetría.

## Arranque local cuando Docker esté disponible

Los siguientes comandos se ejecutan desde la raíz. No sustituyen `DATABASE_URL` por la de Railway.

```powershell
# En una copia nueva del proyecto:
npm.cmd ci
npm.cmd run local:init

# En este workspace local:init ya se ejecutó; no repetir ni borrar sus archivos.
npm.cmd run local:up
npm.cmd run db:migrate
npm.cmd run dev
```

`local:init` genera secretos aleatorios en `apps/backend/.env`, `apps/backend/.env.test` y `.local/`. No los imprime ni sobrescribe configuraciones existentes. Los valores de `.env.example` vacíos son intencionales. Windows no aplica los modos POSIX como Linux: conservar las ACL privadas del workspace.

La API local utiliza puerto 9000 y el Admin oficial `/app`. Crear usuario de desarrollo con el CLI oficial una vez migrada la BD; la creación todavía está pendiente. No compartir contraseña por chat ni introducirla en argumentos persistidos en historial: preparar un script seguro de bootstrap al disponer del entorno aislado.

Para desarrollar la app dentro de Docker:

```powershell
docker compose --env-file .local/compose.env --profile app build backend
docker compose --env-file .local/compose.env --profile app run --rm backend node scripts/medusa.cjs db:migrate
docker compose --env-file .local/compose.env --profile app up backend
```

Compose conserva PostgreSQL/Redis en volúmenes nombrados. Los puertos de datos y app se publican solo en loopback. El perfil `app` separa dependencias Linux de las del host mediante volúmenes; no borrar volúmenes de datos para actualizar dependencias. Después de un cambio de lockfile, reconstruir/sincronizar los volúmenes de dependencias de la app con el lockfile sin tocar PostgreSQL/Redis.

Para detener los servicios sin borrar datos:

```powershell
npm.cmd run local:down
```

## Verificación

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:unit
npm.cmd run build

# Requiere PostgreSQL/Redis locales: crea/restaura/elimina SOLO bases de test.
npm.cmd run test:integration:http
```

La suite HTTP verifica salud y requisitos de autenticación de Admin/Store. Aún no se ha ejecutado. El wrapper restringe los tests a PostgreSQL local con nombre de pruebas fijo y Redis local DB 1. No usar datos reales. Los tests unitarios no cargan `.env` de desarrollo.

La compilación actual incluye backend y Admin; `build` no migra ni arranca la BD. Para Windows restringido se usa TypeScript en ts-node/Jest porque SWC nativo requiere un caché con ACL no disponible aquí; no se modificó código de paquetes instalados. La compilación en Linux/Docker está pendiente.

## Estructura y próximos pasos

`apps/backend` contiene Medusa; `scripts` los comandos locales; `infra/docker/Dockerfile.dev` y `compose.yaml` el entorno de desarrollo. No hay storefront Next.js ni middleware FastAPI instalados. Los demos europeos, rutas de muestra e índice opcional de búsqueda del starter no se activaron. La referencia original del starter está en `docs/STARTER_REFERENCE.md` y describe sus convenciones originales, no todos los comandos de este proyecto.

Consultar [AGENTS.md](AGENTS.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), [API_CONTRACTS.md](API_CONTRACTS.md), [SECURITY.md](SECURITY.md), [DEPLOYMENT.md](DEPLOYMENT.md) y [VALIDATION.md](VALIDATION.md).

La fase local sigue pendiente de migraciones, usuario, arranque HTTP y recuperación con PostgreSQL/Redis aislados. El catálogo Garpe/PEN se implementará en fase 2. El Dockerfile es de desarrollo; despliegue productivo, GCS, Mercado Pago, topología de worker y presupuesto requieren las fases siguientes. La auditoría de dependencias tiene hallazgos abiertos en [DEPENDENCY_AUDIT.md](docs/DEPENDENCY_AUDIT.md).
