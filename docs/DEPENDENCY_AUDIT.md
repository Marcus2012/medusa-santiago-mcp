# Auditoría de dependencias — 2026-12-28

Fuente ejecutada: `npm audit --json` sobre el lockfile instalado. Resultado: **6 hallazgos: 5 moderados, 1 alto, 0 críticos**. Esto no significa seis vulnerabilidades independientes: npm también cuenta paquetes que heredan un hallazgo transitivo.

| Paquete | Severidad reportada | Observación |
| --- | --- | --- |
| `tar` 7.5.24 | Alta | Dependencia transitiva de `@medusajs/bundler` → `@vercel/nft` → `@mapbox/node-pre-gyp`; auditoría indica correcciones en rama 8 para varios avisos |
| `ajv` transitivo de Rushstack | Moderada | ReDoS con opción `$data`; el AJV directo del proyecto no es esa copia vulnerable |
| `semver` transitivo de Rushstack | Moderada | ReDoS en análisis de rangos |
| `@rushstack/node-core-library`, `@rushstack/terminal`, `@rushstack/ts-command-line` | Moderada | Propagan los hallazgos anteriores |

Avisos de referencia: [AJV](https://github.com/advisories/GHSA-2g4f-4pwh-qvx6), [semver](https://github.com/advisories/GHSA-rfgr-cjwv-66j6), [tar: límites de recursos](https://github.com/advisories/GHSA-7c32-79xj-j3jp). El detalle completo permanece en `.cache/audit-final.json` local; no contiene secretos, pero no sustituye repetir la consulta al actualizar dependencias.

Se ejecutó `npm audit fix --dry-run` y posteriormente `npm audit fix --ignore-scripts`, sin `--force`. La auditoría siguió reportando seis hallazgos. No se parchearon paquetes ni forzaron majors incompatibles; un mensaje «fix available» no se trató como evidencia de que el árbol quedara corregido.

También se corrigieron inconsistencias heredadas del starter, contrastando manifests instalados: `@medusajs/ui` alineado a 4.3.13, peer `posthog-node` 5.57.0 instalado y `ajv-formats` 2.1.1 como herramienta raíz para el peer de resolvers. Instalar el peer PostHog no configura un provider ni activa la integración. La telemetría de herramientas está desactivada en los wrappers.

Antes de producción: volver a auditar, evaluar release upstream con dependencias corregidas o actualización compatible de sus consumidores, revisar exposición real y repetir build/pruebas. Los hallazgos abiertos impiden considerar lista la entrega productiva. No usar `npm audit fix --force` de forma automática.
