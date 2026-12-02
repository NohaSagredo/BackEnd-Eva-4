# Índice de evidencias

| N.º | Evidencia | Archivo | Qué demuestra |
| --- | --- | --- | --- |
| 01 | Pruebas API y JWT | `evidence/01-api-crud/curl_endpoints.txt` | Health público, 401 sin token, login JWT y 200 con token. |
| 02 | Tests automatizados | `evidence/01-api-crud/tests_api.txt` | Cinco tests: CRUD, 401, 403, validación 400 y Argon2. |
| 03 | Hash de contraseñas | `evidence/02-passwords/demo_password_hash.txt` | `Argon2PasswordHasher` y contraseña almacenada como `argon2$...`. |
| 04 | Persistencia | `evidence/03-frontend-persistencia/verificar_persistencia.txt` | Creación por API con JWT y consulta posterior a la base de datos (ejecutado en entorno local). La persistencia en RDS se acredita con las evidencias 11 y 18. |
| 05 | RDS y Security Group | `evidence/04-rds/rds_y_sg.txt` | RDS cifrada, no pública, retención 7 días y 5432 solo desde el SG backend. |
| 06 | TLS a RDS | `evidence/04-rds/rds_tls_check.txt` | Consulta `pg_stat_ssl` devuelve `True`. |
| 07 | S3 seguro | `evidence/05-s3/s3_config.txt` | Block Public Access, SSE-S3 AES256 y versionado habilitados. |
| 08 | S3 con rol y URL prefirmada | `evidence/05-s3/s3_presigned_check.txt` | Carga mediante rol de EC2 y URL temporal de 300 segundos. |
| 09 | EC2 | `evidence/06-ec2/ec2_instances.txt` | Instancias frontend y backend activas con ID y DNS. |
| 10 | API Gateway | `evidence/07-api-gateway/apigw_stage.txt` | Stage HTTP API con tasa 2 rps y ráfaga 5. |
| 11 | Operación E2E por gateway | `evidence/07-api-gateway/apigw_operacion_e2e.txt` | Login, creación y listado pasando por API Gateway. |
| 12 | Rate limit | `evidence/07-api-gateway/rate_limit_test.txt` | Solicitudes a API Gateway con respuestas 429. |
| 13 | CloudWatch, SNS y alarma | `evidence/09-cloudwatch/cloudwatch_metrics_y_alarma.txt` | CPU, tópico SNS y alarma de CPU > 70 %. |
| 14 | Respaldos RDS | `evidence/10-respaldos/rds_snapshots.txt` | Retención de 7 días, respaldo automático y snapshot manual cifrado. |
| 15 | SAST SonarQube | `evidence/08-sast-dast/sonarqube_antes.txt`, `sonarqube_despues.txt`, `tests_despues_correccion.txt`, `sonarqube_captura_1.png`, `sonarqube_captura_2.png` | Antes: 12 vulnerabilidades `python:S3752`. Corrección con `@require_GET`; después: 0 vulnerabilidades, 3 *code smells* justificados y 20 tests OK. |
| 16 | DAST OWASP ZAP | `evidence/08-sast-dast/zap-reporte.html`, `zap-reporte.json`, `zap.yaml` | Baseline pasivo sobre la URL propia de API Gateway: 0 alertas altas, 4 medias, 6 bajas; alerta HSTS analizada en `docs/informe-sast-dast.md`. |
| 17 | Corrección HSTS y cookie Secure | `evidence/08-sast-dast/verificacion_local_hsts.txt`, `zap-reporte-despues.html`, `zap-reporte-despues.json`, `zap_reescaneo_resumen.txt` | Verificación local (23 tests OK) y despliegue en AWS: cabecera HSTS y `csrftoken; Secure` por API Gateway. Reescaneo ZAP: 0 altas, 4 medias, 4 bajas; las alertas 10035 y 10011 ya no aparecen. |
| 18 | Persistencia en RDS | `evidence/03-frontend-persistencia/crear_herramienta_api_gateway.txt`, `verificar_persistencia_rds.txt` | Herramienta `EV4-RDS-018` creada por API Gateway con JWT (HTTP 201) y consultada desde la EC2 backend en RDS (`eva4-db...rds.amazonaws.com`, PostgreSQL 18.3, TLS activo: True). Script: `scripts/aws_cloudshell_verificar_rds.sh`. |
| 19 | Capturas de la consola AWS | `evidence/11-capturas-consola/rds_eva4-db.png`, `sg_rds.png`, `s3_permissions.png`, `s3_properties.png` | RDS `eva4-db` disponible, PostgreSQL 18.3, cifrado *Enabled* con KMS `aws/rds`; `eva4-sg-rds` con una sola regla de entrada TCP 5432 desde `sg-011831493864fc44b` (backend); bucket S3 con *Block all public access: On* y versionado *Enabled*. Respaldo visual de las evidencias 05, 07 y 08. |

Las evidencias 01 a 19 están generadas. El análisis de los resultados SAST/DAST está en [informe-sast-dast.md](informe-sast-dast.md).
