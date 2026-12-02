# PLAN_EVA4.md — Instrucciones para el agente de IA

> Léelo completo antes de hacer nada. Trabaja **fase por fase**, en orden.
> Al terminar cada fase: actualiza `PROGRESS.md`, guarda evidencias en `evidence/` y detente a informar al usuario.

---

## 0. Contexto

El usuario es estudiante de Ingeniería en Ciberseguridad (Inacap, Temuco). Debe entregar la **Evaluación 4 de Programación Backend** (individual, 30% de la nota, 100 puntos: 80 práctica + 20 oral).

**Objetivo:** una aplicación real con Django REST Framework + frontend + PostgreSQL, desplegada en AWS con arquitectura separada, seguridad, análisis SAST/DAST, rate limit, monitoreo y respaldos. Todo con **evidencia verificable** (no basta con mostrar el nombre de un servicio).

### Arquitectura obligatoria

```
Usuario -> API Gateway (rate limit) -> EC2 backend (Django REST Framework, JWT)
                                          |-> RDS PostgreSQL (cifrada, solo accesible desde la EC2 backend)
                                          |-> S3 (archivos estáticos, cifrado, acceso controlado)
Usuario -> EC2 frontend (Node.js / React)  -> consume la API vía API Gateway
CloudWatch (métricas + alarma + SNS)   |  SonarQube (SAST) y OWASP ZAP (DAST) = herramientas externas
Opcional: EventBridge Scheduler + Lambda -> snapshot de RDS cada 7 horas
```

---

## 1. Reglas de trabajo (obligatorias)

1. **Pregunta antes de empezar** lo que está en la sección 2. No inventes datos.
2. **Nunca escribas secretos en el código ni los subas a Git.** Usa variables de entorno y `.env` (que debe estar en `.gitignore`). Incluye un `.env.example` sin valores reales.
3. **Pide confirmación al usuario antes de:** crear recursos AWS que cuesten dinero, borrar recursos o archivos, usar `sudo`, instalar paquetes del sistema, o ejecutar `git push`.
4. **Escaneos (SonarQube/ZAP) solo sobre el proyecto del propio usuario.** Nunca sobre sitios de terceros.
5. **Explica en lenguaje simple** lo que haces, porque el usuario debe poder defenderlo oralmente. Cada decisión técnica importante se anota en `docs/decisiones.md` con su justificación.
6. **Guarda la salida de los comandos como evidencia** (`evidence/NN-nombre/…txt`), mostrando la **configuración real** (por ejemplo `describe-*` de AWS CLI), no solo definiciones.
7. **Si algo falla por restricciones de AWS Academy**, no lo ignores: anótalo en `docs/restricciones.md` con el mensaje de error exacto y propón una alternativa equivalente para que el usuario la apruebe con el docente.
8. **Si no puedes hacer algo** (capturas de pantalla de la consola web, confirmar un correo, etc.), agrégalo a `HUMAN_TASKS.md` con instrucciones claras de qué debe hacer el usuario.
9. Código claro y comentado en español simple. El docente puede pedir modificar un CRUD en vivo, así que evita trucos difíciles de entender.

---

## 2. Información que debes pedir al usuario primero

- ¿Tiene un proyecto de la Evaluación 3 reutilizable? ¿En qué carpeta está? (si existe, **léelo y adáptalo**; si no, créalo desde cero).
- ¿Cuál es el tema del proyecto? (si es desde cero, propón 3 ideas con 4 entidades relacionadas y deja que elija; ejemplo: Categoría → Producto → Pedido → ItemPedido).
- ¿Frontend con React (Vite) u otra opción? (por defecto: React + Tailwind).
- ¿Tiene AWS CLI instalado y las credenciales de AWS Academy (Learner Lab) configuradas? (`aws sts get-caller-identity` debe funcionar). Recuérdale que **las credenciales de Academy son temporales** (incluyen `aws_session_token`) y expiran cuando termina la sesión del laboratorio.
- ¿Región a usar? (en Academy normalmente `us-east-1`).
- ¿Tiene Docker instalado? (se usará para SonarQube y ZAP).
- ¿Fecha de entrega? Con eso ajusta prioridades (ver sección 12).
- ¿Quién tiene el rol/permiso de IAM en Academy? (normalmente se usa `LabRole` / `LabInstanceProfile`; no se pueden crear roles nuevos).

Crea al inicio estos archivos en la raíz del proyecto:

```
proyecto-eva4/
├── backend/            # Django REST Framework
├── frontend/           # React
├── docs/               # informes y decisiones
├── evidence/           # evidencias numeradas
├── scripts/            # scripts de pruebas y despliegue
├── PROGRESS.md         # estado de cada fase (hecho / pendiente / bloqueado)
├── HUMAN_TASKS.md      # tareas que solo puede hacer el usuario
├── README.md
└── .gitignore
```

---

## FASE 1 — Backend Django REST Framework + PostgreSQL local (rúbrica P1, P4)

**Tareas**

1. Entorno virtual y dependencias: `django`, `djangorestframework`, `djangorestframework-simplejwt`, `psycopg2-binary`, `django-cors-headers`, `django-environ` (o `python-decouple`), `drf-spectacular`, `argon2-cffi`, `boto3`, `django-storages`, `gunicorn`. Genera `requirements.txt`.
2. Configuración por variables de entorno: `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, datos de BD, CORS.
3. PostgreSQL local para desarrollo (Docker o servicio local). `DATABASES` apuntando a PostgreSQL.
4. **Mínimo 4 modelos relacionados** (ForeignKey y/o ManyToMany) + migraciones.
5. Serializers con **validaciones** (campos obligatorios, rangos, unicidad, validaciones personalizadas).
6. ViewSets/endpoints **CRUD completos**: GET (lista y detalle), POST, PUT/PATCH, DELETE, con códigos HTTP correctos (200, 201, 204, 400, 401, 403, 404).
7. **JWT:** endpoints `/api/token/` y `/api/token/refresh/`, registro de usuarios, endpoints protegidos con `IsAuthenticated`.
8. **Autorización sobre recursos:** permisos personalizados (por ejemplo, cada usuario solo ve/edita lo suyo; solo admin borra).
9. **Contraseñas (Actividad 3):** en `settings.py` configurar explícitamente:
   ```python
   PASSWORD_HASHERS = [
       "django.contrib.auth.hashers.Argon2PasswordHasher",
       "django.contrib.auth.hashers.PBKDF2PasswordHasher",
   ]
   ```
   Usar siempre `create_user` / `set_password` (nunca guardar texto plano). Dejar validadores de contraseña de Django activos.
10. Documentación de la API con `drf-spectacular` (Swagger en `/api/docs/`).
11. Pruebas automáticas con `pytest` o `manage.py test` (al menos: crear, listar, actualizar, borrar, acceso sin token = 401, acceso a recurso ajeno = 403).
12. Script `scripts/demo_password_hash.py` (o comando de `manage.py shell`) que cree un usuario y muestre en la BD que el campo `password` aparece como `argon2$...` o `pbkdf2_sha256$...` y **no** como texto plano.

**Criterio de terminado**

- Todos los tests pasan.
- `curl` de login devuelve JWT; sin token los endpoints protegidos responden 401.
- Evidencias en `evidence/01-api-crud/` (salidas de `curl`/pruebas, lista de endpoints) y `evidence/02-passwords/` (salida de la demo de hash + `PASSWORD_HASHERS`).

---

## FASE 2 — Frontend e integración (P2)

1. Frontend React (Vite) + Tailwind con: login, listado, crear, editar y borrar de al menos una entidad principal.
2. Guardar JWT y enviarlo en `Authorization: Bearer <token>`. Manejar expiración (refresh o re-login).
3. URL de la API configurable por variable de entorno (`VITE_API_URL`), para luego apuntar a API Gateway.
4. Escribir `scripts/verificar_persistencia.sh`: crea un registro por la API y luego lo consulta con `psql` en la BD para demostrar que quedó guardado.

**Criterio de terminado:** el usuario puede crear un registro desde el navegador y aparece en PostgreSQL. Evidencia en `evidence/03-frontend-persistencia/`.

---

## FASE 3 — Infraestructura AWS (P3, P7)

> Antes de crear cualquier cosa: ejecuta `aws sts get-caller-identity`, muestra la región y **pide confirmación**.
> Guarda los IDs de recursos creados en `docs/recursos-aws.md` (VPC, subnets, security groups, ids de instancias, endpoints).
> Orden importante: **primero RDS cifrada**, porque no se puede activar el cifrado después sin migrar con snapshots.

### 3.1 Red y Security Groups

- Usar la VPC por defecto (o la que indique el usuario).
- `sg-backend`: SSH (22) solo desde la IP del usuario; el puerto de la app (8000 o 80) desde donde corresponda según la arquitectura.
- `sg-frontend`: HTTP (80) abierto; SSH solo desde la IP del usuario.
- `sg-rds`: **PostgreSQL 5432 solo desde `sg-backend`** (referencia por Security Group, no por `0.0.0.0/0`).

### 3.2 RDS PostgreSQL (cifrada)

Crear con (adaptar nombres):

```bash
aws rds create-db-instance \
  --db-instance-identifier eva4-db \
  --engine postgres \
  --db-instance-class db.t3.micro \
  --allocated-storage 20 \
  --master-username <usuario> \
  --master-user-password "<contraseña generada, no en el repo>" \
  --vpc-security-group-ids <sg-rds> \
  --no-publicly-accessible \
  --storage-encrypted \
  --backup-retention-period 7 \
  --db-name eva4
```

- Si `--storage-encrypted` o alguna opción falla por Academy, documenta el error exacto.
- La contraseña maestra se guarda **solo** en el `.env` del servidor (o AWS Secrets Manager si Academy lo permite; si no, documentarlo como limitación).
- **TLS:** configurar Django con `OPTIONS = {"sslmode": "require"}` (o `verify-full` con el bundle de certificados de RDS) y comprobar que la conexión usa SSL (`SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid();`).
- **Evidencia (`evidence/04-rds/`):** salida de `aws rds describe-db-instances` mostrando `StorageEncrypted: true`, `PubliclyAccessible: false`, `BackupRetentionPeriod`; salida de `aws ec2 describe-security-groups` de `sg-rds`; prueba de conexión desde Django; consulta SSL.

### 3.3 S3 (bucket seguro)

```bash
aws s3api create-bucket --bucket <nombre-unico> --region <region>
aws s3api put-public-access-block --bucket <nombre-unico> \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-encryption --bucket <nombre-unico> \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
aws s3api put-bucket-versioning --bucket <nombre-unico> --versioning-configuration Status=Enabled
```

- Acceso de la app: usar el **rol de instancia** (LabInstanceProfile) en la EC2, sin claves de acceso en el código. Configurar `django-storages` con S3.
- Los archivos privados se entregan con **URL prefirmadas** (con expiración corta). Los archivos públicos de interfaz (CSS, imágenes) se entregan de forma controlada (por ejemplo, copiándolos al servidor del frontend o con una política limitada a una carpeta `public/`), **sin abrir todo el bucket**.
- Subir un archivo de prueba desde la app y descargarlo con URL prefirmada.
- **Evidencia (`evidence/05-s3/`):** `get-public-access-block`, `get-bucket-encryption`, `get-bucket-versioning`, política/rol usado, archivo subido (`aws s3 ls`) y prueba de URL prefirmada funcionando.
- Para el oral, redacta en `docs/` la diferencia entre **cifrado**, **control de acceso** y **versionado**.

### 3.4 EC2 backend

- Lanzar una EC2 (Ubuntu o Amazon Linux, `t3.micro`/`t2.micro`) con el `LabInstanceProfile`.
- Clonar el repositorio, crear el entorno virtual, instalar dependencias, configurar `.env`, correr `migrate`, `collectstatic` y servir con `gunicorn` + `systemd` (y `nginx` opcional).
- Probar que se conecta a RDS **por el endpoint de RDS**, no por localhost.

### 3.5 EC2 frontend

- Lanzar otra EC2, instalar Node, construir el frontend (`npm run build`) y servirlo (nginx o `serve`).
- El frontend debe usar la **URL de API Gateway** (Fase 4) como `VITE_API_URL`.

### 3.6 Estabilidad en Academy

- Recuerda al usuario que al terminar la sesión del laboratorio las EC2 se detienen y la **IP pública cambia**. Considera usar una Elastic IP si está permitida, o documenta el procedimiento de reinicio en `README.md`.

**Criterio de terminado:** frontend (EC2) → backend (EC2) → RDS funcionando, con S3 integrado. Evidencia en `evidence/06-ec2/` (`describe-instances`, servicio activo, prueba funcional).

---

## FASE 4 — API Gateway y rate limit (P6)

1. Decidir **HTTP API vs REST API** y escribir la justificación en `docs/decisiones.md`:
   - HTTP API: más simple y barata; throttling por stage/ruta.
   - REST API: más funciones (planes de uso, API keys, WAF, validación de requests).
   - Recomendación por defecto: **HTTP API** con throttling por stage, salvo que el usuario prefiera REST.
2. Crear la API con integración `HTTP_PROXY` hacia la EC2 backend (por ejemplo `http://<DNS-publico-EC2>:8000/{proxy}`), con ruta `ANY /{proxy+}`. Configurar CORS para el frontend.
3. **Rate limit de prueba:** 2 solicitudes por segundo y ráfaga de 5. Ejemplo para HTTP API:
   ```bash
   aws apigatewayv2 update-stage --api-id <id> --stage-name '$default' \
     --default-route-settings ThrottlingBurstLimit=5,ThrottlingRateLimit=2
   ```
   (Si se usa REST API: configurar throttling en el stage con `update-stage` y `patchOperations` sobre `/*/*/throttling/rateLimit` y `/*/*/throttling/burstLimit`, o con un plan de uso.)
4. Crear `scripts/probar_rate_limit.sh` (o un script Python) que dispare por ejemplo 30 solicitudes rápidas (`curl -s -o /dev/null -w "%{http_code}\n"` en bucle o en paralelo) **a la URL de API Gateway**, y muestre el conteo de respuestas `200` y `429`.
5. Guardar la salida. Aclarar en el informe que los límites son **objetivos de throttling** y no garantizan rechazo exacto en cada umbral.
6. Cambiar el frontend para que use la URL de API Gateway, y comprobar que sigue funcionando con tráfico normal.
7. Redactar en `docs/` (lenguaje simple) la diferencia entre **autenticación, autorización, rate limiting y protección DDoS**, y la función de **AWS WAF** y **AWS Shield** (no hace falta desplegarlos).

**Evidencia (`evidence/07-api-gateway/`):** `get-stage`/`get-api` mostrando el throttling, salida del script con 429 y una operación del frontend por API Gateway.
**Nota:** probar solo la URL directa de la EC2 **no cuenta**.

---

## FASE 5 — SAST y DAST (P5)

### 5.1 SonarQube (SAST)

1. Comprobar `sysctl vm.max_map_count` (SonarQube necesita `262144`). Si hace falta, **pedir permiso** para ejecutar `sudo sysctl -w vm.max_map_count=262144`.
2. Levantar SonarQube Community con Docker (`sonarqube:community`, puerto 9000) y esperar a que esté listo.
3. Cambiar la contraseña por defecto, crear el proyecto y un token de análisis (por la API o interfaz; si no puedes, ponlo en `HUMAN_TASKS.md`).
4. Ejecutar el análisis del **backend** con `sonarsource/sonar-scanner-cli` (Docker) usando un `sonar-project.properties`. Opcional: incluir cobertura de tests.
5. Revisar resultados. **Elegir al menos un hallazgo real**, explicarlo, corregirlo en el código, volver a analizar y guardar el antes y el después. Si no hay hallazgos, documentar alcance y resultados.

### 5.2 OWASP ZAP (DAST)

1. Verificar con el usuario que el objetivo es **su propia app desplegada** (URL de API Gateway o del frontend).
2. Ejecutar ZAP Baseline (escaneo pasivo):
   ```bash
   docker run --rm -v "$(pwd)/evidence/08-sast-dast:/zap/wrk:rw" -t ghcr.io/zaproxy/zaproxy:stable \
     zap-baseline.py -t <URL-de-la-app> -r zap-reporte.html -J zap-reporte.json
   ```
3. Analizar al menos una alerta (qué es, riesgo, cómo se corrige). Aplicar la corrección si corresponde (por ejemplo cabeceras de seguridad: `X-Content-Type-Options`, `X-Frame-Options`, CSP, HSTS) y re-ejecutar.

### 5.3 Informe SAST vs DAST

Escribir `docs/informe-sast-dast.md` con: qué analiza cada herramienta, qué vulnerabilidades detecta, sus límites, resultados del proyecto (capturas/ruta de reportes), hallazgos analizados y correcciones.

---

## FASE 6 — CloudWatch y respaldos (P8)

### 6.1 CloudWatch

1. Listar métricas de la EC2 backend: `aws cloudwatch list-metrics --namespace AWS/EC2 --dimensions Name=InstanceId,Value=<id>` y consultar `CPUUtilization` con `get-metric-statistics`.
2. Crear un tópico SNS y una suscripción por correo (el usuario debe **confirmar el correo**: ponlo en `HUMAN_TASKS.md`):
   ```bash
   aws sns create-topic --name eva4-alertas
   aws sns subscribe --topic-arn <arn> --protocol email --notification-endpoint <correo-del-usuario>
   ```
3. Crear una alarma, por ejemplo CPU > 70% durante 2 períodos de 5 minutos:
   ```bash
   aws cloudwatch put-metric-alarm --alarm-name eva4-cpu-alta \
     --namespace AWS/EC2 --metric-name CPUUtilization \
     --dimensions Name=InstanceId,Value=<id> \
     --statistic Average --period 300 --evaluation-periods 2 \
     --threshold 70 --comparison-operator GreaterThanThreshold \
     --alarm-actions <arn-del-topico-sns>
   ```
4. Si SNS no está disponible en Academy, crear la alarma sin acción y documentar la restricción.
5. Dashboard básico opcional (`put-dashboard`). Documentar la diferencia entre **métricas, logs y alarmas**.

### 6.2 Respaldos RDS

1. Confirmar respaldos automáticos (`BackupRetentionPeriod >= 1`, ventana de respaldo) con `describe-db-instances`.
2. Crear snapshot manual: `aws rds create-db-snapshot --db-instance-identifier eva4-db --db-snapshot-identifier eva4-snapshot-manual` (si Academy no lo permite, guardar el error como justificación).
3. Documentar en `docs/respaldos.md`: diferencia entre **snapshot manual** y **respaldo automático**, y las opciones de recuperación (restaurar desde snapshot, recuperación a un punto en el tiempo).
4. **Respaldo cada 7 horas:** explicar en el documento que RDS no tiene un parámetro nativo para eso y que se haría con **EventBridge Scheduler (`rate(7 hours)`) + Lambda** que llame a `create_db_snapshot`. Implementarlo **solo si sobra tiempo** (es ampliación, no obligatoria). Si se implementa, pedir confirmación antes y guardar evidencia.

**Evidencia (`evidence/09-cloudwatch/` y `evidence/10-respaldos/`):** salida de las métricas, `describe-alarms`, `describe-db-instances` y `describe-db-snapshots`.

---

## FASE 7 — Informe técnico, IA y entregables

Generar (en español simple, con rutas a las evidencias):

- `docs/informe-tecnico.md`: arquitectura (con diagrama en texto o Mermaid), configuraciones, decisiones de seguridad, capturas/evidencias.
- `docs/uso-de-ia.md`: **mínimo 2 recomendaciones de seguridad** recibidas de la IA, cada una con: qué recomendó, contraste con **documentación oficial** (enlace a Django, AWS, OWASP, etc.), y si se **aplicó o descartó** y por qué.
- `docs/teoria-criptografia.md`: función hash y sus propiedades; hash vs cifrado vs codificación; MD5 y por qué no sirve para contraseñas; SHA-1, SHA-2 y SHA-3; salt (qué es, cómo se genera, por qué se usa); cómo guarda Django las contraseñas y rol de PBKDF2/Argon2.
- `docs/indice-evidencias.md`: **índice numerado** de todas las evidencias y dónde está cada una (el docente lo revisará rápido en la defensa).
- `README.md`: cómo instalar, configurar y ejecutar backend y frontend, variables de entorno, endpoints principales.

Verificar la lista de entregables mínimos:

| Entregable | Contenido |
|---|---|
| Código fuente | Repositorio con backend, frontend y README |
| Informe técnico | Arquitectura, configuraciones, seguridad, decisiones |
| Evidencias AWS | EC2, RDS, S3, API Gateway, CloudWatch |
| Informe SAST/DAST | SonarQube y ZAP |
| Evidencias de API | Pruebas HTTP, JWT, JSON, CRUD |
| Evidencias de respaldo | Configuración RDS y snapshot (o justificación) |
| Uso de IA | Recomendaciones, validación y aplicación |

---

## FASE 8 — Preparación de la defensa oral (20 puntos)

Estructura: 1:00 demo funcional · 1:30 arquitectura y seguridad AWS · 0:30 SAST/DAST/monitoreo · 2:00 dos preguntas técnicas.

Crear:

1. `docs/guion-demo.md`: pasos exactos de la demo (operación en el frontend → respuesta de la API → dato en PostgreSQL), con los comandos o pantallas a mostrar. **Hacer un ensayo con cronómetro.**
2. `docs/defensa-oral.md`: preguntas y respuestas cortas (60–90 segundos cada una), siempre relacionando el concepto con **lo que hizo el usuario en su proyecto**, cubriendo:
   - **O1:** SAST vs DAST, hallazgos concretos de SonarQube/ZAP.
   - **O2:** hash, SHA-1/2/3, MD5, salt, cómo guarda Django las contraseñas.
   - **O3:** HTTP API vs REST API, throttling, DDoS, WAF/Shield, autenticación vs autorización.
   - **O4:** cifrado en RDS y S3, CloudWatch (métricas/logs/alarmas), snapshot vs respaldo automático, respaldo cada 7 horas.
3. Preparar al usuario para un **cambio rápido en un CRUD** (por ejemplo agregar un campo o un filtro): deja una guía breve de dónde está cada archivo (modelo, serializer, vista, URL) en `docs/mapa-del-codigo.md`.
4. Hacerle al usuario un **mini quiz** oral para practicar, una pregunta a la vez, y corregir sus respuestas.

---

## 9. Tareas que probablemente solo puede hacer el usuario (anótalas en HUMAN_TASKS.md)

- Capturas de pantalla de la **consola web de AWS** que muestren configuraciones (RDS cifrado, Security Groups, API Gateway throttling, bucket S3, alarma CloudWatch). Las salidas de CLI sirven de respaldo, pero el docente puede preferir ver la consola.
- Confirmar el correo de suscripción de SNS.
- Renovar credenciales de AWS Academy cuando expiren (copiar de "AWS Details" al archivo `~/.aws/credentials`).
- Capturas del panel de SonarQube y del reporte HTML de ZAP.
- Aprobar con el docente cualquier sustitución por restricciones de AWS Academy.
- Subir el repositorio (o confirmar el `git push`).

## 10. Si algo sale mal

- Error de permisos en AWS Academy → guarda el mensaje exacto, busca una alternativa y anótalo en `docs/restricciones.md`.
- Credenciales expiradas → avisa al usuario que las renueve.
- Servicio detenido por fin de sesión → documenta cómo reiniciarlo.
- Cualquier cosa que no entiendas del enunciado → pregunta al usuario, no supongas.

## 11. Definición de "listo"

- [ ] CRUD + JWT + validaciones + 4 entidades relacionadas
- [ ] Frontend crea datos que aparecen en RDS
- [ ] Contraseñas con hash (demo hecha)
- [ ] RDS cifrada, sin acceso público, 5432 solo desde `sg-backend`, TLS comprobado
- [ ] S3 cifrado, Block Public Access, acceso por rol y URL prefirmadas
- [ ] API Gateway con rate limit comprobado (respuestas 429)
- [ ] SonarQube: análisis + hallazgo documentado
- [ ] ZAP Baseline: reporte + alerta analizada
- [ ] CloudWatch: métricas + alarma (con SNS si es posible)
- [ ] RDS: respaldos automáticos + snapshot manual (o justificación)
- [ ] Informe técnico, informe SAST/DAST, uso de IA, índice de evidencias, README
- [ ] Guion de demo y preguntas orales practicadas

## 12. Prioridad si hay poco tiempo

Cada criterio práctico (P1–P8) vale 10 puntos, así que no dejes ninguno en cero. Orden sugerido: Fase 1 → 2 → 3 (RDS cifrada primero) → 4 → 5 → 6 → 7 → 8. Lo opcional (Lambda + EventBridge cada 7 horas, WAF, dashboard) va **al final**.

---

## Primer paso para el agente

1. Crea `PROGRESS.md` con las fases y su estado.
2. Haz al usuario las preguntas de la sección 2 (todas juntas, en una sola lista).
3. Cuando responda, empieza la Fase 1.
