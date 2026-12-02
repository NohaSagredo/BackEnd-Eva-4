# Decisiones Técnicas y Arquitectura — Evaluación 4

## 1. Reutilización de BuildCorp (Evaluación 3)
- **Decisión:** Reutilizar el dominio `gestion_activos` de BuildCorp (Obra, Contratista, CategoriaHerramienta, Herramienta, PrestamoHerramienta, ItemPrestamo, DevolucionActa, MantenimientoPreventivo, AlertaMorosidad).
- **Justificación:** Cumple ampliamente el mínimo de 4 entidades relacionadas con ForeignKey/OneToOne y lógica de negocio real (bloqueo por morosidad, registro de horas y mantenimientos).

## 2. Autenticación, Contraseñas y Permisos
- **JWT (`djangorestframework-simplejwt`):** Endpoints `/api/token/` y `/api/token/refresh/`, con expiración de `access` en 60 minutos y `refresh` en 1 día.
- **Argon2 (`Argon2PasswordHasher`):** Configurado como primer hasher en `PASSWORD_HASHERS` porque es el ganador de la Password Hashing Competition y resiste ataques por GPU/ASIC gracias a su costo en memoria (`memory-hard`), con `PBKDF2PasswordHasher` como respaldo.
- **Autorización por recurso:** Todos los endpoints de negocio exigen `IsAuthenticated`. Solo administradores (`is_staff`) pueden eliminar registros (`EsAdminParaBorrar`), y en préstamos cada operador solo ve y edita los propios (`EsDuenoOAdmin`), devolviendo `403 Forbidden` si intenta acceder a un préstamo ajeno.

## 3. Base de Datos y Transporte Seguro
- **RDS PostgreSQL cifrada (`--storage-encrypted`, `--no-publicly-accessible`):** El cifrado en reposo protege los snapshots y discos ante acceso físico, y la ausencia de IP pública junto al Security Group `sg-rds` (puerto 5432 abierto únicamente desde `sg-backend`) aísla la base de datos de Internet.
- **TLS (`sslmode=require`):** Garantiza cifrado en tránsito entre Django (EC2 backend) y PostgreSQL (RDS).

## 4. Almacenamiento S3: Cifrado vs Control de Acceso vs Versionado
- **Cifrado (SSE-S3 / AES256):** Protege los datos almacenados en disco dentro de S3.
- **Control de acceso (Block Public Access + IAM Role `LabInstanceProfile` + URLs prefirmadas):** Define *quién* puede leer o escribir objetos. Bloqueamos todo acceso público y entregamos archivos privados mediante URLs prefirmadas de expiración corta (300 s), sin guardar claves IAM en el código.
- **Versionado (`Versioning: Enabled`):** Conserva versiones anteriores de cada objeto para recuperarse ante sobrescrituras o eliminaciones accidentales.

## 5. API Gateway: HTTP API vs REST API
- **Decisión:** Usar **HTTP API (`apigatewayv2`)** con integración `HTTP_PROXY` (`ANY /{proxy+}`) hacia la EC2 backend (`http://ec2-18-234-87-199.compute-1.amazonaws.com:8000/{proxy}`).
- **Justificación:** HTTP API es más económica, tiene menor latencia y permite configurar CORS y throttling por stage (`ThrottlingRateLimit=2`, `ThrottlingBurstLimit=5`). REST API ofrece planes de uso, API Keys y WAF nativo, que no eran necesarios para este alcance.
- **Nota sobre throttling:** Los límites configurados son *objetivos de throttling* (algoritmo Token Bucket distribuido); en ráfagas rápidas pueden pasar algunas solicitudes antes de recibir `429 Too Many Requests` (observado: 57 respuestas `200` y 3 respuestas `429` en 60 solicitudes simultáneas).

## 6. Autenticación vs Autorización vs Rate Limiting vs Protección DDoS (WAF y Shield)
- **Autenticación (¿Quién eres?):** Verificación de identidad mediante usuario/contraseña (Argon2) y emisión de token JWT (`/api/token/`).
- **Autorización (¿Qué puedes hacer?):** Control de permisos una vez autenticado (`EsAdminParaBorrar`, `EsDuenoOAdmin`).
- **Rate Limiting / Throttling:** Limita la tasa de peticiones por segundo para proteger la disponibilidad y evitar abuso (ej. API Gateway devolviendo `429`).
- **Protección DDoS:** Defensa ante ataques distribuidos masivos que buscan saturar la red o aplicación.
- **AWS Shield:** Servicio gestionado contra ataques DDoS de capa 3/4 (SYN floods, amplificación UDP). Shield Standard viene activo sin costo en servicios como API Gateway/CloudFront.
- **AWS WAF (Web Application Firewall):** Firewall de capa 7 (HTTP/HTTPS) que filtra tráfico malicioso como SQL Injection, XSS, bots o IPs bloqueadas.

## 7. HSTS y cookies Secure detrás de API Gateway (corrección DAST)
- **Problema (ZAP 10035 y 10011):** las respuestas por API Gateway no incluían `Strict-Transport-Security` y la cookie `csrftoken` no tenía flag `Secure`.
- **Causa:** API Gateway termina TLS y llama a Gunicorn por HTTP. Para Django `request.is_secure()` es `False`, así que su `SecurityMiddleware` no envía HSTS, y `SECURE_SSL_REDIRECT=True` provocaría un bucle de redirecciones.
- **Decisión:** variable `BEHIND_HTTPS_PROXY=True` en el `.env` de AWS. `SecurityHeadersMiddleware` agrega `Strict-Transport-Security: max-age=31536000` y `settings.py` activa `SESSION_COOKIE_SECURE` y `CSRF_COOKIE_SECURE`, sin redirección. Sin `includeSubDomains` ni `preload`, porque el dominio `execute-api.amazonaws.com` no es propio.
- **Verificación:** 3 tests en `tests_api.py` (23/23 OK) y Gunicorn local (evidencia 17).
