# Auditoría del proyecto existente — 2026-12-29

Destino autorizado: demo del miércoles 2026-12-30 en Contabo/Coolify. Se reutilizó la aplicación instalada; no se reinstaló Medusa ni se instalaron dependencias nuevas, Docker o PostgreSQL local. No se accedió a Contabo/Railway ni se ejecutaron migraciones.

| Área inspeccionada | Hallazgo inicial | Adaptación |
| --- | --- | --- |
| Raíz / `apps` | Workspace npm con único backend `@dtc/backend`; no Next.js/FastAPI/Rust/MCP locales | Se conserva. Los consumidores externos seguirán en Cloud Run |
| Versión | Manifest, lockfile y `node_modules/@medusajs/medusa/package.json`: **2.25.6**; framework/CLI alineados | Se conserva; TypeScript 6.0.3, host Node 24.16.0, imagen Node 24.24.0 |
| `package.json` | Scripts orientados al host Windows/desarrollo; lockfile npm único | Se añaden `build:production`, `test:deployment`, `verify:release`; sin cambiar dependencias |
| `compose.yaml` | PostgreSQL/Redis locales y mounts del host | Conservado como histórico; no se usa ni ejecuta en Coolify |
| `infra` | Solo `Dockerfile.dev`; **no había Dockerfile de producción** | Dockerfile raíz multistage, runtime no privilegiado y operaciones controladas |
| Configuración | `shared` rechazado en producción; cinco URL Redis obligatorias | Excepción demo explícita; `REDIS_URL` común con overrides opcionales |
| PostgreSQL | TLS verificado y pools, pero rechazo total de query SSL Railway | Normalización segura de `sslmode`; CA inline o archivo, nunca verificación desactivada |
| Redis | Solo TLS en producción, incompatible con Redis interno habitual de Coolify | TCP sin TLS permitido solo con demo explícita, password y host privado; red privada necesaria |
| Admin | Dashboard oficial compilado, sin frontend extra | Se mantiene `/app`, API en `0.0.0.0:9000`, backend del Admin relativo al mismo origen |
| Extensiones existentes | Middleware con `routes: []`, i18n Admin vacío e instrumentación comentada; módulos/jobs/subscribers/workflows propios solo contienen README | Sin lógica comercial oculta, seeds ni overrides de autenticación core; se conservan |
| Pruebas/CI | 18 unitarias iniciales y tres pruebas HTTP sin ejecutar; no había `.github/workflows` | 31 unitarias de entorno + 11 de operaciones; checks manuales sin introducir dependencias ni pipeline cloud |
| Assets | File provider por defecto genera URLs localhost y usa disco efímero | Provider local oficial con URL pública correcta y volumen `static` dedicado para demo |
| Health | Medusa instalado ya registra GET `/health` → 200 `OK` al arrancar | Se reutiliza. Probe Node sin curl; no reemplaza el endpoint core |
| Migraciones | Wrapper Windows solo permitía destinos locales | Se conserva su protección. Runtime remoto separado con aprobación, destino exacto, backup y advisory lock |
| Primer despliegue | App sin esquema no puede arrancar normalmente para abrir Terminal | Mantenimiento explícito: sin SQL, `/health` 503; probe separado `/maintenance/ready` para operar |
| Git | Repositorio local inicializado, sin commits ni remote al inspeccionar | No se publicó nada. Scanner revisa candidatos Git, `.env` reales, llaves y secretos locales conocidos |
| Documentación | `DEPLOYMENT.md` priorizaba Docker local y Cloud Run para Medusa | Guía actualizada a Coolify; esquema anterior queda como antecedente en registros de validación |

## Qué se conserva

Backend y Admin oficiales, todos los módulos de comercio, workflows/providers Redis oficiales, seeds ausentes, contrato API 2.25.6 y lockfile. `medusa.js` continúa vacío y no es el entrypoint. No se habilitan pagos reales, GCS ni módulos Enterprise.

## Límites no comprobados

No hay acceso al servidor ni Docker local. No se verificaron imagen Linux ejecutándose, versión de Coolify instalada, arquitectura/capacidad del VPS, DNS/certificado HTTPS, rutas de red, CA/SAN Railway, esquema existente ni salud de Redis remoto. Los campos de Coolify están contrastados con la documentación oficial actual; algunas versiones anteriores distribuyen estos campos en pestañas diferentes.

El build y las pruebas sin Docker no prueban migraciones ni flujos transaccionales. La auditoría npm conserva hallazgos pendientes; consultar [DEPENDENCY_AUDIT.md](DEPENDENCY_AUDIT.md) y [VALIDATION.md](../VALIDATION.md). La demo no equivale a una certificación para cobros/productividad comercial.

## Archivos de esta adaptación

Nuevos: `Dockerfile`, `.env.coolify.example`, `scripts/build-production.cjs`, `scripts/verify-release.cjs`, `infra/docker/runtime.cjs`, `infra/docker/runtime-options.cjs`, `infra/docker/migrate.cjs`, `infra/docker/preflight.cjs`, `infra/docker/healthcheck.cjs`, `tests/deployment/runtime.test.cjs`, `docs/COOLIFY_AUDIT.md`, `docs/COOLIFY_RUNBOOK.md`.

Actualizados: `apps/backend/medusa-config.ts`, `apps/backend/src/lib/environment.ts`, `apps/backend/src/lib/__tests__/environment.unit.spec.ts`, `package.json`, `.gitignore`, `.dockerignore`, `.env.example`, `compose.yaml` (solo comentario de ámbito), `AGENTS.md`, `README.md`, `apps/backend/README.md`, `DEPLOYMENT.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `SECURITY.md`, `API_CONTRACTS.md`, `VALIDATION.md`, `docs/IMAGE_VERSIONS.md`.

`package-lock.json`, dependencias/versiones Medusa, Dockerfile de desarrollo, snapshots oficiales de contratos y `medusa.js` no se cambiaron. El modo de construcción de producción conserva el workspace npm y sus paquetes anidados: no se fabrica un lockfile distinto para el artefacto `.medusa/server`.
