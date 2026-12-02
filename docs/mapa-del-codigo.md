# Mapa del Código — Guía Rápida para Cambios en Vivo (Defensa Oral)

Si el docente solicita agregar un campo, un filtro o modificar un CRUD en vivo, los archivos clave están en:

## Backend (`backend/`)
- **Modelos (tablas y relaciones):** [backend/gestion_activos/models.py](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/backend/gestion_activos/models.py)
  - Entidades principales: `Obra`, `Contratista`, `CategoriaHerramienta`, `Herramienta`, `PrestamoHerramienta`, `ItemPrestamo`, `MantenimientoPreventivo`, `AlertaMorosidad`.
- **Serializers (validaciones y campos JSON):** [backend/gestion_activos/serializers.py](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/backend/gestion_activos/serializers.py)
- **ViewSets y filtros (lógica CRUD, búsqueda, `filterset_fields`):** [backend/gestion_activos/api_views.py](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/backend/gestion_activos/api_views.py)
- **Permisos personalizados:** [backend/gestion_activos/permissions.py](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/backend/gestion_activos/permissions.py) (`EsAdminParaBorrar`, `EsDuenoOAdmin`).
- **Rutas de la API:** [backend/gestion_activos/api_urls.py](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/backend/gestion_activos/api_urls.py) y [backend/buildcorp_core/urls.py](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/backend/buildcorp_core/urls.py).
- **Configuración general (JWT, CORS, Argon2, RDS, S3):** [backend/buildcorp_core/settings.py](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/backend/buildcorp_core/settings.py).
- **Cabeceras de seguridad (CSP, HSTS detrás de API Gateway):** [backend/buildcorp_core/middleware.py](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/backend/buildcorp_core/middleware.py) (`SecurityHeadersMiddleware`, activado con `BEHIND_HTTPS_PROXY`).
- **Tests automatizados:** [backend/gestion_activos/tests_api.py](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/backend/gestion_activos/tests_api.py).

## Frontend (`frontend/`)
- **Cliente HTTP y manejo de JWT + Refresh:** [frontend/src/api.js](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/frontend/src/api.js)
- **Interfaz CRUD y Login/Registro:** [frontend/src/App.jsx](file:///home/noha/Documentos/BackEnd%20-%20ramo/4/frontend/src/App.jsx)
