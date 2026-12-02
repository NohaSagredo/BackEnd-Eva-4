# Informe técnico — BuildCorp

## Resumen

BuildCorp administra activos de construcción: herramientas, categorías, obras, contratistas, préstamos, devoluciones y mantenimientos. Se reutilizó el proyecto de la Evaluación 3 y se amplió con una API REST protegida, React, infraestructura AWS y controles de seguridad.

## Arquitectura

```mermaid
flowchart LR
    U[Usuario] --> F[EC2 Frontend: React]
    F --> G[API Gateway HTTP\nthrottling 2 rps / burst 5]
    G --> B[EC2 Backend\nDjango REST + JWT]
    B -->|TLS| R[(RDS PostgreSQL\ncifrada y privada)]
    B --> S[S3 privado\nAES256 + versionado]
    B --> C[CloudWatch\nCPU y alarma SNS]
    SQ[SonarQube SAST] -. analiza código .-> B
    Z[OWASP ZAP DAST] -. analiza aplicación propia .-> G
```

Una solicitud normal llega al frontend React, que adjunta el JWT en la cabecera `Authorization`. API Gateway aplica throttling y reenvía al backend Django. Django autentica y autoriza la operación, guarda o lee datos desde RDS usando TLS y, cuando corresponde, gestiona archivos privados en S3 mediante el rol de la instancia.

## Aplicación y API

El modelo contiene más de cuatro entidades relacionadas: `CategoriaHerramienta → Herramienta`, `Obra → Herramienta/PrestamoHerramienta`, `Contratista → PrestamoHerramienta`, `PrestamoHerramienta → ItemPrestamo` y `PrestamoHerramienta → DevolucionActa`. Los serializers validan unicidad, valores no negativos y reglas del dominio.

Los endpoints de negocio usan JWT. Un acceso sin token recibe 401; un operador no puede acceder a un préstamo ajeno (403); la eliminación está reservada a administradores. Las contraseñas se generan con las APIs de Django y se almacenan con Argon2, nunca como texto plano. Las pruebas y la demostración del hash están en las evidencias 01 a 03 del [índice](indice-evidencias.md).

## Controles de infraestructura

| Componente | Configuración aplicada |
| --- | --- |
| RDS `eva4-db` | PostgreSQL, cifrado en reposo, sin acceso público, retención de 7 días y puerto 5432 solo desde `eva4-sg-backend`. |
| Transporte a RDS | `sslmode=require`; la consulta a `pg_stat_ssl` confirmó TLS activo. |
| S3 | Bucket privado con Block Public Access, SSE-S3 AES256, versionado y URL prefirmada de 300 s. |
| API Gateway | HTTP API `qoktjkpf17`, integración HTTP proxy y throttling de 2 solicitudes/s con ráfaga 5. |
| CloudWatch | Métrica CPU de EC2 backend, alarma `eva4-cpu-alta` y tópico SNS. |
| Respaldos | Retención automática de 7 días y snapshot manual cifrado. |

Los identificadores y endpoints se documentan en [recursos-aws.md](recursos-aws.md). La configuración real está respaldada por las evidencias 05 a 14.

## Seguridad de aplicación

- Contraseñas: Argon2 como algoritmo principal y PBKDF2 como alternativa de compatibilidad.
- CORS: solo orígenes explícitos para el frontend desplegado y desarrollo local.
- Cabeceras: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, CSP, Permissions-Policy y Referrer-Policy.
- Secretos: variables de entorno y archivos `.env` excluidos por `.gitignore`.
- S3: el backend usa el perfil IAM de EC2; no hay claves AWS embebidas.

Las razones de estas decisiones están en [decisiones.md](decisiones.md); la teoría criptográfica y el uso validado de IA, en [teoria-criptografia.md](teoria-criptografia.md) y [uso-de-ia.md](uso-de-ia.md).

## SAST y DAST

Ambos análisis se ejecutaron con Docker sobre el proyecto propio (evidencias 15 y 16). SonarQube analizó `backend/` y detectó 12 vulnerabilidades `python:S3752` (vistas sin métodos HTTP declarados); se corrigieron con `@require_GET` y el segundo análisis terminó con 0 vulnerabilidades y 3 *code smells* justificados. OWASP ZAP Baseline analizó de forma pasiva la URL de API Gateway: 0 alertas altas, 4 medias (CSP con `unsafe-inline`, falta de SRI) y 6 bajas (HSTS, cookie `csrftoken`, cabeceras de aislamiento). El detalle, la alerta analizada y la comparación SAST/DAST están en [informe-sast-dast.md](informe-sast-dast.md).

## Conclusión

La solución demuestra separación de capas, persistencia en RDS, autenticación y autorización, protección de infraestructura y observabilidad. Los análisis SAST y DAST se ejecutaron y documentaron; la alerta HSTS y la de cookie sin `Secure` se corrigieron en el código (evidencia 17); queda como mejora retirar los recursos de CDN de las plantillas web para endurecer la CSP.
