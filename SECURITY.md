# Seguridad

Estado: preparación de demo Coolify, 2026-12-29. Validación de secretos/CORS/TLS/pools, shared explícito de demo, bloqueo de operaciones sin aprobación y scanner de candidatos Git. La conectividad, migraciones, auditoría comercial y pruebas HTTP reales siguen pendientes. No se han usado credenciales remotas.

## Fronteras de confianza

El navegador es no confiable. Medusa calcula precios, descuentos, impuestos, stock y transiciones. FastAPI se autentica ante Admin API y no recibe acceso directo de escritura a PostgreSQL. CORS controla navegadores; no reemplaza autenticación, autorización ni protección frente a clientes HTTP externos.

Autenticación mediante mecanismos oficiales de Medusa. Revisar permisos reales de Community por operación; no asumir RBAC Enterprise disponible. Utilizar identidades humanas individuales, acceso mínimo para middleware y rotación/revocación verificable. [Admin API y autenticación](https://docs.medusajs.com/api/admin).

## API y panel administrativo

- `STORE_CORS`, `ADMIN_CORS` y `AUTH_CORS` con orígenes exactos. Producción debe rechazar comodines, localhost y dominios inesperados. Confirmar hostname admin antes de habilitarlo.
- Store API pública con publishable key por canal. Nunca enviar JWT de administrador, secret API token o credenciales de Mercado Pago al frontend.
- Toda ruta propia requiere validación de entrada, límites de cuerpo/paginación, autenticación y autorización. Validar propiedad de recursos por cliente y evitar asignación masiva.
- Proteger Admin UI y API; ocultar `/app` no protege `/admin`. Evaluar restricción por proxy/identidad sin bloquear Store API ni webhooks públicos; probar bypass de origen antes de afirmar protección de Cloudflare.
- Rate limiting para autenticación, checkout y webhooks con estado compartido si se necesita; seleccionar solución al implementar, no inventar paquete oficial.
- HTTPS exterior, cookies seguras/HttpOnly/SameSite apropiado y configuración de proxy revisada. Probar CSRF si se usan sesiones y evitar registrar tokens en URLs.

## Secretos y conexiones

- Medusa/Coolify: secretos en variables Runtime, Buildtime desactivado, literal/bloqueado y logs redactados. Consumidores Cloud Run: Secret Manager e identidades de mínimo privilegio. No trasladar secretos de runtime al build.
- Secretos JWT/cookie diferentes y aleatorios, con entropía suficiente; rotación coordinada porque puede invalidar sesiones. Sin valores de fallback en producción.
- `.env` reales ignorados en Git y contexto Docker. Solo `.env.example` y `.env.coolify.example` permitidos como plantillas, con secretos vacíos. `npm run verify:release` comprueba también staged/tracked, llaves y secretos locales conocidos; no certifica historia/remote GitHub.
- No incorporar secretos de ejecución a argumentos de build, capas Docker ni variables públicas compiladas en Admin/Next.js.
- PostgreSQL con TLS, validación del certificado/host y CA confiable. Railway ofrece una [imagen PostgreSQL con SSL](https://docs.railway.com/databases/postgresql); eso no certifica automáticamente la confianza del endpoint elegido. No lanzar producción con verificación desactivada: obtener CA/configuración correcta o resolver la conectividad antes.
- Redis con TLS fuera de la excepción demo. `APP_DEMO_MODE=true` y `APP_REDIS_ALLOW_PRIVATE_PLAINTEXT=true` permiten TCP autenticado con host privado dentro de la red Coolify; nunca publicar su puerto. No confundir prefijos con aislamiento ni URL REST con protocolo Redis.
- El contenedor arranca sin migraciones automáticas. Operaciones remotas requieren `--approve` y host/base esperados; migración añade referencia de backup y lock. Mantenimiento no inicializa Medusa ni conecta BD; `/health` 503 evita anunciar la API como lista.
- Separar roles runtime/migración cuando la inicialización oficial lo permita; comprobar privilegios necesarios. Evitar que cuentas de aplicación sean superusuario.

## Pagos y webhooks

No almacenar PAN/CVV ni registrar payloads completos de tarjeta. Seleccionar el checkout de Mercado Pago que mantenga esos datos fuera del backend propio siempre que sea posible.

Validar firma, timestamp/replay y autenticidad conforme al producto oficial. Guardar identificador recibido de forma durable y deduplicar antes de efectos. Consultar al proveedor para contrastar importe, PEN, referencia y cuenta. Nunca marcar pagado por un redirect del navegador. [Documentación oficial de webhooks](https://www.mercadopago.com.pe/developers/es/docs/your-integrations/notifications/webhooks).

Persistir idempotencia de operaciones externas y resultados inciertos. Tras timeout, reconciliar antes de repetir cobro/captura/devolución. Duplicados y reordenamiento forman parte del funcionamiento normal de las integraciones.

## Assets y datos personales

Demo: provider local oficial con volumen exclusivo `static` y URL HTTPS del dominio; únicamente imágenes públicas. GCS futuro con ADC/permisos por bucket; no implementado aquí. Validar tipo real, MIME, extensión, tamaño y nombre de objetos. No permitir ejecución ni rutas proporcionadas por usuario. Documentos privados requieren provider adecuado. [Autenticación GCS](https://cloud.google.com/storage/docs/authentication).

Minimizar PII y retención; ocultar tokens, correos/direcciones completos y contenido de pagos en logs. Definir con el negocio conservación, acceso, exportación y supresión, respetando obligaciones contables aplicables antes de borrar pedidos. Ningún dato real de clientes en pruebas ni CI.

## Auditoría y respuesta

Diseñar auditoría durable de actor, operación, entidad, resultado, UTC y correlation ID. No afirmar que el logging estándar cubra toda la auditoría comercial; implementar faltantes en extensiones. Restringir acceso y modificación del registro y definir retención.

Alertar por intentos de acceso, pagos desalineados, fallos terminales de trabajos, backlog antiguo, OOM, conexiones agotadas y backups fallidos. Runbook: contener acceso, revocar/rotar secreto afectado, conservar evidencia sanitizada, conciliar operaciones y recuperar desde copia probada cuando corresponda.

Controles de salida: secretos ausentes de repositorio/imagen/logs, TLS verificado, pruebas negativas de auth y webhook, restauración probada y revisión de vulnerabilidades del lockfile/imagen. Registrar excepciones concretas y responsable; no habilitar cobros reales con fallos críticos abiertos.
