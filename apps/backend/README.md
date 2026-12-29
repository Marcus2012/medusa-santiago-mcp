# Backend Medusa Santiago Commerce

Medusa v2.25.6 Community y TypeScript. Ejecutar comandos desde la raíz mediante los wrappers del proyecto; mantienen caches y temporales dentro del workspace.

Consultar la [guía de arranque](../../README.md), [arquitectura](../../ARCHITECTURE.md), [contratos](../../API_CONTRACTS.md) y [validación](../../VALIDATION.md).

`.env` y `.env.test` son locales e ignorados. `local:init` los crea sin imprimir secretos. No sustituirlos por la conexión Railway productiva: el usuario prohibió migraciones allí.

Destino vigente: Contabo/Coolify, API/Admin en `https://commerce.articulosreligiososgarpe.com`, puerto interno 9000. Redis nuevo en Coolify; PostgreSQL Railway con TLS y migraciones remotas sujetas a autorización. No requiere Docker/BD local. Consultar la [guía Coolify](../../docs/COOLIFY_RUNBOOK.md).

No hay seeds europeos automáticos ni catálogo Garpe. Perú/PEN corresponde a fase 2. El modo shared se permite en la demo con `APP_DEMO_MODE=true`; no cambia el núcleo de Medusa.
