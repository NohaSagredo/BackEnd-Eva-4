from rest_framework.permissions import BasePermission


class EsAdminParaBorrar(BasePermission):
    """
    Permite operaciones de lectura, creación y edición a cualquier usuario autenticado,
    pero restringe la eliminación (DELETE) exclusivamente a administradores (is_staff).
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.method == 'DELETE':
            return bool(request.user.is_staff or request.user.is_superuser)
        return True


class EsDuenoOAdmin(BasePermission):
    """
    Para recursos con dueño (ej. PrestamoHerramienta.responsable_despacho):
    - Solo usuarios autenticados acceden.
    - Admin puede ver, editar y borrar cualquier registro.
    - Usuario normal solo puede ver/editar sus propios registros y nunca borrar.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.method == 'DELETE':
            return bool(request.user.is_staff or request.user.is_superuser)
        return True

    def has_object_permission(self, request, view, obj):
        if request.user.is_staff or request.user.is_superuser:
            return True
        if request.method == 'DELETE':
            return False
        return obj.responsable_despacho_id == request.user.id
