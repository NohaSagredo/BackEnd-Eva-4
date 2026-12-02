# HUMAN_TASKS.md — Tareas que requieren acción del usuario

## Pendientes actuales
0. **Evidencia 18:** crea una herramienta desde el frontend (`http://98.81.246.17`) y luego, en CloudShell, `bash aws_cloudshell_verificar_rds.sh | tee verificar_persistencia_rds.txt`. Copia ese archivo a `evidence/03-frontend-persistencia/`. Este mismo script sirve en la demo para mostrar el dato en RDS.
   - Si el laboratorio se vuelve a detener antes de la defensa, ejecuta otra vez `bash aws_cloudshell_reactivar_y_fix_hsts.sh` en CloudShell (actualiza IP, API Gateway, CORS y la regla SSH de CloudShell). La corrección HSTS ya quedó desplegada y reescaneada el 02-12-2026.
1. **Capturas de SonarQube y OWASP ZAP:** los análisis ya están hechos (evidencias 15 y 16). Si quieres respaldo visual, toma una captura del panel del proyecto `buildcorp-eva4` en SonarQube y de la portada de `evidence/08-sast-dast/zap-reporte.html`.
2. **Capturas de pantalla de la consola web de AWS (para respaldo en la defensa):**
   - RDS `eva4-db` (mostrando `Encrypted: Yes`, `Publicly accessible: No`, `Backup retention: 7 days`).
   - Security Group `sg-rds` (regla de entrada puerto `5432` apuntando a `sg-backend`).
   - Bucket S3 (Block Public Access activado, cifrado AES256, versionado).
3. **Confirmar correo de suscripción SNS:** revisa el correo de suscripción de `eva4-alertas` y confirma el enlace de AWS.
4. **Publicar el repositorio:** los datos de `INFORME.md` ya están completos y el repositorio local tiene su primer commit. Falta crearlo en GitHub: `gh repo create NohaSagredo/BackEnd-Eva-4 --public --source . --remote origin --push` (el enlace ya figura en la sección 1.5 del informe). Cuando generes la evidencia 18, cámbiala de "Pendiente" a generada en `docs/indice-evidencias.md`.
