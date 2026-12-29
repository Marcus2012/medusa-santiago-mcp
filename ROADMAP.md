# Roadmap por fases

Fecha vigente: 2026-12-29. Base existente instalada; prioridad actual: API/Admin en **Contabo/Coolify** para demo del 2026-12-30, sin Docker/BD locales. Preparación de artefactos autorizada; migraciones Railway y operación remota no ejecutadas ni autorizadas aún. Fases de catálogo/pagos/integraciones siguen pendientes.

| Fase | Entregable | Pruebas y criterio de salida |
| --- | --- | --- |
| 0 — documentación | Inspección, arquitectura, contratos, seguridad, despliegue, entorno de ejemplo | Coherencia, enlaces locales, ausencia de secretos y estado real en `VALIDATION.md`; presentar plan |
| 1 — base existente y demo Coolify | Reutilizar Medusa 2.25.6, Dockerfile runtime, Railway TLS, Redis Coolify y shared demo | Build/tipos/unitarias/operación estática sin Docker; luego preflight, migración autorizada, Admin/login/health en Contabo |
| 2 — comercio Garpe | Seed idempotente: Perú/PEN, canal, región, stock location, 200 productos/variantes, envíos y precios | Pedidos sandbox/manual de prueba, stock/reservas, promociones, impuestos y cancelación; seed repetido no duplica |
| 3 — archivos GCS | Provider File sobre interfaz oficial | Unitarias de mapeo/errores; integración de subir/leer/borrar; persistencia tras reinicio y permisos privados. Prueba real GCS requiere aprobación cloud |
| 4 — Mercado Pago Perú | Elegir Checkout Pro/API según flujo comercial y construir Payment Provider; no ambos inicialmente | Sandbox: aprobado, pendiente, rechazado, cancelado, devolución, duplicados, desorden y timeout con resultado incierto; conciliar importes/PEN con pedido |
| 5 — integración FastAPI | Contratos fijados, módulo inbox/outbox, webhooks firmados | Autorización, idempotencia, reintentos, caída de receptor y recuperación; no escritura directa a tablas |
| 6 — operación productiva | Workers, Redis durable, CI/CD, backups y observabilidad de Medusa en Contabo; consumidores Cloud Run | Reinicios, memoria, carga, TLS, restore y coste medido; eliminar excepciones demo antes de cobros reales |
| 7 — extensiones posteriores | Cloudflare, notificaciones y ERP de una en una | Contratos/reintentos por integración; sin bloquear confirmación comercial por efectos secundarios |

## Suite de aceptación propuesta

Estas pruebas están planificadas, no ejecutadas. Reutilizar herramientas del starter y framework de pruebas Medusa. Elegir herramienta de carga al llegar a esa fase, sin instalarla ahora.

| Nivel | Casos verificables |
| --- | --- |
| Unitarias | Conversión de importes, firmas de webhook, claves idempotentes, transiciones del provider y clasificación de errores |
| Integración | Módulos con PostgreSQL/Redis reales aislados; migración, seed, rollback/compensación y persistencia tras reinicio |
| Contratos API | Validar requests/responses contra OpenAPI fijado; auth, paginación, moneda y errores; detectar cambios incompatibles |
| Pedidos | Carrito → dirección/envío → pago → completar; un único pedido ante reintento; totales calculados por servidor |
| Inventario | Dos checkouts por última unidad: no sobreventa con backorder deshabilitado; reservas y liberación tras cancelación/fallo |
| Pagos | Webhook válido/inválido, repetido/tardío; pago sin pedido y pedido pendiente; devolución parcial/total y conciliación |
| Recuperación | Matar worker con tarea activa, desconectar Redis/BD, reiniciar; no perder efectos ni repetir cobros; agotar reintentos y alertar |
| Restauración | `pg_dump` → `pg_restore` en BD vacía aislada; verificar entidades, relaciones, totales y capacidad de arranque |
| Carga | Primero 200 productos/5 pedidos diarios simulados; después 25.000 clientes y 50.000 pedidos sintéticos con relaciones válidas |

Para carga: calentamiento 5 minutos, escalones de concurrencia 1/5/10/20 durante 10 minutos cada uno y observación de 30 minutos. Medir catálogo, carrito y checkout por separado. Usar provider simulado para carga; sandbox de pagos solo a sus límites permitidos.

Umbrales iniciales propuestos: cero pedidos/cobros duplicados, cero sobreventa, <1 % de fallos inesperados, p95 caliente catálogo <1 s y checkout sin latencia de proveedor <3 s. Medir cold start por separado sin ocultarlo en promedios. Ajustar SLO con evidencia antes de producción.

## Puertas de lanzamiento

- Worker con ejecución garantizada y tareas recuperables; prueba de periodos sin tráfico.
- TLS, secretos, permisos, contratos de auth y webhook verificados.
- Backup recuperado con éxito; RPO/RTO medidos y aceptados.
- Memoria/pools medidos con margen operativo; ningún OOM en prueba sostenida.
- Coste conjunto del stack estimado por región, créditos y consumo real. USD 5 es objetivo, no compromiso.
- Producto de Mercado Pago, reglas fiscales y logística peruana definidos con el negocio; no inferirlos por moneda/país.
- Aprobación explícita para provisionar y después promover el entorno validado a producción.
