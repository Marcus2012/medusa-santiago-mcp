# Contratos API

Estado: Medusa 2.25.6 instalado y especificaciones oficiales fijadas el 2026-12-28. Ninguna API ha sido desplegada ni probada contra un servidor en ejecución. Tres pruebas HTTP iniciales están escritas, pendientes de PostgreSQL/Redis locales.

Destino vigente 2026-12-29: `https://commerce.articulosreligiososgarpe.com` en Coolify/Contabo, Admin `/app`, API `/store` y `/admin`, puerto interno 9000. Las pruebas HTTP reales quedan pendientes de despliegue autorizado; no se requiere crear datos locales. `/health` es liveness nativa, no prueba continua de BD/Redis. En bootstrap de mantenimiento responde 503 hasta iniciar Medusa.

## Contratos oficiales

Next.js consume [Store API](https://docs.medusajs.com/api/store), prefijo `/store`, con `x-publishable-api-key` del canal. Las operaciones de cliente autenticado añaden la autenticación oficial. El middleware FastAPI consume [Admin API](https://docs.medusajs.com/api/admin), prefijo `/admin`, exclusivamente desde servidor.

Admin admite JWT bearer, sesión y secret API token según la documentación oficial; para FastAPI se propone token secreto con el esquema documentado de Admin API, guardado en Secret Manager y rotado. No confundir una secret key con una publishable key ni reutilizar `x-medusa-access-token` de v1. Confirmar permisos efectivos de Community antes de afirmar granularidad por token.

No se define un contrato sustituto del checkout. La especificación OpenAPI y los tipos oficiales son la fuente exacta de rutas, campos, estados y errores. Se descargaron las especificaciones oficiales Store/Admin, ambas con `info.version=2.25.6`, a [contracts/medusa-v2.25.6](contracts/medusa-v2.25.6/README.md). El manifest registra origen, fecha y SHA-256. Store contiene 69 paths y Admin 293. Esto fija el contrato documental; su conformidad con respuestas reales sigue pendiente de pruebas HTTP.

Rutas verificadas en el snapshot Store 2.25.6:

| Método | Ruta | Operación |
| --- | --- | --- |
| GET | `/store/products` | Listado de catálogo |
| POST | `/store/carts` | Crear carrito; request definido por `StoreCreateCart` y extensiones oficiales |
| GET / POST | `/store/carts/{id}` | Consultar/actualizar carrito |
| POST | `/store/payment-collections` | Crear colección de pago |
| POST | `/store/payment-collections/{id}/payment-sessions` | Crear sesiones del provider configurado |
| POST | `/store/carts/{id}/complete` | Completar carrito; interpretar la respuesta oficial y errores de negocio |

Consultar campos, seguridad y respuestas en YAML; no asumir que un 200 de completar representa siempre el mismo resultado comercial. Los IDs/provider deben existir en el entorno y no están configurados todavía.

## Operaciones a cubrir

| Consumidor | Área | Contrato esperado |
| --- | --- | --- |
| Next.js | Catálogo | Productos/variantes publicados, categorías, colecciones, paginación y precios contextualizados por región/canal |
| Next.js | Carrito | Crear/consultar/modificar cantidades, direcciones, promociones y envío; totales y disponibilidad desde Medusa |
| Next.js | Pago/checkout | Colección/sesión de pago, interacción del provider y completar carrito; manejar estados pendientes y errores comerciales |
| Next.js | Cliente | Autenticación oficial, perfil y pedidos propios con pruebas de aislamiento |
| FastAPI | Administración | Productos, precios, inventario, pedidos y sus operaciones oficiales autorizadas; auditoría por llamada |
| Admin oficial | Operación humana | UI y autenticación oficiales, sin credenciales compartidas con el storefront |

La enumeración no declara endpoints nuevos. En fase 1 se concretarán ejemplos request/response y códigos por operación desde OpenAPI, con fixtures sanitizados. El primer contrato ejecutable deberá incluir listado de productos, creación/modificación de carrito, pago/completar, lectura de pedido y modificación autorizada de inventario.

## Semántica de datos y errores

- Usar IDs opacos de Medusa; no inferir IDs de productos a partir del slug ni exponer identificadores administrativos como permisos.
- Moneda de negocio PEN; respetar representación oficial `pen` cuando corresponda. Conversión de importes y decimales se verificará con un caso S/ 19,90 de extremo a extremo; no multiplicar por 100 heredando v1 ni convertir dos veces en el provider.
- Región/canal y precio se resuelven en servidor. Nunca aceptar del navegador el total final, estado pagado o stock disponible como autoridad.
- Paginación y filtros según OpenAPI, con límites para FastAPI y storefront. Preservar envolturas/errores oficiales en lugar de inventar un esquema global.
- Ante timeout de una mutación, consultar estado antes de repetir. No asumir soporte universal de `Idempotency-Key` en endpoints core.
- No cachear carritos, perfiles, pagos ni pedidos en caché pública. Invalidar catálogo solo después de cambios confirmados.

## Contratos propios futuros, no implementados

No se reserva aquí una URL de webhook Mercado Pago: la ruta y provider ID se decidirán al implementar el Payment Provider y verificar el mecanismo de webhooks de la release. No crear un controlador paralelo que escriba estados de pago directamente.

Para webhooks comerciales hacia FastAPI se propone un sobre **propio**, versión 1: `event_id`, `event_type`, `schema_version`, `occurred_at` UTC, `aggregate_id`, `correlation_id` y `data` mínima. Los nombres son diseño del proyecto, no campos garantizados de los eventos de Medusa. Una tabla de mapeo desde eventos oficiales se aprobará por integración.

Política propuesta: entrega al menos una vez; unicidad del consumidor por `event_id`; firma de cuerpo y timestamp con secreto por destino; tolerancia temporal y rechazo de replay. ACK 2xx solo después de aceptación durable. Reintentos exponenciales con jitter, máximo inicial de 8 intentos y registro terminal fallido. Timeout inicial 10 s. Valores a validar bajo fallos; no son defaults Medusa.

El orden de llegada no determina el estado final. Consumidores consultan Medusa cuando falte contexto o el estado sea incierto. Persistir eventos fallidos, ofrecer reejecución auditada y reconciliar por cursor durable; no mantener un buffer en memoria como única garantía.

## Webhooks de pago

Seguir [webhooks Mercado Pago Perú](https://www.mercadopago.com.pe/developers/es/docs/your-integrations/notifications/webhooks): validar la firma con los campos y normalización exigidos para el producto elegido. No asumir que firmar únicamente el JSON reproduce su protocolo. Separar pruebas/producción, cotejar cuenta, referencia, moneda, importe y estado consultando el recurso autenticado antes de efectos comerciales. Idempotencia de creación de pagos y de recepción son controles separados.

## Versionado y pruebas

Contratos propios versionados; cambios incompatibles requieren nueva versión y ventana de transición. En core, cualquier upgrade dispara diff de especificaciones y pruebas. FastAPI puede utilizar un cliente generado cuando se seleccione herramienta compatible; todavía no existe tal dependencia.

Casos obligatorios: 401/403 sin autorización, acceso cruzado a clientes, canal incorrecto, cantidades inválidas, stock agotado, pago pendiente/rechazado, repetición de completar carrito, límites/paginación, webhook inválido/repetido y timeouts. Afirmar códigos exactos solo después de verificarlos contra la release fijada.
