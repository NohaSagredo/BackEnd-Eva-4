# Guion de demo (5 minutos)

## Preparación previa

1. Abrir el frontend desplegado y tener una sesión de usuario disponible.
2. Tener abiertas las carpetas `evidence/`, la consola AWS y Swagger (`/api/docs/`) como respaldo.
3. No mostrar contraseñas, tokens completos ni archivos `.env`.

## 0:00–1:00 — Demostración funcional

1. Iniciar sesión en React y explicar que recibe un JWT.
2. Abrir Herramientas, crear una categoría y una herramienta con código inventario único.
3. Mostrar que aparece de inmediato en el listado. Si hay tiempo, editarla.
4. En Swagger o una terminal, llamar `GET /api/herramientas/` con el token y mostrar JSON.
5. En CloudShell, ejecutar `bash aws_cloudshell_verificar_rds.sh`: la herramienta recién creada aparece consultada desde la EC2 backend contra RDS, con TLS activo (evidencia 18).

## 1:00–2:30 — Arquitectura y seguridad AWS

1. Mostrar el diagrama de [informe-tecnico.md](informe-tecnico.md).
2. RDS: cifrada, no pública, 5432 solo desde el SG backend; mostrar evidencias 05 y 06 (TLS).
3. S3: privado, AES256, versionado y URL prefirmada; mostrar evidencias 07 y 08.
4. API Gateway: HTTP API delante del backend; mostrar evidencia 10 y explicar 2 rps / ráfaga 5.

## 2:30–3:00 — Rate limit, monitoreo y respaldos

1. Mostrar evidencia 12: prueba a la URL de API Gateway con respuestas 429.
2. Mostrar evidencia 13: métrica CPU y alarma SNS.
3. Mostrar evidencia 14: retención automática 7 días y snapshot manual cifrado.

## 3:00–3:30 — SAST/DAST

1. Evidencia 15: SonarQube antes (12 vulnerabilidades `S3752`) y después (0), con la corrección `@require_GET`.
2. Evidencia 16: abrir `zap-reporte.html`; 0 alertas altas. Explicar la alerta HSTS, por qué el `SecurityMiddleware` de Django no la enviaba detrás del gateway y cómo se corrigió (evidencia 17).
3. Cerrar con la idea: SAST analiza código y DAST analiza la app ejecutándose; cada uno encontró cosas que el otro no ve.

## 3:30–5:00 — Respuestas rápidas

Usar [defensa-oral.md](defensa-oral.md). Priorizar: Argon2/salt, HTTP API vs REST API, 401 vs 403, cifrado RDS/S3 y snapshot versus respaldo automático.
