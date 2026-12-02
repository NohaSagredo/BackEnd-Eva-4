# INACAP

**Sede Temuco**

**Área Informática y Telecomunicaciones**

**Carrera:** Ingeniería en Ciberseguridad

**Asignatura:** Programación Backend

---

# INFORME TÉCNICO

## Evaluación N.º 4 – Unidad 3

**Aplicación API RESTful: Arquitectura AWS, integración y seguridad**

---

**Título del proyecto:** BuildCorp — Sistema de control de herramientas y activos de construcción

**Estudiante:** Rodrigo Peña

**Docente:** Marcelo Alvarado

**Fecha de entrega:** 02/12/2026

**Temuco, diciembre de 2026**

---

## Índice

1. Introducción
2. Arquitectura del sistema
3. Actividad 1: API RESTful e integración con el frontend
4. Actividad 2: Desarrollo seguro (SAST y DAST)
5. Actividad 3: Protección de contraseñas y criptografía
6. Actividad 4: API Gateway y protección de la API
7. Actividad 5: Seguridad de PostgreSQL en Amazon RDS
8. Actividad 6: Seguridad del bucket S3
9. Actividad 7: Monitoreo con Amazon CloudWatch
10. Actividad 8: Respaldos y recuperación
11. Uso de inteligencia artificial
12. Restricciones de AWS Academy y sustituciones
13. Conclusiones
14. Anexo A: Índice de evidencias
15. Anexo B: Lista de verificación de entrega

---

## 1. Introducción

**1.1 Objetivo del proyecto**

BuildCorp es una aplicación para que una empresa constructora controle sus herramientas: dónde están, quién las tiene prestadas, cuándo deben volver y cuándo necesitan mantenimiento. Expone una API RESTful protegida con JWT y una interfaz web en React, desplegadas en AWS con arquitectura separada.

**1.2 Descripción de la aplicación**

Resuelve la pérdida de control de los activos en faenas: herramientas que no vuelven, contratistas morosos y mantenimientos atrasados. La usan operadores de bodega (registran préstamos y devoluciones) y administradores (gestionan el catálogo y pueden eliminar registros). Funciones principales: CRUD de obras, contratistas, categorías y herramientas; préstamos con ítems y acta de devolución; mantenimientos preventivos; alertas de morosidad que bloquean al contratista; y registro de auditoría con hash SHA-256 de integridad.

**1.3 Alcance de este informe**

Se reutilizó el dominio de BuildCorp de la Evaluación 3 (aplicación `gestion_activos`). Para esta evaluación se agregó: API REST con Django REST Framework y JWT, permisos por recurso, frontend React, despliegue en dos EC2, base de datos en RDS PostgreSQL cifrada, bucket S3 privado, API Gateway con throttling, CloudWatch con alarma SNS, respaldos de RDS y análisis SAST (SonarQube) y DAST (OWASP ZAP).

**1.4 Tecnologías utilizadas**

| Capa | Tecnología | Versión |
| --- | --- | --- |
| Backend | Django / Django REST Framework | 6.1.3 / 3.18.3 |
| Servidor de aplicación | Gunicorn | 27.0.1 |
| Frontend | React + Vite + Tailwind CSS | 19 / 6 / 4 |
| Base de datos | PostgreSQL (Amazon RDS, `db.t3.micro`) | Motor `postgres` de RDS |
| Almacenamiento | Amazon S3 + `django-storages` | 1.14.6 |
| Autenticación | JWT (`djangorestframework-simplejwt`) | 5.5.1 |
| Hash de contraseñas | `argon2-cffi` | 25.1.0 |
| Documentación de la API | `drf-spectacular` (Swagger en `/api/docs/`) | 0.30.0 |
| Análisis de código | SonarQube Community (Docker) | 26.11.0.134175 |
| Análisis dinámico | OWASP ZAP Baseline (Docker) | 2.17.0 |

**1.5 Enlace al repositorio**

https://github.com/NohaSagredo/BackEnd-Eva-4

---

## 2. Arquitectura del sistema

**2.1 Diagrama de arquitectura**

```mermaid
flowchart LR
    U[Usuario] --> F[EC2 Frontend<br/>React + Nginx]
    F -->|HTTPS + JWT| G[API Gateway HTTP API<br/>throttling 2 rps / ráfaga 5]
    G -->|HTTP proxy :8000| B[EC2 Backend<br/>Django REST + Gunicorn]
    B -->|TLS sslmode=require| R[(RDS PostgreSQL<br/>cifrada, privada)]
    B -->|rol LabInstanceProfile| S[S3 privado<br/>AES256 + versionado]
    B -.métricas.-> C[CloudWatch<br/>alarma CPU > 70 %]
    C -.-> N[SNS eva4-alertas]
    SQ[SonarQube SAST] -. analiza código .-> B
    Z[OWASP ZAP DAST] -. analiza URL propia .-> G
```

**2.2 Flujo de una solicitud**

1. El usuario abre el frontend React servido por Nginx en la EC2 frontend e inicia sesión; `POST /api/token/` devuelve un token `access` y uno `refresh`.
2. Cada operación envía JSON a la URL de API Gateway con la cabecera `Authorization: Bearer <access>`. API Gateway aplica el throttling (429 si se supera) y reenvía la petición a Gunicorn en la EC2 backend.
3. Django valida el JWT (401 si falta o venció), revisa los permisos del recurso (403 si no corresponde) y valida los datos con el serializer (400 si son inválidos).
4. Django lee o escribe en RDS PostgreSQL por una conexión TLS; los archivos subidos se guardan en S3 usando el rol de la instancia.
5. La respuesta JSON vuelve por API Gateway al frontend, que actualiza la vista.

**2.3 Componentes obligatorios**

| Componente | Qué hace en mi proyecto | Identificador / endpoint | Evidencia N.º |
| --- | --- | --- | --- |
| EC2 frontend | Sirve la interfaz React compilada con Nginx | `i-09aba71b7a9088329` · `ec2-184-73-67-44.compute-1.amazonaws.com` | 09 |
| EC2 backend | Ejecuta Django REST Framework con Gunicorn (servicio `buildcorp`) | `i-03489c5295f08c420` · `ec2-18-234-87-199.compute-1.amazonaws.com` | 09 |
| RDS PostgreSQL | Guarda los datos de la aplicación | `eva4-db.cjczdt4ik8ho.us-east-1.rds.amazonaws.com:5432` | 05, 06, 18 |
| S3 | Guarda archivos subidos (imágenes de herramientas) de forma privada | `eva4-buildcorp-743830559364-us-east-1` | 07, 08 |
| API Gateway | Expone la API y limita solicitudes | `https://qoktjkpf17.execute-api.us-east-1.amazonaws.com` | 10, 11, 12 |
| CloudWatch | Métricas de la EC2 backend y alarma con SNS | Alarma `eva4-cpu-alta`, tópico `eva4-alertas` | 13 |
| SonarQube | Análisis estático del backend | Proyecto `buildcorp-eva4` (local, Docker) | 15 |
| OWASP ZAP | Análisis dinámico pasivo de la app desplegada | URL de API Gateway | 16, 17 |
| JWT | Autenticación de endpoints protegidos | `POST /api/token/`, `POST /api/token/refresh/` | 01 |

**2.4 Decisiones de arquitectura**

| Decisión | Alternativa considerada | Justificación |
| --- | --- | --- |
| BD separada en RDS | PostgreSQL en la misma EC2 del backend | Separa procesamiento y persistencia, entrega cifrado KMS, respaldos automáticos y PITR gestionados, y permite aislar la BD sin IP pública. |
| HTTP API en API Gateway | REST API | Más barata y de menor latencia; cubre proxy HTTP, CORS y throttling por stage. Planes de uso, API keys y WAF de REST API no eran necesarios. |
| Argon2 como hasher principal | Solo PBKDF2 (valor por defecto de Django) | Argon2id es *memory-hard* y es la primera opción de OWASP; PBKDF2 queda de respaldo para verificar hashes antiguos. |
| S3 privado con URL prefirmadas | Bucket o carpeta pública | Block Public Access completo; cada archivo se entrega con un enlace temporal de 300 s, sin claves AWS en el código. |
| Rol de instancia `LabInstanceProfile` | Claves de acceso IAM en `.env` | Credenciales temporales y rotadas por AWS; no hay secretos AWS que filtrar. |
| HSTS en middleware propio | `SECURE_HSTS_SECONDS` de Django | Detrás del gateway Django recibe HTTP y su `SecurityMiddleware` no enviaría HSTS (ver sección 4.2). |

---

## 3. Actividad 1: API RESTful e integración con el frontend

**3.1 Configuración de Django REST Framework y PostgreSQL**

La configuración se lee de variables de entorno con `python-dotenv` (`backend/.env`, excluido por `.gitignore`; `backend/.env.example` documenta las variables sin valores reales). `DATABASE_URL` se interpreta con `dj-database-url`; en AWS apunta al endpoint de RDS y `DB_SSLMODE=require` fuerza TLS. DRF usa `JWTAuthentication`, `IsAuthenticated` como permiso por defecto, filtros (`django-filter`, búsqueda y orden), throttling interno (`anon` 60/min, `user` 300/min) y esquema OpenAPI con `drf-spectacular`. La `SECRET_KEY` de producción se generó en el servidor con `secrets.token_urlsafe(48)` y la contraseña de RDS se entrega solo como variable al desplegar.

*Evidencia: 01, 05, 06*

**3.2 Entidades del modelo de datos (mínimo 4, relacionadas)**

| Entidad | Campos principales | Relación con otras entidades |
| --- | --- | --- |
| `Obra` | `codigo` (único), `nombre`, `direccion`, `supervisor_nombre`, `fecha_inicio`, `activa` | 1:N con `Herramienta` (`obra_actual`) y con `PrestamoHerramienta` |
| `Contratista` | `rut` (único), `razon_social`, `email`, `estado`, `motivo_bloqueo` | 1:N con `PrestamoHerramienta` y `AlertaMorosidad` |
| `CategoriaHerramienta` | `nombre` (único), `frecuencia_mantenimiento_horas`, `dias_maximo_prestamo` | 1:N con `Herramienta` |
| `Herramienta` | `codigo_inventario` (único), `nombre`, `marca`, `estado`, `horas_uso_acumuladas`, `valor_reposicion`, `imagen` | FK a `CategoriaHerramienta` y `Obra`; 1:N con `MantenimientoPreventivo` |
| `PrestamoHerramienta` | `codigo_prestamo` (único), `fecha_pactada_devolucion`, `estado`, `receptor_rut` | FK a `Contratista`, `Obra` y `User` (`responsable_despacho`); 1:N con `ItemPrestamo` |
| `ItemPrestamo` | `herramienta`, datos de entrega | FK a `PrestamoHerramienta` y `Herramienta` |
| `DevolucionActa` | recepción y estado de devolución | 1:1 con `PrestamoHerramienta`; FK a `User` (`recibido_por`) |
| `MantenimientoPreventivo` / `AlertaMorosidad` | orden de trabajo / gravedad y bloqueo | FK a `Herramienta` / FK a `PrestamoHerramienta` y `Contratista` |

```mermaid
erDiagram
    CATEGORIA ||--o{ HERRAMIENTA : clasifica
    OBRA ||--o{ HERRAMIENTA : "ubica (obra_actual)"
    OBRA ||--o{ PRESTAMO : recibe
    CONTRATISTA ||--o{ PRESTAMO : solicita
    USER ||--o{ PRESTAMO : despacha
    PRESTAMO ||--|{ ITEM_PRESTAMO : contiene
    HERRAMIENTA ||--o{ ITEM_PRESTAMO : "se presta en"
    PRESTAMO ||--o| DEVOLUCION_ACTA : cierra
    HERRAMIENTA ||--o{ MANTENIMIENTO : requiere
    PRESTAMO ||--o{ ALERTA_MOROSIDAD : genera
```

**3.3 Endpoints CRUD**

Todos los recursos de negocio (`obras`, `contratistas`, `categorias`, `herramientas`, `prestamos`, `devoluciones`, `mantenimientos`, `alertas`) son `ModelViewSet` registrados en un `DefaultRouter`. Ejemplo con herramientas:

| Método | Ruta | Descripción | Requiere JWT | Códigos HTTP posibles |
| --- | --- | --- | --- | --- |
| GET | `/api/herramientas/` | Listar (filtros `?estado=`, `?categoria=`, `?search=`) | Sí | 200, 401, 429 |
| GET | `/api/herramientas/{id}/` | Detalle | Sí | 200, 401, 404 |
| POST | `/api/herramientas/` | Crear | Sí | 201, 400, 401 |
| PUT/PATCH | `/api/herramientas/{id}/` | Actualizar | Sí | 200, 400, 401, 404 |
| DELETE | `/api/herramientas/{id}/` | Eliminar (solo administrador) | Sí | 204, 401, 403, 404 |
| POST | `/api/token/` · `/api/token/refresh/` | Obtener / renovar JWT | No | 200, 401 |
| POST | `/api/auth/register/` | Registro de usuario | No | 201, 400 |
| GET | `/api/health/` | Estado público | No | 200 |

La documentación interactiva completa está en `/api/docs/` (Swagger).

*Evidencia: 01 (pruebas HTTP con JSON), 02 (tests automatizados), 11 (operación por API Gateway)*

**3.4 Serializers y validaciones**

Cada entidad tiene un `ModelSerializer`. Validaciones implementadas: unicidad de códigos (`codigo`, `rut`, `codigo_inventario`, `codigo_prestamo`); valores no negativos (`validate_valor_reposicion`, `validate_horas_uso_acumuladas`); mínimos de negocio (`frecuencia_mantenimiento_horas` y `dias_maximo_prestamo` ≥ 1); validaciones cruzadas con `validate()` en `Obra` y `PrestamoHerramienta`; y política de contraseñas de Django en el registro. `responsable_despacho` es de solo lectura: se asigna desde el token en `perform_create`.

Ejemplo de error 400 (test `test_validacion_valor_negativo_retorna_400`):

```json
{"valor_reposicion": ["El valor de reposición no puede ser negativo."]}
```

**3.5 Autenticación JWT y autorización**

- Cómo se obtiene el token: `POST /api/token/` con usuario y contraseña en JSON; devuelve `access` y `refresh` (SimpleJWT, firmados con HMAC-SHA256).
- Duración del token y renovación: `access` 60 minutos, `refresh` 1 día. El frontend renueva automáticamente con `/api/token/refresh/` al recibir un 401.
- Reglas de autorización: `IsAuthenticated` en toda la API de negocio. `EsAdminParaBorrar`: cualquier usuario autenticado lee, crea y edita; solo `is_staff` elimina. `EsDuenoOAdmin` (préstamos): el operador solo ve y edita sus propios préstamos (`list()` filtrado y `has_object_permission`); el administrador ve todo.
- Prueba de acceso sin token (401) y a un recurso ajeno (403): tests `test_acceso_sin_token_retorna_401` y `test_acceso_a_prestamo_ajeno_retorna_403`. *Evidencia 01 y 02.*

**3.6 Integración del frontend con la API**

`frontend/src/api.js` centraliza las llamadas con `fetch`: toma la URL base de `VITE_API_URL` (en AWS, la URL de API Gateway), envía los cuerpos con `Content-Type: application/json` y `JSON.stringify`, agrega `Authorization: Bearer <access>` y guarda los tokens en `localStorage`. Ante un 401 intenta renovar el token una vez; si falla, cierra la sesión. `App.jsx` implementa login y registro y un menú lateral filtrado por rol; cada módulo está en `frontend/src/views/`:

| Módulo | Funcionalidad | Endpoints usados |
| --- | --- | --- |
| Inicio | Indicadores (inventario y valor, préstamos activos y morosos, alertas), últimos despachos, mantenimientos abiertos, accesos rápidos | `GET /api/dashboard/` |
| Herramientas | CRUD con filtros, categorías, registro de horas de uso e historial de préstamos y mantenciones por herramienta | `/api/herramientas/`, `registrar_horas`, `historial`, `/api/categorias/` |
| Préstamos | Despacho con selección de varias herramientas disponibles, receptor y firma dibujada en pantalla; folio automático; devolución con horómetro por herramienta, observaciones, multa y firma; detalle con acta; guía de despacho imprimible | `/api/prestamos/`, `devolver`, `acta` |
| Mantenimiento | Órdenes manuales, finalizar (costo y próximo umbral) y cancelar; las órdenes automáticas nacen en la devolución | `/api/mantenimientos/`, `finalizar`, `cancelar` |
| Morosidad | Alertas generadas al vencer un préstamo (bloquean al contratista); regularización por staff | `/api/alertas/`, `resolver` |
| Obras / Contratistas | CRUD; bloqueo y habilitación de contratistas (solo staff) | `/api/obras/`, `/api/contratistas/`, `bloquear`, `desbloquear` |
| Auditoría (staff) | Bitácora de solo lectura con filtros y verificación del hash SHA-256 de cada registro | `GET /api/auditoria/` |
| Usuarios (staff) | Usuarios y su rol (Administrador, Jefe de bodega, Operador) | `GET /api/usuarios/` |

Todas las tablas exportan a CSV. Las reglas de negocio se validan en el backend y no solo en la interfaz: un contratista bloqueado, una herramienta no disponible, un despacho sin firma o un horómetro de regreso menor al de salida devuelven 400, y la devolución corre en una transacción atómica. Ante un 429 del throttling de API Gateway, `api.js` reintenta con espera creciente. Estas reglas están cubiertas por 12 pruebas adicionales en `tests_api.py` (`FlujoOperativoApiTests`), con 35 pruebas en total.

**3.7 Verificación de persistencia en RDS**

- Operación realizada: registro de un usuario, login JWT y creación de la herramienta `EV4-RDS-018` con el mismo flujo del frontend, por API Gateway hacia la EC2 backend (HTTP 201).
- Consulta usada: desde la EC2 backend, `scripts/aws_cloudshell_verificar_rds.sh` ejecuta en Django `Herramienta.objects.order_by('-id')[:5]` junto a `SELECT version()` y `SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()`, mostrando el host de RDS y que la conexión usa TLS.
- Resultado (02-12-2026): la consulta devuelve `id=2 | EV4-RDS-018 | Esmeril angular (evidencia 18) | DISPONIBLE`, con host `eva4-db.cjczdt4ik8ho.us-east-1.rds.amazonaws.com`, PostgreSQL 18.3 y `TLS activo en la conexión: True` (evidencia 18). La creación por API Gateway también está en la evidencia 11. La evidencia 04 muestra el mismo flujo (creación por API y consulta a la BD) en el entorno local.

---

## 4. Actividad 2: Desarrollo seguro (SAST y DAST)

**4.1 SonarQube (análisis estático)**

- Versión y forma de ejecución: SonarQube Community 26.11.0.134175 en Docker (`sonarqube:community`) y `sonarsource/sonar-scanner-cli` con `backend/sonar-project.properties`.
- Alcance del análisis: `sonar.sources=buildcorp_core,gestion_activos`; las pruebas (`tests.py`, `tests_*.py`) se declaran aparte con `sonar.tests` y `sonar.test.inclusions`; se excluyen `migrations`, `.venv`, `static` y `templates`.
- Resultado general: primer análisis con 0 bugs, 12 vulnerabilidades, 0 hotspots y 3 *code smells* (2.806 líneas). Tras la corrección: 0 bugs, 0 vulnerabilidades, 0 hotspots y 3 *code smells* justificados.

*Evidencia: 15*

**Hallazgo analizado**

| Campo | Detalle |
| --- | --- |
| Descripción del hallazgo | Regla `python:S3752`: vistas que aceptan métodos HTTP seguros e inseguros a la vez, sin declararlos. |
| Archivo y línea | `gestion_activos/views.py:140, 153, 199, 452, 524, 740, 838, 864, 899, 933, 966` (12 ocurrencias) |
| Tipo y severidad | Vulnerabilidad |
| Por qué es un problema | Una vista que acepta GET y POST sin restricción puede ejecutar cambios mediante GET, que no lleva protección CSRF, o aceptar métodos no previstos si la vista cambia. |
| Corrección aplicada | `@require_GET` en vistas de lectura, impresión y exportación; `logout_view` declara explícitamente GET y POST. |
| Resultado después de corregir | 0 vulnerabilidades; 20 tests OK. Los 3 avisos `python:S1313` restantes son IP privadas de ejemplo en `seed_buildcorp.py`, no de producción. *Evidencia 15.* |

**4.2 OWASP ZAP (análisis dinámico)**

- Herramienta y modo usado: OWASP ZAP 2.17.0, `zap-baseline.py` en Docker (spider de 1 minuto y escaneo pasivo, sin ataques).
- URL analizada: `https://qoktjkpf17.execute-api.us-east-1.amazonaws.com/` y `/api/health/` (aplicación propia, el 26-11-2026).
- Resultado general: 15 tipos de alerta: 0 de riesgo alto, 4 medio (CSP con comodín y `unsafe-inline`, falta de Subresource Integrity), 6 bajo (HSTS ausente, cookie `csrftoken` sin `HttpOnly` ni `Secure`, JavaScript de otro dominio, cabeceras COEP/CORP) y 5 informativas.

*Evidencia: 16*

**Alerta analizada**

| Campo | Detalle |
| --- | --- |
| Nombre de la alerta | Strict-Transport-Security Header Not Set (plugin 10035, CWE-319) |
| Nivel de riesgo | Bajo |
| Qué significa | Sin HSTS, el navegador no recuerda que el sitio solo debe usarse por HTTPS; una primera visita por HTTP podría interceptarse o degradarse (*SSL stripping*). |
| Cómo se corrige | Enviar `Strict-Transport-Security: max-age=31536000` en las respuestas HTTPS. |
| Acción tomada | Aplicada. Como API Gateway termina TLS y llama a Gunicorn por HTTP, `request.is_secure()` es falso y el `SecurityMiddleware` de Django no enviaría HSTS. Se agregó la variable `BEHIND_HTTPS_PROXY=True`: `SecurityHeadersMiddleware` añade la cabecera y se activan `SESSION_COOKIE_SECURE` y `CSRF_COOKIE_SECURE`, lo que también corrige "Cookie Without Secure Flag". Verificado con 3 tests nuevos (23/23 OK), con Gunicorn local y, tras desplegar en AWS, con un reescaneo ZAP sobre API Gateway: 0 altas, 4 medias y 4 bajas (antes 6); las alertas de HSTS y de cookie sin `Secure` ya no aparecen (*evidencia 17*). |

Otras alertas: la cookie `csrftoken` sin `HttpOnly` es intencional en Django (su documentación indica que no aporta protección real). La CSP con `unsafe-inline` y CDN la exigen las plantillas web heredadas de la Evaluación 3; la mejora sería servir Bootstrap localmente y usar *nonces*.

**4.3 Comparación SAST vs DAST**

| Aspecto | SAST (SonarQube) | DAST (OWASP ZAP) |
| --- | --- | --- |
| Qué analiza | Código fuente sin ejecutarlo (caja blanca) | Aplicación desplegada vía HTTP (caja negra) |
| Cuándo se usa | Durante el desarrollo, antes de desplegar | Después de desplegar, en un entorno autorizado |
| Qué puede detectar | Patrones inseguros, secretos en código, bugs, deuda técnica | Cabeceras faltantes, cookies inseguras, configuración expuesta, errores visibles |
| Limitaciones | No ve la configuración real del servidor ni las variables de entorno; falsos positivos | No ve el código; sin credenciales no recorre rutas protegidas; Baseline no prueba inyecciones |
| Resultado en mi proyecto | 12 vistas sin métodos declarados → corregidas | HSTS y cookies sin `Secure` por configuración del despliegue → corregidas |

Cada herramienta encontró problemas que la otra no podía ver, y por eso se usan juntas.

---

## 5. Actividad 3: Protección de contraseñas y criptografía

**5.1 Función hash y sus propiedades**

Una función hash criptográfica transforma una entrada de cualquier tamaño en una salida de tamaño fijo (*digest*). Propiedades: es **determinista** (la misma entrada da el mismo hash), **rápida de calcular**, **irreversible** (no se puede obtener la entrada desde el hash), **resistente a colisiones** (es inviable encontrar dos entradas con el mismo hash) y tiene **efecto avalancha** (cambiar un bit cambia por completo el resultado).

**5.2 Hash, cifrado y codificación**

| Concepto | Qué hace | ¿Es reversible? | Ejemplo |
| --- | --- | --- | --- |
| Hash | Resume datos para verificar integridad o guardar contraseñas | No | Argon2id en contraseñas; SHA-256 en `RegistroAuditoria.hash_integridad` |
| Cifrado | Protege la confidencialidad con una clave | Sí, con la clave | TLS hacia RDS; AES-256 en S3; KMS en RDS |
| Codificación | Cambia la representación para transportar datos | Sí, sin clave | Base64URL en el encabezado y el payload del JWT |

**5.3 MD5 y por qué no es adecuado para contraseñas**

MD5 produce 128 bits y está roto: se generan colisiones en segundos. Además es extremadamente rápido; una GPU calcula miles de millones de MD5 por segundo, lo que hace viable la fuerza bruta y el uso de tablas precalculadas. Una contraseña requiere lo contrario: un algoritmo lento, con salt y costo configurable.

**5.4 SHA: diferencias entre SHA-1, SHA-2 y SHA-3**

| Algoritmo | Tamaño de salida | Estado de seguridad | Observaciones |
| --- | --- | --- | --- |
| SHA-1 | 160 bits | Roto | Colisión práctica demostrada (SHAttered, 2017); descartado para firmas y certificados. |
| SHA-2 | 224, 256, 384 y 512 bits | Seguro | Construcción Merkle-Damgård; SHA-256 es el estándar actual de integridad. |
| SHA-3 | 224, 256, 384 y 512 bits | Seguro | Basado en Keccak (construcción esponja); estandarizado en 2015 como alternativa de diseño distinto a SHA-2. |

Ninguno es adecuado por sí solo para contraseñas, porque todos están diseñados para ser rápidos.

**5.5 Salt**

Es un valor aleatorio y único por contraseña. Django lo genera con un generador criptográfico (`secrets`) al crear o cambiar la contraseña, lo combina con ella antes de calcular el hash y lo guarda en claro junto al resultado. Así dos usuarios con la misma contraseña tienen hashes distintos y las tablas arcoíris precalculadas no sirven. No impide adivinar una contraseña débil: eso lo frena el costo del algoritmo.

**5.6 Almacenamiento de contraseñas en Django**

Django nunca guarda la contraseña: guarda `algoritmo$parámetros$salt$hash` en `auth_user.password`. Al iniciar sesión recalcula el hash con el mismo salt y parámetros y compara en tiempo constante. El primer elemento de `PASSWORD_HASHERS` se usa para guardar y el resto para verificar hashes antiguos, que se actualizan solos en el siguiente login. **PBKDF2** aplica HMAC-SHA256 más de un millón de veces en las versiones actuales de Django, para que cada intento sea lento. **Argon2id** (ganador de la Password Hashing Competition 2015) además exige mucha memoria por intento, lo que encarece los ataques con GPU o ASIC; OWASP lo recomienda como primera opción.

**5.7 Evidencia práctica**

- Configuración de `PASSWORD_HASHERS` en mi proyecto (`backend/buildcorp_core/settings.py`):

```python
PASSWORD_HASHERS = [
    'django.contrib.auth.hashers.Argon2PasswordHasher',
    'django.contrib.auth.hashers.PBKDF2PasswordHasher',
]
```

- Demostración de que la contraseña no queda en texto plano: el usuario de prueba se guarda como `argon2$argon2id$v=19$m=102400,t=2,p=8$<salt>$<hash>` (100 MiB de memoria, 2 pasadas, 8 hilos) y `check_password` lo verifica. *Evidencia 03.*

---

## 6. Actividad 4: API Gateway y protección de la API

**6.1 Tipo de API elegido y justificación**

| Aspecto | HTTP API | REST API |
| --- | --- | --- |
| Características principales | Proxy HTTP/Lambda, CORS, autorizadores JWT, stages | Lo anterior más planes de uso, API keys, validación de requests, transformaciones, caché y WAF |
| Costo y complejidad | Menor costo por millón de solicitudes, menor latencia y configuración simple | Mayor costo y más configuración |
| Opciones de throttling | Tasa y ráfaga por stage y por ruta | Por stage, por método y por cliente mediante planes de uso |

**Elegí:** HTTP API. **Porque:** cubre todo lo que exige la aplicación (proxy hacia Django, CORS y throttling por stage) con menor costo y latencia. Las funciones extra de REST API no eran necesarias; si se requiriera WAF o límites por cliente, se migraría a REST API.

**6.2 Integración con el backend Django**

- Tipo de integración y destino: `HTTP_PROXY`, método `ANY`, hacia `http://ec2-18-234-87-199.compute-1.amazonaws.com:8000/{proxy}`.
- Rutas expuestas: `ANY /{proxy+}` (toda la API: `/api/token/`, `/api/herramientas/`, etc.), con CORS limitado al frontend y a `localhost:5173`.
- URL de invocación: `https://qoktjkpf17.execute-api.us-east-1.amazonaws.com`

*Evidencia: 10, 11*

**6.3 Configuración del límite de solicitudes**

- Tasa configurada: 2 solicitudes por segundo.
- Ráfaga configurada: 5 solicitudes.
- Dónde se configuró: `DefaultRouteSettings` del stage `$default` (`aws apigatewayv2 update-stage ... ThrottlingRateLimit=2,ThrottlingBurstLimit=5`).

*Evidencia: 10*

**6.4 Prueba del comportamiento al superar el límite**

- Cómo se probó: `scripts/probar_rate_limit.sh`, que envía solicitudes simultáneas con `curl` a la URL de API Gateway (no a la EC2) y cuenta los códigos HTTP.
- Cantidad de solicitudes enviadas: 60 a `/api/health/`.
- Resultado: 57 respuestas `200` y 3 respuestas `429 Too Many Requests`.

*Evidencia: 12. Los límites son objetivos de throttling (token bucket distribuido entre nodos de AWS) y no garantizan un rechazo exacto en cada umbral; por eso pasaron más de 5 solicitudes en la ráfaga.*

**6.5 Conceptos de seguridad**

| Concepto | Qué es | Dónde se aplica en mi proyecto |
| --- | --- | --- |
| Autenticación | Verificar quién es el usuario | Login con contraseña Argon2 y JWT; sin token, 401 |
| Autorización | Decidir qué puede hacer un usuario autenticado | `EsAdminParaBorrar` y `EsDuenoOAdmin`; sin permiso, 403 |
| Rate limiting | Limitar cuántas solicitudes se aceptan por unidad de tiempo | API Gateway (2 rps, ráfaga 5) y DRF (60/min anónimo, 300/min usuario); 429 |
| Protección DDoS | Absorber tráfico masivo desde muchas fuentes | AWS Shield Standard, incluido por defecto en API Gateway |

**AWS WAF:** firewall de capa 7 que filtra solicitudes HTTP con reglas (SQL injection, XSS, bots, listas de IP, límites por IP). Se asocia a REST API, CloudFront o ALB. **AWS Shield:** protección DDoS de capas 3 y 4 (SYN flood, amplificación UDP); Standard es gratuito y automático, y Advanced suma protección ampliada y soporte del equipo de respuesta de AWS. No se desplegaron.

---

## 7. Actividad 5: Seguridad de PostgreSQL en Amazon RDS

| Control | Cómo lo implementé | Evidencia N.º |
| --- | --- | --- |
| Base de datos separada de la EC2 backend | Instancia RDS `eva4-db` (`db.t3.micro`, 20 GB, motor `postgres`, base `eva4`) | 05 |
| Conectividad del backend con RDS | `DATABASE_URL` en el `.env` de la EC2 apunta al endpoint de RDS; `migrate` y operaciones CRUD por API Gateway | 06, 11, 18 |
| Security Group: puerto 5432 restringido | `eva4-sg-rds` permite TCP 5432 **solo** desde el SG `eva4-sg-backend` (`sg-011831493864fc44b`), por referencia de grupo y no por CIDR; `PubliclyAccessible: false` | 05 |
| Cifrado en reposo (activado al crear la instancia) | `--storage-encrypted` con clave KMS; `Encrypted: true` | 05, 14 |
| Protección del tráfico con TLS | `DB_SSLMODE=require` en Django; `pg_stat_ssl` devuelve `True` | 06 |
| Gestión segura de credenciales | Contraseña maestra solo en el `.env` del servidor (fuera de Git); el script de despliegue la exige como variable sin valor por defecto | 05 |

**Explicación de TLS en el tráfico hacia RDS:** con `sslmode=require`, psycopg2 rechaza conectarse si el servidor no negocia TLS, así que usuario, contraseña y datos viajan cifrados entre la EC2 y RDS. `require` cifra pero no verifica el certificado; el nivel más estricto sería `verify-full` con el bundle de certificados de RDS, que además valida la identidad del servidor.

**Nota sobre cifrado:** la instancia se creó cifrada desde el inicio. El cifrado de una instancia RDS existente no se puede activar después: habría que tomar un snapshot, copiarlo con cifrado y restaurar una instancia nueva desde esa copia.

---

## 8. Actividad 6: Seguridad del bucket S3

| Control | Cómo lo implementé | Evidencia N.º |
| --- | --- | --- |
| Bucket para recursos o archivos de la app | `eva4-buildcorp-743830559364-us-east-1` (archivos subidos bajo `media/`) | 07 |
| Cifrado en reposo (SSE-S3 o SSE-KMS) | SSE-S3 (`AES256`) como cifrado por defecto del bucket | 07 |
| Permisos mediante IAM o política de bucket | La EC2 backend usa el rol `LabInstanceProfile`; `boto3` y `django-storages` toman credenciales temporales del rol, sin claves en el código | 08 |
| Block Public Access | Las cuatro opciones en `true`; `AWS_DEFAULT_ACL = None` | 07 |
| URL prefirmadas | `AWS_QUERYSTRING_AUTH = True` y `AWS_QUERYSTRING_EXPIRE = 300`: cada archivo se entrega con firma SigV4 válida por 300 s | 08 |
| Archivo almacenado y acceso desde la aplicación | `pruebas/verificacion_eva4.txt` subido desde la EC2 y descargado con URL prefirmada | 08 |

**Distribución de archivos públicos (CSS, imágenes):** los archivos de interfaz no salen del bucket. El CSS y el JavaScript de React se compilan con `npm run build` y los sirve Nginx en la EC2 frontend; los estáticos de Django los sirve la EC2 backend tras `collectstatic`. El bucket queda completamente privado y solo guarda archivos subidos, que se entregan por URL prefirmada.

**Diferencia entre cifrado, control de acceso y versionado**

| Concepto | Qué protege | Ejemplo en mi proyecto |
| --- | --- | --- |
| Cifrado | La confidencialidad de los datos guardados en disco | SSE-S3 AES-256 en todos los objetos |
| Control de acceso | Quién puede leer o escribir | Block Public Access, rol IAM de la EC2 y URL prefirmada de 300 s |
| Versionado | La recuperación ante sobrescritura o borrado | `Versioning: Enabled`: se conservan versiones anteriores |

---

## 9. Actividad 7: Monitoreo con Amazon CloudWatch

**9.1 Métricas de la instancia EC2**

- Instancia monitoreada: `i-03489c5295f08c420` (eva4-backend).
- Métricas identificadas: `CPUUtilization`, consultada con `get-metric-statistics` (promedios cada 5 minutos, entre 0,19 % y 9,01 % en la medición). El namespace `AWS/EC2` ofrece además `NetworkIn`, `NetworkOut`, `EBSReadOps`, `EBSWriteOps` y `StatusCheckFailed`, listadas con `list-metrics`.

*Evidencia: 13*

**9.2 Alarma configurada**

| Campo | Valor |
| --- | --- |
| Nombre de la alarma | `eva4-cpu-alta` |
| Métrica | `AWS/EC2 CPUUtilization` (promedio) de `i-03489c5295f08c420` |
| Umbral | Mayor a 70 % |
| Período y evaluaciones | 300 s, 2 períodos consecutivos (10 minutos) |
| Acción (notificación SNS) | Tópico `eva4-alertas`, suscripción por correo electrónico |

*Evidencia: 13*

**9.3 Diferencia entre métricas, logs y alarmas**

| Concepto | Qué es | Ejemplo |
| --- | --- | --- |
| Métricas | Series numéricas en el tiempo | `CPUUtilization` de la EC2 backend |
| Logs | Registros de texto de eventos | Logs de Gunicorn (`journalctl -u buildcorp`) y de Nginx |
| Alarmas | Reglas sobre una métrica que cambian de estado (OK, ALARM, INSUFFICIENT_DATA) y ejecutan acciones | `eva4-cpu-alta` notifica por SNS |

---

## 10. Actividad 8: Respaldos y recuperación

**10.1 Respaldos automáticos de RDS**

- Período de retención: 7 días (`--backup-retention-period 7`).
- Ventana de respaldo: 07:15–07:45 UTC.

*Evidencia: 05, 14*

**10.2 Snapshot manual**

- Identificador del snapshot: `eva4-snapshot-manual-202611261444` (cifrado con la clave KMS de la instancia).
- Fecha de creación: 26-11-2026, 14:44.
- Además existe el snapshot automático `rds:eva4-db-2026-11-26-14-28`, también cifrado.

*Evidencia: 14*

**10.3 Snapshot vs respaldo automático**

| Aspecto | Respaldo automático | Snapshot manual |
| --- | --- | --- |
| Quién lo inicia | AWS, diariamente en la ventana configurada | El administrador, cuando lo necesita (por ejemplo, antes de una migración) |
| Retención | Según el período configurado (7 días); se elimina con la instancia salvo snapshot final | Hasta que se borra explícitamente |
| Recuperación a un punto en el tiempo | Sí (PITR), combinando el respaldo diario con los logs de transacciones | No; restaura el estado exacto del momento del snapshot |

**10.4 Alternativas de recuperación**

1. **Recuperación a un punto en el tiempo (PITR):** crea una instancia nueva con el estado de cualquier segundo dentro de los últimos 7 días; útil tras un borrado accidental.
2. **Restaurar desde un snapshot** (manual o automático): crea una instancia nueva con el estado del snapshot.
3. **Copiar un snapshot** a otra región o cuenta para recuperación ante desastres.

En todos los casos se obtiene una instancia nueva con otro endpoint: hay que actualizar `DATABASE_URL` en el backend y asignarle el Security Group `eva4-sg-rds`.

**10.5 Respaldo o mantenimiento cada siete horas**

RDS no tiene un parámetro nativo para respaldar cada 7 horas: su respaldo automático es diario. La propuesta es una regla de **Amazon EventBridge Scheduler** con expresión `rate(7 hours)` que invoca una **AWS Lambda** con permiso `rds:CreateDBSnapshot` (y `rds:DeleteDBSnapshot` para borrar los snapshots más antiguos que el período deseado). La Lambda llama `boto3.client('rds').create_db_snapshot(DBInstanceIdentifier='eva4-db', DBSnapshotIdentifier='eva4-7h-<fecha-hora>')` y puede publicar el resultado en SNS `eva4-alertas`. Esto complementa el respaldo nativo y el PITR, no los reemplaza. No se implementó (es una ampliación opcional).

---

## 11. Uso de inteligencia artificial

| N.º | Herramienta de IA usada | Recomendación recibida | Documentación oficial consultada (enlace) | ¿Aplicada o descartada? | Justificación |
| --- | --- | --- | --- | --- | --- |
| 1 | Claude (Anthropic) | Usar `Argon2PasswordHasher` como primer hasher, con PBKDF2 de respaldo | [Django: Using Argon2](https://docs.djangoproject.com/en/stable/topics/auth/passwords/#using-argon2-with-django) · [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) | Aplicada | Django lo soporta con `argon2-cffi` y OWASP recomienda Argon2id. Verificado con la evidencia 03. |
| 2 | Claude (Anthropic) | RDS sin acceso público, cifrada, con SG por referencia y `sslmode=require` | [RDS SSL/TLS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html) · [RDS Encryption](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html) | Aplicada | La documentación de AWS confirma KMS en reposo, aislamiento por SG y TLS en tránsito. Verificado con las evidencias 05 y 06. |
| 3 | Claude (Anthropic) | `CORS_ALLOW_ALL_ORIGINS = True` para evitar errores al cambiar la IP del frontend | [OWASP CORS](https://owasp.org/www-community/attacks/CORS_OriginHeaderScrutiny) | Descartada | Abrir CORS a cualquier origen es una mala práctica; se usa `CORS_ALLOWED_ORIGINS` con el frontend y `localhost:5173`. |

**Otros usos de la IA en el proyecto:** apoyo para generar scripts de AWS CLI (CloudShell), configurar DRF y JWT, redactar la documentación, diagnosticar la alerta HSTS de ZAP y ampliar los módulos operativos (panel, despacho con firma, devoluciones, mantenimiento, auditoría). Cada cambio se verificó con los tests automatizados (35 OK), pruebas de punta a punta en navegador, salidas reales de `aws ... describe-*` guardadas en `evidence/` y pruebas HTTP contra la API desplegada. El detalle está en `docs/uso-de-ia.md`.

---

## 12. Restricciones de AWS Academy y sustituciones

No fue necesario sustituir ningún servicio obligatorio. Limitaciones del laboratorio que se resolvieron sin sustituir:

| Servicio o función | Restricción encontrada | Alternativa usada | Aprobada por el docente (fecha) |
| --- | --- | --- | --- |
| IAM | No se pueden crear roles propios | Rol existente `LabInstanceProfile` / `LabRole` para el acceso de la EC2 a S3 | No requiere aprobación (no cambia el servicio) |
| EC2 | Al reiniciar el laboratorio cambian las IP públicas | `scripts/aws_cloudshell_reactivar_y_fix_hsts.sh` actualiza la integración y el CORS de API Gateway y el `.env` del backend | No requiere aprobación |
| Credenciales de RDS | Sin uso de Secrets Manager con rotación | Contraseña solo en el `.env` del servidor, fuera del repositorio | No requiere aprobación |

---

## 13. Conclusiones

**13.1 Resultados logrados**

Quedó funcionando una API REST con 8 recursos CRUD, JWT y permisos por recurso, consumida por un frontend React. El despliegue separa frontend, backend, base de datos y archivos en EC2, RDS y S3, con API Gateway aplicando throttling comprobado (429). RDS y S3 están cifrados y sin acceso público, las contraseñas usan Argon2id, CloudWatch tiene una alarma con SNS y RDS tiene respaldos automáticos y un snapshot manual. SonarQube y ZAP detectaron problemas reales que se corrigieron.

**13.2 Dificultades y cómo las resolví**

1. **SAST y DAST bloqueados por falta de Docker:** SonarQube y ZAP se ejecutan en contenedores y el equipo no tenía Docker. Se instaló Docker, se levantó SonarQube Community y se ejecutaron ambos análisis sobre el proyecto propio.
2. **HSTS detrás de API Gateway:** ZAP marcó la falta de HSTS aunque Django tenía la configuración. La causa era que Django recibe HTTP desde el gateway y su `SecurityMiddleware` solo envía HSTS en peticiones HTTPS; activar `SECURE_SSL_REDIRECT` habría generado un bucle de redirecciones. Se resolvió con un middleware propio y la variable `BEHIND_HTTPS_PROXY`.
3. **IP cambiantes en AWS Academy:** al reiniciar el laboratorio cambian las IP públicas de las EC2, lo que rompe la integración de API Gateway y el CORS. Se automatizó la reactivación con un script de CloudShell.

**13.3 Mejoras futuras**

- Servir Bootstrap localmente y usar *nonces* en la CSP para eliminar `unsafe-inline`.
- Cifrar también el tramo API Gateway → EC2 (Nginx con certificado o VPC Link) y restringir el puerto 8000 del backend.
- `sslmode=verify-full` con el bundle de certificados de RDS.
- Guardar el JWT en cookie `HttpOnly` en vez de `localStorage`.
- Implementar el snapshot cada 7 horas con EventBridge Scheduler y Lambda, y migrar a REST API con WAF.

---

## Anexo A: Índice de evidencias

| N.º | Descripción | Qué muestra | Actividad | Ubicación (archivo o enlace) |
| --- | --- | --- | --- | --- |
| 01 | Pruebas API y JWT | Health público, 401 sin token, login JWT y 200 con token | 1 | `evidence/01-api-crud/curl_endpoints.txt` |
| 02 | Tests automatizados | CRUD, 401, 403, validación 400 y Argon2 | 1 | `evidence/01-api-crud/tests_api.txt` |
| 03 | Hash de contraseñas | `PASSWORD_HASHERS` y contraseña guardada como `argon2$...` | 3 | `evidence/02-passwords/demo_password_hash.txt` |
| 04 | Persistencia (local) | Creación por API y consulta a la BD en el entorno local | 1 | `evidence/03-frontend-persistencia/verificar_persistencia.txt` |
| 05 | RDS y Security Group | Cifrada, no pública, retención 7 días, 5432 solo desde el SG backend | 5 | `evidence/04-rds/rds_y_sg.txt` |
| 06 | TLS a RDS | `pg_stat_ssl` = `True` | 5 | `evidence/04-rds/rds_tls_check.txt` |
| 07 | S3 seguro | Block Public Access, AES256, versionado | 6 | `evidence/05-s3/s3_config.txt` |
| 08 | S3 con rol y URL prefirmada | Carga con rol de EC2 y URL de 300 s | 6 | `evidence/05-s3/s3_presigned_check.txt` |
| 09 | EC2 | Instancias frontend y backend con ID y DNS | 1, 5 | `evidence/06-ec2/ec2_instances.txt` |
| 10 | API Gateway | Stage con 2 rps y ráfaga 5 | 4 | `evidence/07-api-gateway/apigw_stage.txt` |
| 11 | Operación E2E por gateway | Login, creación y listado por API Gateway | 1, 4 | `evidence/07-api-gateway/apigw_operacion_e2e.txt` |
| 12 | Rate limit | 60 solicitudes: 57 × 200 y 3 × 429 | 4 | `evidence/07-api-gateway/rate_limit_test.txt` |
| 13 | CloudWatch y SNS | Métrica CPU, alarma `eva4-cpu-alta`, tópico SNS | 7 | `evidence/09-cloudwatch/cloudwatch_metrics_y_alarma.txt` |
| 14 | Respaldos RDS | Retención 7 días, snapshot automático y manual cifrados | 8 | `evidence/10-respaldos/rds_snapshots.txt` |
| 15 | SAST SonarQube | Antes 12 vulnerabilidades, después 0; *Quality gate Passed*; 3 avisos Low `S1313` justificados; tests OK | 2 | `evidence/08-sast-dast/sonarqube_antes.txt`, `sonarqube_despues.txt`, `sonarqube_captura_1.png`, `sonarqube_captura_2.png` |
| 16 | DAST OWASP ZAP | Baseline sobre la URL propia: 0 altas, 4 medias, 6 bajas | 2 | `evidence/08-sast-dast/zap-reporte.html` |
| 17 | Corrección HSTS | HSTS y cookie `Secure` en local y en AWS; reescaneo ZAP 0 altas, 4 medias, 4 bajas; 23 tests OK | 2 | `evidence/08-sast-dast/verificacion_local_hsts.txt`, `zap-reporte-despues.html`, `zap_reescaneo_resumen.txt` |
| 18 | Persistencia en RDS | `EV4-RDS-018` creada por API Gateway y consultada en RDS con TLS activo | 1 | `evidence/03-frontend-persistencia/crear_herramienta_api_gateway.txt`, `verificar_persistencia_rds.txt` |
| 19 | Capturas de consola AWS | RDS cifrada, SG 5432 solo desde el backend, S3 con Block Public Access y versionado | 5, 6 | `evidence/11-capturas-consola/` |

---

## Anexo B: Lista de verificación de entrega

| Entregable | Contenido mínimo | Listo |
| --- | --- | --- |
| Código fuente | Repositorio con backend, frontend y README | Sí |
| Informe técnico | Arquitectura, configuraciones, seguridad y decisiones (capturas) | Sí (este informe y `docs/`) |
| Evidencias AWS | EC2, RDS, S3, API Gateway y CloudWatch | Sí (05–14) |
| Informe SAST/DAST | Resultados de SonarQube y OWASP ZAP | Sí (`docs/informe-sast-dast.md`, 15–17) |
| Evidencias de API | Pruebas HTTP, JWT, JSON y CRUD | Sí (01, 02, 11) |
| Evidencias de respaldo | Configuración RDS y snapshot o justificación de restricción | Sí (14) |
| Uso de IA | Recomendaciones obtenidas, validación y aplicación | Sí (sección 11, `docs/uso-de-ia.md`) |
