# PROGRESS.md — Evaluación 4 Programación Backend

Estado general del proyecto siguiendo `PLAN_EVA4.md`.

| Fase | Descripción | Estado | Notas |
|---|---|---|---|
| Inicio | Recopilación de datos iniciales y estructura base | Hecho | Reutilizando BuildCorp (`../3`), React + Tailwind, AWS Academy `us-east-1`, entrega hoy |
| Fase 1 | Backend Django REST Framework + PostgreSQL | Hecho | DRF + JWT + `IsAuthenticated` + permisos por rol/dueño + Argon2 + 5 tests OK |
| Fase 2 | Frontend React (Vite) + integración + persistencia | Hecho | React + Tailwind + JWT auto-refresh + CRUD Herramientas/Categorías + `npm run build` OK |
| Fase 3 | Infraestructura AWS (RDS, S3, EC2 backend/frontend) | Hecho | RDS cifrada + TLS `(True,)`, S3 privado/cifrado/versionado + URL prefirmada, EC2 backend & frontend activos |
| Fase 4 | API Gateway y Rate Limit | Hecho | HTTP API `qoktjkpf17` probada E2E y Rate Limit verificado (`57 200`, `3 429`) |
| Fase 5 | SAST (SonarQube) y DAST (OWASP ZAP) | Hecho | SonarQube: 12 vulnerabilidades `S3752` → 0 tras `@require_GET`. ZAP Baseline sobre API Gateway: 0 altas, 4 medias, 6 bajas; alerta HSTS corregida en código (23 tests OK); falta desplegar y reescanear con el laboratorio activo |
| Fase 6 | CloudWatch (métricas/alarmas/SNS) y Respaldos RDS | Hecho | Métricas EC2, tópico SNS, alarma `eva4-cpu-alta` (>70%) y snapshot manual `eva4-snapshot-manual-202611261444` creados |
| Fase 7 | Informe técnico, IA y entregables | Hecho | README, informe técnico, índice de evidencias, teoría, decisiones y uso de IA documentados; SAST/DAST documentado en `docs/informe-sast-dast.md`; `INFORME.md` redactado completo con portada completa; repositorio local listo para publicar como `NohaSagredo/BackEnd-Eva-4` |
| Fase 8 | Preparación de defensa oral y guion de demo | Hecho | Guion cronometrado, respuestas O1–O4, mapa del código y mini quiz creados |

## Pendiente con el laboratorio AWS activo (02-12-2026: laboratorio detenido, API Gateway 503)

1. `scripts/aws_cloudshell_reactivar_y_fix_hsts.sh` en CloudShell (IP nuevas + corrección HSTS).
2. Evidencia 18: `scripts/aws_cloudshell_verificar_rds.sh` tras crear una herramienta desde el frontend.
3. `scripts/zap_reescaneo.sh` para el reporte ZAP posterior a la corrección.
