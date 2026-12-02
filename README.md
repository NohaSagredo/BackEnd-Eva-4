# BuildCorp — Evaluación 4 de Programación Backend

Aplicación para controlar herramientas, obras, contratistas, préstamos y mantenimientos de una empresa de construcción. Incluye una API Django REST Framework con JWT y una interfaz React.

## Arquitectura desplegada

`Navegador → EC2 frontend → API Gateway HTTP → EC2 backend (Django) → RDS PostgreSQL`

El backend también usa S3 privado para archivos. La infraestructura se encuentra en `us-east-1`; los identificadores y evidencias están en [docs/recursos-aws.md](docs/recursos-aws.md) y `evidence/`.

## Ejecución local

Requisitos: Python 3.12+ y Node.js 20+.

```bash
cd backend
python -m venv .venv
. .venv/bin/activate              # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py runserver
```

En otra terminal:

```bash
cd frontend
cp .env.example .env
npm ci
npm run dev
```

La interfaz queda en `http://localhost:5173` y la API local en `http://127.0.0.1:8000`.

## Variables de entorno

Nunca subas el archivo `.env`. Parte desde `backend/.env.example` y `frontend/.env.example`.

- Backend: `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, `DATABASE_URL`, `DB_SSLMODE`, `CORS_ALLOWED_ORIGINS`, `USE_S3`, `AWS_STORAGE_BUCKET_NAME`, `AWS_S3_REGION_NAME` y `BEHIND_HTTPS_PROXY` (en AWS, `True`: activa HSTS y cookies `Secure` detrás de API Gateway).
- Frontend: `VITE_API_URL`; en AWS debe ser la URL de API Gateway.

Para RDS, usa una URL PostgreSQL y `DB_SSLMODE=require`. En EC2, S3 se autentica mediante `LabInstanceProfile`, sin claves AWS en archivos ni código.

## Endpoints principales

| Ruta | Uso |
| --- | --- |
| `GET /api/health/` | Estado público de la API |
| `POST /api/token/` | Obtiene access y refresh JWT |
| `POST /api/token/refresh/` | Renueva el access token |
| `POST /api/auth/register/` | Registro de usuario |
| `GET /api/auth/me/` | Usuario autenticado |
| `/api/obras/`, `/api/contratistas/`, `/api/categorias/`, `/api/herramientas/` | CRUD protegido |
| `/api/prestamos/`, `/api/devoluciones/`, `/api/mantenimientos/`, `/api/alertas/` | Operación de activos |
| `GET /api/dashboard/` | Indicadores del panel (inventario, préstamos activos/morosos, alertas, mantenimientos) |
| `POST /api/prestamos/` con `herramientas: [ids]` y firma | Despacho: folio automático, herramientas pasan a "En obra" |
| `POST /api/prestamos/{id}/devolver/` · `GET .../acta/` | Devolución con horómetro, firma y multa; abre mantenimiento automático si supera el umbral |
| `POST /api/mantenimientos/{id}/finalizar/` · `.../cancelar/` | Cierre de órdenes de taller |
| `POST /api/contratistas/{id}/bloquear/` · `.../desbloquear/` | Solo staff; queda en auditoría |
| `GET /api/auditoria/` · `GET /api/usuarios/` | Solo staff; bitácora con verificación de hash SHA-256 y roles |
| `/api/docs/` | Swagger / documentación interactiva |

El frontend React tiene menú lateral con Inicio (panel), Herramientas (con categorías, horómetro e historial), Préstamos (despacho con selección múltiple y firma en pantalla, devolución, guía imprimible), Mantenimiento, Morosidad, Obras, Contratistas y, para staff, Auditoría y Usuarios. Todas las tablas exportan a CSV.

Todos los endpoints de negocio requieren `Authorization: Bearer <access_token>`. Solo un administrador elimina recursos; los préstamos están restringidos a su propietario o a un administrador.

## Verificación

```bash
cd backend
.venv/bin/python manage.py test gestion_activos.tests_api
cd ..
./scripts/verificar_persistencia.sh
./scripts/probar_rate_limit.sh https://qoktjkpf17.execute-api.us-east-1.amazonaws.com
./scripts/zap_reescaneo.sh   # ZAP Baseline pasivo, solo sobre la URL propia
```

### Después de reiniciar el laboratorio de AWS Academy

Las IP públicas de las EC2 cambian. En CloudShell, con `eva4-key.pem` y `eva4-fix-hsts.tar.gz` en la carpeta, ejecuta `./aws_cloudshell_reactivar_y_fix_hsts.sh`: arranca EC2 y RDS, actualiza la integración y el CORS de API Gateway, actualiza el `.env` del backend y verifica las cabeceras.

Para desplegar una versión nueva del código: en el equipo local `./scripts/empaquetar_funcionalidad.sh` (compila el frontend contra API Gateway y arma `eva4-funcionalidad.tar.gz`); luego en CloudShell, con ese paquete y `eva4-key.pem`, `./aws_cloudshell_deploy_funcionalidad.sh`.

La última prueba se ejecuta únicamente contra la API propia desplegada y puede devolver algunos `429`, porque valida el throttling configurado.

## Entrega y defensa

Consulta [docs/indice-evidencias.md](docs/indice-evidencias.md), [docs/guion-demo.md](docs/guion-demo.md), [docs/defensa-oral.md](docs/defensa-oral.md) y [HUMAN_TASKS.md](HUMAN_TASKS.md). Los resultados de SonarQube y OWASP ZAP están en [docs/informe-sast-dast.md](docs/informe-sast-dast.md) y `evidence/08-sast-dast/`.
