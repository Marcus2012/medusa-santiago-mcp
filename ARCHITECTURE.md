# Arquitectura — Medusa Santiago Commerce

Estado vigente 2026-12-29: Medusa Community 2.25.6 existente preparado para **Contabo/Coolify**, demo del 30 de diciembre. API/Admin en `https://commerce.articulosreligiososgarpe.com`, puerto 9000, modo `shared` con opt-in demo. Railway con TLS y Redis nuevo persistente en Coolify. No acceso ni migraciones remotas ejecutadas. No se requiere Docker/BD local.

## Objetivos y límites

Motor reutilizable de Cognitive Commerce, propiedad de Cognitive Core. Primer comercio: articulosreligiososgarpe.com. Dimensionamiento inicial: 200 productos, 5 pedidos/día, PEN y Perú. Referencia futura: 25.000 clientes y 50.000 pedidos acumulados; son objetivos por validar con carga sintética, no capacidad medida. Presupuesto global objetivo: USD 5/mes, sin viabilidad productiva demostrada.

Medusa gobierna productos, variantes, categorías, colecciones, precios, promociones, inventario, clientes, carritos, pedidos, pagos y envíos. Los estados de proveedores externos se concilian dentro de Medusa mediante sus extensiones; FastAPI no crea un segundo libro transaccional.

## Compatibilidad verificada y selección propuesta

| Componente | Evidencia oficial | Estado de la implementación |
| --- | --- | --- |
| Medusa | npm y CLI verificados; release oficial v2.25.6 | 2.25.6 instalado y alineado en paquetes del backend; no módulos Enterprise configurados |
| Node.js | Medusa requiere ≥22.22.0; el starter actual declara ≥22.23.4; Node 24 es LTS | Host 24.16.0; proyecto restringido a rama 24. Docker 24.24.0 fijado por digest, aún no ejecutado |
| PostgreSQL | PostgreSQL 16 soportado; major 15+ indicado por el starter | Se usa Railway externo; versión, CA y esquema no inspeccionados. El PostgreSQL del Compose histórico no se usa |
| TypeScript | Versión del starter oficial | 6.0.3 resuelto; typecheck y build pasaron. ts-node y Jest usan TypeScript para evitar bloqueo nativo SWC en este Windows |
| Redis | Módulos oficiales configurados para sesiones, eventos, workflows, locking y caché | 7.2.17 propuesto para recurso nuevo Coolify; todos heredan REDIS_URL si no hay override. Upstash no se usa para la demo |
| Gestor | npm 11.13.0 | Workspace npm y `package-lock.json` único; generador 2.25.6 ejecutado con `--use-npm` |

Fuentes: [release Medusa](https://github.com/medusajs/medusa/releases/tag/v2.25.6), [requisitos Medusa](https://docs.medusajs.com/cloud/projects/prerequisites), [ciclo Node](https://nodejs.org/en/about/previous-releases), [soporte PostgreSQL](https://www.postgresql.org/support/versioning/), [generador oficial](https://docs.medusajs.com/resources/create-medusa-app).

Las páginas de Medusa Cloud describen su alojamiento propio; aquí Medusa se aloja por cuenta propia en Contabo/Coolify. No aplicar automáticamente configuraciones administradas por Medusa Cloud.

## Componentes y flujos

```mermaid
flowchart LR
  N[Next.js / Cloud Run] -->|Store API| S[Medusa API y Admin / Coolify Contabo]
  A[Admin oficial] -->|Admin API y Auth| S
  F[FastAPI, Rust y MCP / Cloud Run] -->|Admin API autenticada| S
  S --> P[(PostgreSQL / Railway)]
  S --> R[(Redis persistente / Coolify)]
  S --- W[Worker shared / mismo proceso continuo]
  W --> R
  W --> P
  S --> L[Volumen static público / demo]
  S -. futuro .-> G[Google Cloud Storage]
  W -. futuro .-> I[Notificaciones / ERP / caché]
  M[Mercado Pago futuro] -. Webhook validado .-> S
  S -. futuro .-> M
```

Topología preparada, todavía no desplegada/verificada en servidor. API y worker comparten un proceso persistente para la demo. Los consumidores externos se mantienen en Cloud Run. Los componentes futuros del diagrama no se implementan en este cambio.

Next.js conoce URL pública y publishable key limitada al canal. FastAPI conserva credenciales de servidor y llama operaciones autorizadas de Admin API. Los cambios usan los flujos oficiales para reservas, pagos y pedidos. El checkout depende de región, moneda, canal, ubicación de stock, métodos de envío y provider de pago configurados, no solo de crear productos.

Reutilización inicial: código común y configuración por implementación. Si hay varios comerciantes, partir de despliegues y bases separados. El aislamiento multiempresa dentro de una misma instancia requerirá otro diseño y pruebas de autorización.

## Persistencia, workflows y recuperación

| Estado/trabajo | Soporte propuesto | Recuperación y condición de salida |
| --- | --- | --- |
| Datos comerciales | PostgreSQL, módulos oficiales | Migraciones, backups y prueba de restauración |
| Sesiones | Redis externo configurado expresamente | Reiniciar servidor no debe invalidar por pérdida local; probar expiración |
| Eventos/subscribers | Redis Event Module con reintentos explícitos | Worker activo, retención de fallos, alertas y reejecución controlada |
| Workflows asíncronos | Redis Workflow Engine oficial | Redis durable; probar continuidad por paso y compensaciones; no asumir persistencia de cualquier workflow por defecto |
| Exclusión mutua | Provider oficial de locking Redis | Probar TTL, renovación y concurrencia; no sustituye restricciones de negocio |
| Jobs programados | Scheduler de Medusa con worker activo | Registro durable de último éxito y reconciliación de ventanas omitidas |
| Efectos externos | Módulo propio de integración en PostgreSQL, futuro | Inbox/outbox, clave única, intentos y reconciliación; ningún ACK antes de persistir |

El [Redis Workflow Engine](https://docs.medusajs.com/resources/infrastructure-modules/workflow-engine/redis) registra ejecuciones en Redis. El [Redis Event Module](https://docs.medusajs.com/resources/infrastructure-modules/event/redis) requiere configurar intentos para reintentar subscribers fallidos. No asumir atomicidad entre un commit PostgreSQL y publicar en Redis. Para integraciones críticas, diseñar registros durables y reconciliación que cubran esa ventana; validar los límites de transacción de los módulos antes de llamar al mecanismo «outbox transaccional».

No prometer exactly-once. Una clave única por operación y consumidor evita repetir efectos, y una consulta al proveedor resuelve resultados inciertos. Reintentar un workflow no implica que sea seguro repetir un cobro.

Los [jobs cron pueden omitir ejecuciones](https://docs.medusajs.com/resources/troubleshooting/scheduled-job-not-running). El estado de negocio debe permitir detectar trabajo pendiente aunque el cron no se haya ejecutado. Reiniciar un worker tampoco reproduce necesariamente cada horario perdido.

## Decisión de demo: Contabo/Coolify continuo

`NODE_ENV=production` con `MEDUSA_WORKER_MODE=shared` se admite solo si `APP_DEMO_MODE=true`. El proceso continuo del VPS mantiene API, subscribers y scheduler; no se aplica escala a cero. Reinicios y fallos siguen requiriendo Redis persistente, idempotencia y pruebas de recuperación.

La demo permite Redis TCP autenticado exclusivamente en red privada con `APP_REDIS_ALLOW_PRIVATE_PLAINTEXT=true`; no permite URLs públicas sin TLS. PostgreSQL mantiene verificación de CA/hostname incluso en demo. Configurar un Redis nuevo sin alterar servicios existentes.

Primer despliegue en mantenimiento, sin tocar bases. Migraciones mediante CLI oficial en el artefacto compilado, con aprobación/backup/lock explícitos; nunca en arranque. [Runbook vigente](docs/COOLIFY_RUNBOOK.md).

Para producción comercial considerar servidor y worker separados y eliminar excepciones demo. La propuesta anterior de alojar Medusa en Cloud Run queda sustituida; sus riesgos de CPU/escala a cero no gobiernan esta API. Cloud Run queda para Next.js/FastAPI/Rust/MCP.

## Datos y rendimiento

- `DATABASE_URL` es el único contrato de ubicación de PostgreSQL. Ningún SDK Railway en el dominio.
- PostgreSQL contiene referencias y metadatos; no binarios. Imágenes públicas en volumen static durante demo, GCS futuro. No subir documentos privados al provider local.
- Objetivo de espacio inicial: 5 GB de datos/índices; reservar además margen operativo para WAL, temporales y migraciones. Un volumen de exactamente 5 GB no garantiza 5 GB útiles. Alertar al 70 % y actuar al 85 %.
- Pool inicial propuesto: min 0, max 5 por pool/proceso. Medir suma real de pools de módulos, servidor, worker, migración y revisiones solapadas; no interpretar max 5 como tope global. Ajustar al `max_connections` real y reservar conexiones administrativas.
- Consultas paginadas y selección de campos; observar lentas/N+1 y usar planes de ejecución antes de añadir índices versionados. No modificar tablas core para anticipar una escala todavía no medida.
- Redis de colas sin evicción de claves de trabajo; aislar caché descartable por instancia cuando sea necesario. Separar prefijos no aísla capacidad ni política de evicción.

## Extensiones graduales

| Integración | Punto de extensión | Alcance futuro |
| --- | --- | --- |
| GCS | File Module Provider propio sobre interfaz oficial | Subir, obtener/borrar, URLs públicas/firmadas; ADC; no asumir que un paquete GCS oficial existe |
| Mercado Pago Perú | Payment Module Provider propio | Sandbox, sesiones, autorización/captura según producto elegido, cancelación, devolución y webhooks |
| Webhooks comerciales/FastAPI | Módulo de integración, subscribers y workflows | Entrega durable, firma, idempotencia, reconciliación |
| Cloudflare | Subscriber e integración propia | Invalidar assets/catálogo tras commit, agrupar reintentos |
| Notificaciones | Notification Module y provider elegido después | Una notificación fallida no revierte un pedido válido |
| ERP | Adaptador sobre contratos versionados | Mapeos externos sin autoridad paralela de stock/pedidos |

El [File Module](https://docs.medusajs.com/resources/infrastructure-modules/file) es la extensión prevista para assets; GCS usará [Application Default Credentials](https://cloud.google.com/storage/docs/authentication). Verificar las interfaces de providers de la versión fijada al implementar. Ninguna de estas integraciones comerciales está implementada en fase 1; la configuración de módulos Redis sí está escrita, pendiente de prueba con recursos reales.

## Estructura propuesta

```text
Medusa_Santiago_Commerce/
  AGENTS.md, ARCHITECTURE.md, ROADMAP.md, API_CONTRACTS.md
  SECURITY.md, DEPLOYMENT.md, VALIDATION.md, .env.example
  package.json                 # workspace del starter oficial, tras aprobación
  <lockfile único>
  apps/
    backend/
      medusa-config.ts
      tsconfig.json
      package.json
      .env                     # local e ignorado
      src/
        api/                   # solo rutas propias necesarias
        modules/               # GCS, Mercado Pago, integración: por fases
        workflows/
        subscribers/
        jobs/
        links/
        scripts/               # seeds idempotentes Garpe y datos sintéticos
      integration-tests/       # ajustar al starter generado
  contracts/                   # OpenAPI oficial fijado y contratos propios futuros
  tests/contracts/
  tests/load/
  infra/docker/                # Dockerfile y Compose después de aprobar
  scripts/db/                  # backup/restore después de aprobar
  .github/workflows/           # CI y promoción controlada futuras
  medusa.js                    # archivo inicial vacío, conservar por ahora
```

Se adopta la disposición `apps/backend` del generador actual. El storefront Next.js y FastAPI no se instalan en esta fase. Las rutas de tests y scripts definitivas se ajustarán al starter real, sin crear un framework paralelo.
