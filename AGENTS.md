# Medusa Santiago Commerce — instrucciones de trabajo

## Alcance y autorización

- Trabajar exclusivamente dentro de `Medusa_Santiago_Commerce`.
- Fase actual: preparación de despliegue Contabo/Coolify autorizada el 2026-12-29. Reutilizar Medusa instalado, preparar Dockerfile y verificar sin Docker local. No instalar Docker Desktop, crear PostgreSQL local, acceder/modificar servicios Contabo ni ejecutar migraciones Railway sin autorización adicional explícita.
- Una aprobación posterior autoriza su alcance explícito; no solicitarla de nuevo para los pasos ya autorizados. La aprobación de instalación local no autoriza despliegues ni gastos cloud.
- Conservar archivos existentes. `medusa.js` estaba vacío al inspeccionar; no es el punto de entrada de una aplicación Medusa instalada.
- No modificar el núcleo, parchear `node_modules` ni mantener un fork de Medusa. Extender mediante módulos, providers, subscribers y workflows oficiales.

## Reglas de implementación

- Medusa v2 Community y TypeScript; comprobar versiones en fuentes oficiales antes de instalar. Versiones candidatas en `ARCHITECTURE.md`; registrar versiones exactas y lockfile tras aprobación.
- Medusa es la única fuente de verdad transaccional. Next.js consume Store API; FastAPI consume Admin API desde el servidor. Ninguno escribe directamente en tablas de Medusa.
- Mantener el núcleo reutilizable y la configuración de Garpe separada en seeds/configuración. No asumir que un canal de ventas ofrece aislamiento entre comercios.
- PEN, país `pe`; probar importes, redondeos, impuestos y stock. No copiar convenciones monetarias de Medusa v1.
- No inventar paquetes, métodos, rutas ni variables nativas. Toda variable propia debe identificarse como tal y conectarse explícitamente en configuración.
- Implementar una integración por fase según `ROADMAP.md`.
- No usar memoria o disco efímero como único soporte de trabajo crítico. Configurar recuperación e idempotencia y probarlas antes de producción.
- Mantener migraciones propias versionadas dentro de su módulo. No modificar migraciones oficiales. Evitar SQL acoplado a Railway.

## Seguridad y operación

- Seguir `SECURITY.md`; secretos fuera del repositorio y de imágenes, logs y frontend. `.env.example` contiene valores vacíos para secretos.
- Prohibir CORS comodín en producción. Autenticación oficial y autorización por operación; una publishable key no autentica administradores.
- PostgreSQL remoto siempre con TLS verificado. Redis con TLS salvo excepción explícita de demo para conexión autenticada dentro de la red privada Coolify. No normalizar `rejectUnauthorized: false`.
- No afirmar entrega exactamente una vez. Manejar duplicados, desorden y fallos entre PostgreSQL, Redis y servicios externos.
- No habilitar checkout productivo con workers sin ejecución garantizada. Resolver primero escala a cero y límites de recursos/coste.

## Verificación y documentación

- Comandos desde la raíz: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run test:unit`, `npm.cmd run build`. Usar los wrappers de `scripts/` para mantener caches/temporales en el workspace y telemetría desactivada.
- Railway contiene producción: preparar procedimiento controlado, sin ejecutar migraciones ni usarlo en pruebas. No depender de Docker/BD locales para esta entrega.
- El starter ya está integrado en `apps/backend`, con Medusa 2.25.6, npm 11.13.0 y un solo lockfile. No reinstalar el generador ni restaurar sus demos europeos.
- Cada fase registra comandos, entorno, resultado y limitaciones en `VALIDATION.md`. Nunca presentar pruebas planificadas como ejecutadas.
- Tras instalar: compilar y verificar tipos; ejecutar pruebas relevantes unitarias, integración y contratos con recursos aislados. Los scripts reales se toman del proyecto generado.
- Para stock/pagos, probar concurrencia, reintentos, interrupciones, recuperación y reconciliación; utilizar datos sintéticos y sandbox.
- Actualizar contratos y arquitectura cuando cambie una decisión. Conservar fuentes oficiales y fecha de consulta.
- Resumir resultados en español, indicando bloqueos y aprobación pendiente. No desplegar con pruebas críticas pendientes.
