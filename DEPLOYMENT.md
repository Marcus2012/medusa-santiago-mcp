# Despliegue Contabo/Coolify — Medusa Santiago Commerce

## Plan vigente — 2026-12-29

Medusa Community **2.25.6**, ya instalado, se desplegará en **Contabo mediante Coolify**, proyecto **GARPE-Ecommerce**. API/Admin compartirán `https://commerce.articulosreligiososgarpe.com`, puerto interno **9000**, modo **shared** autorizado explícitamente para demo. PostgreSQL permanece en Railway con TLS verificado; Redis será un recurso nuevo de Coolify con volumen/AOF, en la misma red privada.

**Guía operativa completa, campos y variables exactos: [COOLIFY_RUNBOOK.md](docs/COOLIFY_RUNBOOK.md).** Plantilla: [.env.coolify.example](.env.coolify.example). Auditoría: [COOLIFY_AUDIT.md](docs/COOLIFY_AUDIT.md). Resultados: [VALIDATION.md](VALIDATION.md).

No se necesita Docker local ni PostgreSQL local. `compose.yaml` y `Dockerfile.dev` se conservan como antecedentes y no se usan para este despliegue. No se reinstala Medusa ni se añade frontend; Next.js/FastAPI/Rust/MCP permanecen en Cloud Run.

| Configuración principal | Valor |
| --- | --- |
| Build strategy | Dockerfile desde GitHub |
| Contexto / Base Directory | Raíz `/` |
| Dockerfile | `Dockerfile` de la raíz |
| Build stage | `runtime` |
| Puerto interno / Ports Exposes | `9000`, sin mapear puerto fijo del host |
| Dominio | `https://commerce.articulosreligiososgarpe.com`, puerto destino 9000 |
| Comando de inicio | ENTRYPOINT de la imagen, sin overrides |
| Pre/post deployment | Vacíos: ninguna migración automática |
| Variables | Solo runtime, buildtime desactivado; secretos literales/bloqueados |
| Healthcheck CMD | `node /app/ops/healthcheck.cjs` |
| Volumen de imágenes demo | `/app/apps/backend/static`, exclusivo del nuevo recurso |

Primer despliegue con `APP_MAINTENANCE_MODE=true`: contenedor operativo para Terminal, sin inicializar Medusa ni conectar bases. `/health` responde 503 deliberadamente y el probe usa `/maintenance/ready`. Tras autorización para destino/backup, ejecutar preflight/migración con el wrapper documentado. Solo después poner mantenimiento en `false` y redeploy. El Medusa activo utiliza su `/health` oficial y Admin `/app`.

Migraciones **no ejecutadas** ni autorizadas por este cambio. La preparación local no toca servidores/BD, no publica GitHub y no modifica servicios existentes. La comprobación TLS/CA/SAN Railway, construcción/arranque de la imagen Linux y pruebas remotas siguen pendientes del operador autorizado. `shared` y Redis TCP privado están limitados a `APP_DEMO_MODE=true`; no se debilita TLS PostgreSQL.

## Historial del plan local/Cloud Run — 2026-12-28 (sustituido)

El texto siguiente conserva decisiones previas para trazabilidad. No es el procedimiento vigente ni requiere instalar Docker Desktop. Para desplegar, seguir la guía Coolify enlazada arriba.

Estado: instalación local aprobada el 2026-12-28. Dependencias instaladas y backend/Admin compilados. Docker no está disponible; no se ejecutaron contenedores ni migraciones. Railway es producción y el usuario prohibió migraciones allí. No se crearon recursos cloud.

## Avance después de la aprobación

- Starter oficial 2.25.6 generado con `--skip-db --no-browser --use-npm`, sin storefront, e integrado en `apps/backend`. Se excluyeron demos, seeds europeos automáticos y búsqueda de muestra.
- Node host 24.16.0, npm 11.13.0, TypeScript 6.0.3; paquetes core Medusa 2.25.6 y lockfile único. Ver [README.md](README.md) para comandos vigentes.
- Configuración de secretos/CORS/TLS/pools/modos y módulos Redis escrita. Secretos de desarrollo generados solo para recursos locales, ignorados por Git y no impresos.
- `typecheck`, lint, 18 unitarias y build backend/Admin pasaron; detalle y limitaciones en [VALIDATION.md](VALIDATION.md).
- Compose y Dockerfile multistage de desarrollo creados. PostgreSQL 16.16, Redis 7.2.17 y Node 24.24.0 fijados por digest verificado en registry; no se descargaron capas ni se construyeron imágenes.
- Pendientes: Docker disponible, servicios locales, migraciones, usuario de desarrollo, arranque, pruebas HTTP y recuperación. No usar Railway como sustituto del entorno aislado.
- Auditoría npm con seis hallazgos abiertos, uno alto; ver [DEPENDENCY_AUDIT.md](docs/DEPENDENCY_AUDIT.md). La entrega no está habilitada para producción.

## Inventario inicial

La carpeta contenía únicamente `medusa.js` (0 bytes), sin `package.json`, lockfile, configuración Medusa ni tests. `git status` indica que no es repositorio Git. No se encontraron `AGENTS.md` en la carpeta ni en los directorios Cognitive Commerce/Cognitive Core consultados.

Herramientas detectadas: Node.js 24.16.0, npm 11.13.0 mediante `npm.cmd`, Git 2.54.0.windows.1. `npm.ps1` está bloqueado por la política de PowerShell; utilizar `npm.cmd`/`npx.cmd` sin cambiar la política del sistema. Docker, `psql`, `pg_dump` y `pg_restore` no se encontraron en PATH; eso no prueba su ausencia fuera de PATH.

## Plan de instalación local aprobado (registro de alcance)

1. Confirmar Docker Desktop/Engine con Compose y contenedores Linux. Si requiere instalar software del sistema, presentar ese paso separado: la aprobación del proyecto no autoriza modificar rutas externas.
2. Revalidar release Medusa candidata v2.25.6, versión publicada del CLI, notas de cambios y parche Node 24 LTS. Fijar versiones exactas, sin usar `latest` en builds reproducibles. TypeScript y herramientas de tests se toman del starter compatible. [Generador oficial](https://docs.medusajs.com/resources/create-medusa-app).
3. Preparar `.gitignore`/`.dockerignore` para `.env*` excepto ejemplos, `.cache`, `.scaffold`, dependencias, `.medusa`, backups, logs, llaves y credenciales. Inicializar Git local si se aprueba como parte de esta fase; no crear remoto ni publicar.
4. Ejecutar el generador oficial con `--skip-db` y `--no-browser` en un subdirectorio de preparación dentro de este workspace. Verificar opciones del CLI fijado antes de ejecutarlo. No incluir storefront. Dirigir caches y temporales de herramientas al workspace para respetar el límite de escritura; no cambiar configuración global.
5. Revisar el árbol generado e integrar su workspace y `apps/backend` en la raíz actual conservando estos documentos y `medusa.js`. Mantener un solo lockfile y gestor. No copiar secretos ni sobrescribir archivos existentes a ciegas.
6. Crear Compose y Dockerfile de desarrollo conforme a la estrategia inferior. Crear secretos locales y `apps/backend/.env` a partir de `.env.example`, con permisos apropiados. Comprobar todas las variables propias contra `medusa-config.ts`; rechazar valores obligatorios vacíos.
7. Levantar solo PostgreSQL/Redis locales aislados. Instalar dependencias del proyecto aprobado, con versiones fijadas; no conectar a producción. Conectar explícitamente sesiones y módulos oficiales Redis, no asumir que `REDIS_URL` los configura todos.
8. Ejecutar migraciones con el CLI instalado (`medusa db:migrate`, confirmar con ayuda de la release) y comandos de links/bootstrap que requiera el starter. Crear administrador de desarrollo con credenciales generadas localmente; no pasarlas en argumentos/logs compartidos. [Configuración Medusa](https://docs.medusajs.com/learn/configurations/medusa-config).
9. Arrancar desarrollo en puerto 9000. Ejecutar build, verificación de tipos y pruebas del starter; probar auth, catálogo vacío y reinicio conservando datos. Registrar versiones y resultados reales en `VALIDATION.md`.
10. Entregar la base local y revisar fase 2. No activar simultáneamente GCS, Mercado Pago, ERP o Cloudflare. No aprovisionar cloud como consecuencia de esta aprobación local.

Los comandos finales del generador/gestor dependen del CLI verificado y se documentarán al instalar. No se ha creado un `package.json` ficticio ni scripts no respaldados por el starter. La disposición monorepo actual del generador será revisada antes de integrar archivos.

## Estrategia Docker local

Compose propuesto con servicios `postgres`, `redis` y perfil opcional `backend`. Alternativa inicial para depuración: Node en Windows y solo datos en Docker. En ese caso las URL usan `localhost`; dentro de Compose usan los nombres de servicio. El backend conserva puerto 9000.

| Servicio | Configuración de desarrollo propuesta |
| --- | --- |
| PostgreSQL | Imagen oficial major 16 con parche/digest fijados; volumen nombrado para datos; base/usuario/password definidos localmente; bind `127.0.0.1:5432`; healthcheck `pg_isready` |
| Redis | Imagen oficial candidata 7.2 con parche/digest fijados; AOF habilitado, volumen nombrado, política `noeviction`; bind `127.0.0.1:6379`; healthcheck `redis-cli ping`; credencial local por archivo ignorado |
| Backend | Imagen Node 24 Debian slim fijada; target `development`, código montado, volumen Linux para dependencias; dependencias sanas antes de arrancar; `MEDUSA_WORKER_MODE=shared` solo local |

No montar `node_modules` de Windows dentro del contenedor Linux. No exponer bases a la red local. Volúmenes de desarrollo ofrecen persistencia entre reinicios, no son backups. Nunca ejecutar `docker compose down -v` como rutina: borra datos. No descargar ni construir estas imágenes hasta aprobar la instalación.

Los tests de integración usarán recursos separados de desarrollo. Migraciones como tarea explícita tras healthchecks, con fallo visible; no asumir que `depends_on` por sí solo garantiza disponibilidad ni correr migraciones concurrentes en cada proceso.

## Imagen de producción multistage propuesta

1. `dependencies`: instalar desde el lockfile con modo reproducible del gestor elegido.
2. `build`: compilar backend y Admin con el comando real del starter, sin credenciales de producción.
3. `runtime-dependencies`: resolver las dependencias del artefacto de producción según su manifest y lockfile; comprobar si el workspace necesita tratamiento especial.
4. `runtime`: usuario sin privilegios, solo artefactos/dependencias necesarias, certificados CA y manejo de señales. Sin código de pruebas, `.env`, dumps ni herramientas de build.

Medusa produce el backend en `.medusa/server`; validar resolución de paquetes de workspace y dependencias del artefacto antes de decidir un simple `COPY`. El proceso final debe ejecutar desde su directorio correcto. La [guía de despliegue Medusa](https://docs.medusajs.com/learn/deployment/general) cubre los pasos de build/runtime.

Usar Linux `amd64` para Cloud Run. Configurar escucha en `0.0.0.0` y `PORT` inyectado; 9000 es el valor local. Probar arranque con `PORT=8080` y `PORT=9000`. No asumir que `EXPOSE 9000` configura el puerto del proceso. [Contrato de Cloud Run](https://cloud.google.com/run/docs/container-contract).

Probar SIGTERM, cierre de pools y trabajo interrumpido. El sistema de archivos es efímero: uploads productivos van a GCS. No almacenar ahí colas, auditoría, archivos permanentes ni secretos escritos por el build. Confirmar que el startup probe tolera el cold start medido.

## Configuración Cloud Run a validar

| Parámetro | Propuesta inicial | Validación/decisión |
| --- | --- | --- |
| CPU | 1 vCPU API | Medir CPU/event-loop bajo carga |
| RAM | 1 GiB API | Experimental: la recomendación Medusa es al menos 2 GB; comenzar referencia en 2 GiB y comparar 1 GiB antes de elegir |
| Mínimo API | 0 | Solo si el worker independiente garantiza progreso de tareas |
| Máximo API | 1 | Límite inicial de coste/capacidad; despliegues y condiciones de escalado pueden solapar instancias, no garantiza singleton |
| Concurrencia | 20 | Comparar 1/5/10/20 con RSS, errores y pool |
| Puerto | `PORT` | Prueba local de puerto alternativo y bind |
| Secretos | Secret Manager | Versiones de secretos y permisos por servicio |
| Imágenes | Artifact Registry | Digest inmutable, retención y escaneo de vulnerabilidades |

La recomendación de RAM y separación servidor/worker procede de la [guía self-host de Medusa](https://docs.medusajs.com/learn/deployment/general). Los parámetros propuestos todavía no son una configuración desplegada.

Medir memoria residente/RSS del contenedor, heap Node, picos al arrancar, importación de 200 productos, lecturas y checkout concurrente, y consumo del worker por separado. Como criterio propuesto, picos <80 % del límite y ninguna tendencia ascendente/OOM durante carga sostenida. Limitar heap no limita toda la memoria de Node. Si falla 1 GiB, subir memoria o reducir carga y recalcular costes, sin declarar el objetivo cumplido.

## Riesgos de escala a cero y Redis

| Riesgo | Consecuencia | Mitigación exigida antes de producción |
| --- | --- | --- |
| API/worker `shared` a cero | No hay consumidores ni scheduler activo | Separar API y worker con ejecución garantizada |
| CPU de servicio solo durante requests | Subscriber se suspende después de responder | CPU disponible al worker y prueba de ausencia prolongada de requests |
| Redis durable sin worker | Tareas almacenadas pero sin progreso | Monitor de antigüedad/backlog y worker continuo; Redis no genera requests de activación |
| Reinicio/OOM/SIGTERM | Operaciones interrumpidas y tareas redeliveradas | Estado durable, idempotencia, reintentos explícitos y reconciliación |
| Cron omitido | Pagos/pedidos sin conciliar a tiempo | Cursor durable y recuperación de ventanas perdidas |
| Upstash REST usado con módulos TCP | Incompatibilidad de cliente | Endpoint Redis TCP TLS; no sustituirlo por SDK REST |
| Sondeo BullMQ | Comandos facturados aunque haya 0 pedidos | Medir comandos en reposo y carga, incluir workers y conexiones extra en presupuesto |
| Evicción/cuota/indisponibilidad Redis | Pérdida de trabajo, sesiones o bloqueo del checkout | Sin evicción para colas; límites, persistencia y plan de recuperación verificados; caché aislada si procede |
| Pools y regiones distintos | Saturación, latencia y egress | Presupuesto global de conexiones y medición de RTT entre Cloud Run, Railway y Redis |

Upstash documenta [compatibilidad BullMQ y coste de sondeo](https://upstash.com/docs/redis/integrations/bullmq). Esto no acredita automáticamente la combinación de todos los módulos Medusa. Ensayo obligatorio: sesiones, eventos con subscriber fallido, workflow asíncrono recuperado, lock concurrente, jobs atrasados, desconexión/reconexión, límites y al menos 24 horas de comandos en reposo. Si falla, evaluar Redis persistente con protocolo compatible y actualizar el coste; no introducir fallback a memoria en producción.

La [política de autoscaling Cloud Run](https://cloud.google.com/run/docs/about-instance-autoscaling) exige considerar actividad fuera de requests. Para worker evaluar un host continuo o un worker pool con facturación y disponibilidad verificadas. CPU permanente y mínimo 1 tienen coste. Un servicio HTTP «keep alive» periódico no constituye garantía durable de ejecución.

## PostgreSQL, backups y restauración

Railway en producción mediante `DATABASE_URL`; desde Cloud Run se necesitará conectividad externa/TCP adecuada, no un hostname privado de Railway inalcanzable. Revisar CA/hostname y egress; no pasar automáticamente de «SSL habilitado» a «TLS verificado». [PostgreSQL Railway](https://docs.railway.com/databases/postgresql).

Configurar pool limitado mediante opciones soportadas de Medusa, comprobar número real de conexiones y reservar capacidad para despliegue/migraciones/soporte. Roles y migraciones versionados, sin extensiones propietarias necesarias. Optimizar a partir de medición; autovacuum, estadísticas y margen de disco forman parte de la operación.

Política propuesta: dump diario, 7 copias diarias y 4 semanales cifradas fuera del volumen de la BD; retención/coste por aprobar. RPO objetivo 24 h y RTO objetivo 4 h, pendientes de ensayo. Copia previa a migraciones sensibles. Las imágenes GCS y el estado durable Redis requieren protección/reconciliación separadas: `pg_dump` no los incluye.

Ejemplo de procedimiento futuro, **no ejecutado**. Directorios/roles/base vacía deben prepararse dentro del alcance aprobado. Inyectar conexión vía variables `PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE` y archivo de credenciales seguro, con `PGSSLMODE=verify-full`/CA en producción. No poner password/URL secreta en argumentos ni imprimir entorno.

```powershell
# Con cliente major 16 y conexión segura ya configurada:
pg_dump --format=custom --no-owner --no-acl --file=backups/medusa-YYYYMMDD.dump
pg_restore --list backups/medusa-YYYYMMDD.dump

# En un entorno aislado y con PGHOST apuntando al servidor de restauración:
# medusa_restore_validation debe existir y estar vacía; nunca usar la BD productiva.
pg_restore --dbname=medusa_restore_validation --no-owner --no-acl --exit-on-error backups/medusa-YYYYMMDD.dump
```

Implementar un guard obligatorio de host/base destino y manifiesto/checksum antes de automatizar restore. No usar `--clean` en el procedimiento inicial. Validar roles/permisos porque se omiten propietario/ACL; `pg_dump` de una BD tampoco incluye roles globales. Después: verificar conteos, relaciones, totales y arranque Medusa, sin enviar emails ni cobros externos. Cronometrar y registrar RPO/RTO reales. [pg_dump 16](https://www.postgresql.org/docs/16/app-pgdump.html) y [pg_restore 16](https://www.postgresql.org/docs/16/app-pgrestore.html).

## Presupuesto: objetivo sin validar

La [tarifa Railway consultada](https://docs.railway.com/pricing) indica Hobby USD 5/mes con crédito de consumo, no PostgreSQL ilimitado. Como ejemplo hipotético, 0,3 GB RAM a USD 10/GB-mes y 5 GB de volumen a USD 0,15/GB-mes suman USD 3,75 antes de CPU/egress; bajo Hobby seguirían aplicando USD 5 como mínimo. No es una medición de esta base ni una recomendación de memoria para PostgreSQL.

| Partida | Qué medir/cotizar |
| --- | --- |
| Railway | RAM/CPU real, volumen, margen WAL y tráfico externo |
| API Cloud Run | CPU/RAM-segundos, solicitudes y cold starts |
| Worker | Ejecución continua, CPU/memoria y reinicios |
| Upstash/Redis | Plan, comandos en reposo/trabajo, almacenamiento, conexiones y transferencia |
| GCS/backups | Tamaño, operaciones, retención y salida de red |
| Operación GCP | Artifact Registry, Secret Manager, logs, build y tareas programadas si se añaden |
| Otros servicios de plataforma | Next.js/FastAPI, notificaciones, dominio/CDN y pagos según su ámbito de facturación |

Total = Railway + API + worker + Redis + almacenamiento/backups + operación + demás componentes dentro del presupuesto global. No duplicar la suscripción Railway y su crédito como dos costes independientes. Los free tiers dependen de región, cuenta y uso; no garantizan coste cero. [Precios Cloud Run](https://cloud.google.com/run/pricing).

Con Hobby consumiendo ya USD 5, no hay margen garantizado para el resto. La combinación de worker continuo, recuperación y servicios externos no está acreditada dentro de USD 5 globales. Si el límite es rígido, aprobar primero laboratorio local y después comparar cambios de topología/servicios con cifras; no reducir garantías de pedidos para declarar cumplimiento.

## CI/CD y publicación futura

GitHub Actions: instalación reproducible, tipos/build, unitarias, integración con PostgreSQL/Redis aislados, contratos y escaneo de secretos/imagen. Construir una imagen por commit y publicar por digest en Artifact Registry con OIDC. Promover el mismo artefacto de staging a producción tras checks y aprobación del entorno.

Migraciones como ejecución única finita antes de promover tráfico; registrar resultado, no repetirlas en cada cold start. Confirmar comando de migración y sincronización de links con la release. Usar cambios compatibles hacia adelante; rollback de imagen no revierte esquema ni efectos de pago. Tener backup probado y estrategia de corrección hacia adelante.

El despliegue cloud requiere aprobación explícita posterior con región, topología de worker, coste, secretos y controles validados. Ninguno está autorizado por este documento.
