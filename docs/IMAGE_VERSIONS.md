# Imágenes locales fijadas

Verificadas el 2026-12-28 mediante el índice oficial `docker-library/official-images` y petición HEAD autenticada de lectura al registry Docker Hub. No se descargaron capas ni se ejecutaron contenedores. Los digests corresponden al índice multiarquitectura.

| Imagen | Digest SHA-256 |
| --- | --- |
| `node:24.24.0-bookworm-slim` | `57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202` |
| `postgres:16.16-bookworm` | `13549a9e842d6c688c77087e518976f54fa998fb961eeb642e9f86ff0af27caa` |
| `redis:7.2.17-bookworm` | `6a8e28edea75d4d5e9c98447447cc6c69f5ddb451f79177b10d76e877a6bdee5` |

Fuentes: [Node](https://github.com/docker-library/official-images/blob/master/library/node), [PostgreSQL](https://github.com/docker-library/official-images/blob/master/library/postgres), [Redis](https://github.com/docker-library/official-images/blob/master/library/redis).

El host usa Node 24.16.0 y el contenedor propuesto 24.24.0, ambos dentro de la rama 24. La compilación fue ejecutada en el host; no valida la imagen Linux. Revisar parches/digests y repetir pruebas al actualizar.

Actualización 2026-12-29: el `Dockerfile` raíz para Coolify usa el digest Node anterior. `infra/docker/Dockerfile.dev` y el Compose local se conservan como históricos y no se usan en el despliegue. Redis 7.2.17 se propone para un recurso nuevo Coolify; PostgreSQL es Railway externo, no la imagen local de esta tabla. La imagen final todavía no se ha construido/ejecutado en Docker.
