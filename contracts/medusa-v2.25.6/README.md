# Snapshot oficial Medusa 2.25.6

Especificaciones Store/Admin descargadas de los enlaces de la documentación oficial el 2026-12-28. Ambas declaran OpenAPI 3.0.0 e `info.version=2.25.6`, coincidente con los paquetes instalados. No se editaron los YAML. La licencia MIT figura en su sección `info.license`.

- [Store OpenAPI](store.openapi.yaml): 69 paths.
- [Admin OpenAPI](admin.openapi.yaml): 293 paths.
- [Manifest de origen y hashes](manifest.json).

Este snapshot sirve para revisar contratos y detectar diferencias al actualizar Medusa. Todavía no se han capturado respuestas HTTP de una app con PostgreSQL/Redis. Verificar un checksum/versionado no es una prueba de conformidad en ejecución.

Para actualizar: descargar desde las URL del manifest, contrastar `info.version` con la versión instalada, revisar diff de métodos/campos/seguridad, registrar nuevos hashes/fecha y ejecutar suites de contratos/checkout. No reemplazar silenciosamente por la documentación latest.
