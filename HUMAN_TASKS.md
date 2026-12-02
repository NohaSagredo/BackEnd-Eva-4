# HUMAN_TASKS.md — Tareas que requieren acción del usuario

## Pendientes actuales
0. **Demo en la defensa:** evidencia 18 ya generada (02-12-2026). En la demo, crea una herramienta desde el frontend y muestra el dato con `bash aws_cloudshell_verificar_rds.sh` en CloudShell. Usuario de demostración: `demo_eva4` (o registra uno nuevo en la pestaña de registro).
   - Si el laboratorio se vuelve a detener antes de la defensa, ejecuta otra vez `bash aws_cloudshell_reactivar_y_fix_hsts.sh` en CloudShell (actualiza IP, API Gateway, CORS y la regla SSH de CloudShell). La corrección HSTS ya quedó desplegada y reescaneada el 02-12-2026.
1. **Capturas de SonarQube:** hechas el 02-12-2026 (`evidence/08-sast-dast/sonarqube_captura_1.png` y `_2.png`). Para ZAP basta abrir `evidence/08-sast-dast/zap-reporte-despues.html` en la defensa.
2. **Capturas de la consola de AWS:** hechas el 02-12-2026 (evidencia 19, `evidence/11-capturas-consola/`): RDS cifrada, `eva4-sg-rds` con 5432 solo desde el backend, S3 con Block Public Access y versionado.
3. **Suscripción SNS:** confirmada por correo el 02-12-2026 (`eva4-alertas`).
4. **Repositorio:** publicado en https://github.com/NohaSagredo/BackEnd-Eva-4 (02-12-2026).
