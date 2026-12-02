# Informe SAST y DAST

## Alcance autorizado

Solo se analizó BuildCorp, aplicación propiedad del estudiante. SonarQube revisó el código de `backend/`; OWASP ZAP Baseline hizo un análisis pasivo de la URL propia de API Gateway. No se deben analizar sitios ni APIs de terceros.

## Diferencia entre SAST y DAST

| Aspecto | SAST: SonarQube | DAST: OWASP ZAP Baseline |
| --- | --- | --- |
| Qué revisa | Código fuente sin ejecutar la aplicación. | Aplicación HTTP en ejecución. |
| Momento de uso | Desarrollo, antes de desplegar. | Pruebas de integración, luego de desplegar. |
| Puede detectar | Patrones inseguros, errores y deuda técnica. | Cabeceras faltantes, cookies, respuestas HTTP y configuración expuesta. |
| No puede garantizar | Que la app desplegada esté bien configurada. | Cobertura completa del código o rutas autenticadas sin credenciales. |

## Resultados SAST: SonarQube

Se ejecutó SonarQube Community 26.11.0.134175 sobre `backend/`, con el
proyecto `buildcorp-eva4`. El primer análisis terminó correctamente y detectó
12 vulnerabilidades, 3 *code smells*, 0 bugs y 0 *security hotspots*.

El hallazgo corregido fue `python:S3752`: varias vistas web no declaraban de
forma explícita los métodos HTTP aceptados. Esto podía dejar abierta la
posibilidad de aceptar métodos no previstos si la vista cambiaba en el futuro.
Se añadieron decoradores `@require_GET` a vistas de lectura, impresión y
exportación; el cierre de sesión declara explícitamente `GET` y `POST` para
conservar el comportamiento de la interfaz. Los 20 tests de Django pasaron
después del cambio.

También se separaron los archivos de pruebas con `sonar.tests` y
`sonar.test.inclusions`, y se deshabilitó el sensor SCM porque el directorio
analizado no contiene metadatos Git. El segundo análisis terminó con 0
advertencias, 0 vulnerabilidades, 0 bugs y 3 *code smells*. Los tres avisos
restantes (`python:S1313`) son IP privadas de ejemplo en el comando de carga
de datos (`seed_buildcorp`); no son direcciones de producción ni credenciales.
Las salidas resumidas antes/después están en
`evidence/08-sast-dast/sonarqube_antes.txt` y
`evidence/08-sast-dast/sonarqube_despues.txt`, y las capturas del panel
(02-12-2026) en `sonarqube_captura_1.png` (resumen: *Quality gate Passed*,
2.3k líneas, 0,0 % de duplicación) y `sonarqube_captura_2.png` (los 3 avisos
en `seed_buildcorp.py`, líneas 312, 322 y 342).

Nota sobre la clasificación: el panel nuevo de SonarQube (modo MQR) muestra
esos 3 avisos como *Security issues* de severidad **Low**, con la etiqueta
`former-hotspot`. Son los mismos 3 hallazgos `python:S1313` que la clasificación
clásica cuenta como *code smells*; no son vulnerabilidades (en el modo clásico
el proyecto queda con 0 vulnerabilidades y 0 bugs, como devuelve la API
`api/measures`). Solo piden revisar que una IP fija en el código sea segura, y
aquí son IP privadas de datos de demostración.

## Resultados DAST: OWASP ZAP Baseline

Se ejecutó OWASP ZAP 2.17.0 en modo Baseline (spider de 1 minuto + escaneo
pasivo, sin ataques) el 26-11-2026 a las 16:51 UTC, mediante Docker. El
objetivo fue únicamente la aplicación propia expuesta por API Gateway:
`https://qoktjkpf17.execute-api.us-east-1.amazonaws.com/` y `/api/health/`
(configuración en `evidence/08-sast-dast/zap.yaml`). No se analizó ningún
sitio de terceros. El spider recorrió también las vistas web de Django
(`/login/`, `/herramientas/`, `/prestamos/`), que pasan por el mismo gateway.

Resultado: 15 tipos de alerta, **0 de riesgo alto**, 4 medio, 6 bajo y 5
informativas. Reportes completos: `evidence/08-sast-dast/zap-reporte.html` y
`zap-reporte.json`.

| Riesgo | Alerta | Origen en BuildCorp |
| --- | --- | --- |
| Medio | CSP: Wildcard Directive / `script-src unsafe-inline` / `style-src unsafe-inline` | CSP de las vistas web Django permite scripts y estilos en línea y el CDN `cdn.jsdelivr.net` (Bootstrap). |
| Medio | Sub Resource Integrity Attribute Missing | Bootstrap, Bootstrap Icons y Google Fonts se cargan desde CDN sin atributo `integrity`. |
| Bajo | Strict-Transport-Security Header Not Set | HSTS solo se activa con `SECURE_SSL_REDIRECT=True`, que está desactivado en el despliegue. |
| Bajo | Cookie No HttpOnly Flag / Cookie Without Secure Flag | Cookie `csrftoken` de Django. |
| Bajo | Cross-Domain JavaScript Source File Inclusion | `bootstrap.bundle.min.js` desde CDN. |
| Bajo | Cross-Origin-Embedder-Policy / Cross-Origin-Resource-Policy faltantes | Cabeceras de aislamiento de origen no configuradas. |
| Informativo | Authentication Request Identified, Session Management, Cache-control y otras | Solo informan; no son vulnerabilidades. |

### Alerta analizada: Strict-Transport-Security Header Not Set (riesgo bajo, CWE-319)

| Campo | Detalle |
| --- | --- |
| Rutas afectadas | `/api/`, `/api/health/`, `/prestamos/`, `POST /login/`, entre otras |
| Qué significa | La respuesta no incluye la cabecera `Strict-Transport-Security`. Sin ella, el navegador no recuerda que el sitio es solo HTTPS y una primera visita por HTTP podría ser interceptada o degradada (*SSL stripping*). |
| Causa en el código | En `settings.py`, `SECURE_HSTS_SECONDS` y `CSRF_COOKIE_SECURE` solo se activan si la variable `SECURE_SSL_REDIRECT` es verdadera. En AWS quedó desactivada porque API Gateway termina TLS y se conecta a la EC2 por HTTP (puerto 8000): activar la redirección sin configurar `SECURE_PROXY_SSL_HEADER` provoca un bucle de redirecciones. |
| Riesgo real | Acotado: la URL de API Gateway solo acepta HTTPS, así que no existe una versión HTTP que degradar. Aun así es una buena práctica que el navegador reciba la cabecera. |
| Corrección aplicada | Nueva variable `BEHIND_HTTPS_PROXY=True`: `SecurityHeadersMiddleware` (`buildcorp_core/middleware.py`) agrega `Strict-Transport-Security: max-age=31536000` y `settings.py` activa `SESSION_COOKIE_SECURE` y `CSRF_COOKIE_SECURE`, sin `SECURE_SSL_REDIRECT`. Se agrega en el middleware propio porque el `SecurityMiddleware` de Django solo envía HSTS si `request.is_secure()`, y detrás del gateway Django recibe HTTP. Esto también corrige "Cookie Without Secure Flag". |
| Verificación | 3 tests nuevos en `tests_api.py` (23/23 OK) y Gunicorn local con `DEBUG=False`: la respuesta incluye HSTS y `csrftoken` lleva `Secure` (`evidence/08-sast-dast/verificacion_local_hsts.txt`). |
| Despliegue y reescaneo | Desplegado el 02-12-2026 con `scripts/aws_cloudshell_reactivar_y_fix_hsts.sh`: por API Gateway llegan `strict-transport-security: max-age=31536000` y `csrftoken; ...; Secure`. Reescaneo con `scripts/zap_reescaneo.sh` (mismo ZAP 2.17.0 Baseline): **0 altas, 4 medias, 4 bajas** (antes 6 bajas); desaparecen "Strict-Transport-Security Header Not Set" (10035) y "Cookie Without Secure Flag" (10011). Reportes: `zap-reporte-despues.html` / `.json`; comparación en `zap_reescaneo_resumen.txt`. |

### Alertas justificadas sin corrección

- **`csrftoken` sin `HttpOnly`**: comportamiento intencional de Django. La
  documentación oficial (`CSRF_COOKIE_HTTPONLY`) indica que marcarla HttpOnly
  no aporta protección real, porque el token CSRF también viaja en el HTML y
  algunos clientes JavaScript necesitan leerlo. La cookie de sesión sí es
  `HttpOnly` (`SESSION_COOKIE_HTTPONLY = True`).
- **CSP con `unsafe-inline` y CDN**: necesaria para las plantillas Django
  heredadas de la Evaluación 3, que usan Bootstrap desde CDN y scripts en
  línea. La mejora sería servir Bootstrap localmente (o desde S3) y usar
  *nonces*; con eso se eliminarían también las alertas de SRI y de inclusión
  de JavaScript externo. El frontend React no depende de esa CSP.

## Conclusión de la comparación en este proyecto

SonarQube encontró un problema de diseño en el código (vistas sin métodos
HTTP declarados) que ZAP no podía ver desde fuera. ZAP encontró problemas de
configuración del despliegue (HSTS, cookies, CSP) que SonarQube no detecta
porque dependen de variables de entorno y del servidor real. Ninguna
herramienta encontró vulnerabilidades de riesgo alto, y ambas se complementan.

Como medida preventiva adicional, `RDS_PASS` y `ADMIN_PASSWORD` son
variables obligatorias del despliegue y no tienen valores por defecto en el
código.
