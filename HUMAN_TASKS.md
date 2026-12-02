# HUMAN_TASKS.md — Tareas que requieren acción del usuario

## Pendientes actuales
0. **Antes de la defensa: reactivar AWS y desplegar la corrección HSTS** (el 02-12-2026 el laboratorio estaba detenido y API Gateway respondía 503):
   - Inicia el laboratorio en AWS Academy y abre CloudShell.
   - Sube `eva4-key.pem`, `eva4-fix-hsts.tar.gz` (raíz del proyecto) y `scripts/aws_cloudshell_reactivar_y_fix_hsts.sh`.
   - Ejecuta `chmod 400 eva4-key.pem && bash aws_cloudshell_reactivar_y_fix_hsts.sh`. Al final debe mostrar `Strict-Transport-Security`.
   - Crea una herramienta desde el frontend y luego, en CloudShell, `bash aws_cloudshell_verificar_rds.sh | tee verificar_persistencia_rds.txt`. Copia ese archivo a `evidence/03-frontend-persistencia/` (evidencia 18). Este mismo script sirve en la demo para mostrar el dato en RDS.
   - En tu equipo: `./scripts/zap_reescaneo.sh` (genera `zap-reporte-despues.html`). Si la IP del frontend cambió, actualiza `docs/recursos-aws.md`.
1. **Capturas de SonarQube y OWASP ZAP:** los análisis ya están hechos (evidencias 15 y 16). Si quieres respaldo visual, toma una captura del panel del proyecto `buildcorp-eva4` en SonarQube y de la portada de `evidence/08-sast-dast/zap-reporte.html`.
2. **Capturas de pantalla de la consola web de AWS (para respaldo en la defensa):**
   - RDS `eva4-db` (mostrando `Encrypted: Yes`, `Publicly accessible: No`, `Backup retention: 7 days`).
   - Security Group `sg-rds` (regla de entrada puerto `5432` apuntando a `sg-backend`).
   - Bucket S3 (Block Public Access activado, cifrado AES256, versionado).
3. **Confirmar correo de suscripción SNS:** revisa el correo de suscripción de `eva4-alertas` y confirma el enlace de AWS.
4. **Completar los datos personales de `INFORME.md`:** el informe ya está redactado completo; solo quedan entre corchetes la escuela/área, tu nombre, el docente, la fecha, el enlace del repositorio de esta evaluación (el de `../Enlace a repositorio.txt` es el de la Evaluación 3) y el nombre de la herramienta de IA en la sección 11. Cuando generes la evidencia 18, cámbiala de "Pendiente" a generada en `docs/indice-evidencias.md`.
