from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .api_views import (
    AlertaMorosidadViewSet,
    CategoriaHerramientaViewSet,
    ContratistaViewSet,
    DashboardView,
    DevolucionActaViewSet,
    HealthCheckView,
    HerramientaViewSet,
    MantenimientoPreventivoViewSet,
    MeView,
    ObraViewSet,
    PrestamoHerramientaViewSet,
    RegisterView,
    RegistroAuditoriaViewSet,
    UsuarioViewSet,
)

router = DefaultRouter()
router.register(r'obras', ObraViewSet)
router.register(r'contratistas', ContratistaViewSet)
router.register(r'categorias', CategoriaHerramientaViewSet)
router.register(r'herramientas', HerramientaViewSet)
router.register(r'prestamos', PrestamoHerramientaViewSet)
router.register(r'devoluciones', DevolucionActaViewSet)
router.register(r'mantenimientos', MantenimientoPreventivoViewSet)
router.register(r'alertas', AlertaMorosidadViewSet)
router.register(r'auditoria', RegistroAuditoriaViewSet)
router.register(r'usuarios', UsuarioViewSet)

urlpatterns = [
    path('health/', HealthCheckView.as_view(), name='api_health'),
    path('auth/register/', RegisterView.as_view(), name='api_register'),
    path('auth/me/', MeView.as_view(), name='api_me'),
    path('dashboard/', DashboardView.as_view(), name='api_dashboard'),
    path('', include(router.urls)),
]
