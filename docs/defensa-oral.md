# Defensa oral — respuestas breves

## O1. ¿Cuál es la diferencia entre SAST y DAST?

SAST analiza el código fuente antes o durante el desarrollo; en este proyecto SonarQube analizó `backend/` y encontró 12 vistas sin métodos HTTP declarados (`S3752`), corregidas con `@require_GET`. DAST observa la aplicación funcionando; ZAP Baseline revisó la URL propia de API Gateway y detectó, entre otras, la falta de HSTS. SAST puede detectar patrones peligrosos aunque una ruta no se ejecute; DAST valida la configuración real, como cabeceras. Ninguno reemplaza al otro.

## O2. ¿Cómo se guardan las contraseñas?

No se cifran para recuperarlas: se aplican funciones de hash adaptativas. Django guarda el algoritmo, parámetros, salt y hash, no el texto original. BuildCorp usa Argon2 primero y PBKDF2 como respaldo. El salt es aleatorio y único por contraseña: evita tablas arcoíris y que dos claves iguales generen el mismo valor. MD5 y SHA-1 están rotos; SHA-2/3 son seguros para integridad, pero demasiado rápidos para guardar contraseñas sin una función adaptativa.

## O3. ¿Qué diferencia hay entre autenticación, autorización y rate limiting?

Autenticación responde quién eres: en BuildCorp, usuario y contraseña generan JWT. Autorización responde qué puedes hacer: préstamos ajenos devuelven 403 y borrar es solo para administradores. Rate limiting controla cuántas peticiones se aceptan; API Gateway usa 2 solicitudes por segundo y ráfaga 5, devolviendo 429 ante exceso. No reemplaza WAF ni Shield: WAF filtra ataques HTTP de capa 7 y Shield protege contra DDoS de red.

## O4. ¿Por qué HTTP API y no REST API?

Elegí HTTP API porque para este alcance es más simple, de menor costo y latencia, y admite CORS, proxy HTTP y throttling por stage. REST API aporta funciones extra como planes de uso y API Keys, que no necesitaba la aplicación. La decisión y la evidencia de throttling están en `docs/decisiones.md` y evidencia 10.

## O5. ¿Cómo proteges RDS y S3?

RDS está cifrada en reposo, sin acceso público y su grupo de seguridad acepta PostgreSQL solo desde la EC2 backend. Además Django exige TLS y se comprobó con `pg_stat_ssl`. S3 separa tres conceptos: AES256 cifra datos en reposo; Block Public Access e IAM controlan quién accede; versionado permite recuperar versiones anteriores. Los archivos privados se descargan con URL prefirmada temporal.

## O6. ¿Qué diferencia hay entre snapshot y respaldo automático?

El respaldo automático de RDS se mantiene siete días y permite recuperación a un punto en el tiempo usando logs de transacciones. Un snapshot manual se crea antes de un cambio importante y permanece hasta eliminarlo. En el proyecto hay ambos y están cifrados. Para una política cada siete horas, RDS no tiene un parámetro nativo: se usaría EventBridge Scheduler más Lambda.

## Mini quiz

1. ¿Por qué un token JWT no reemplaza la autorización por recurso?
2. ¿Qué significa una respuesta 401 y qué significa 403?
3. ¿Qué evita un salt y qué no evita?
4. ¿Por qué Block Public Access no es lo mismo que cifrado de S3?
5. ¿Por qué el throttling no garantiza exactamente cinco solicitudes aceptadas?

Responde una pregunta, compara tu respuesta con esta guía y luego continúa con la siguiente.
