from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Count, ProtectedError, Sum
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    AlertaMorosidad,
    CategoriaHerramienta,
    Contratista,
    DevolucionActa,
    Herramienta,
    MantenimientoPreventivo,
    Obra,
    PrestamoHerramienta,
    RegistroAuditoria,
)
from .permissions import EsAdminParaBorrar, EsDuenoOAdmin
from .serializers import (
    AlertaMorosidadSerializer,
    CategoriaHerramientaSerializer,
    ContratistaSerializer,
    DevolucionActaSerializer,
    DevolucionInputSerializer,
    HerramientaSerializer,
    MantenimientoPreventivoSerializer,
    ObraSerializer,
    PrestamoHerramientaSerializer,
    RegisterSerializer,
    RegistroAuditoriaSerializer,
    UsuarioSerializer,
)
from .views import registrar_auditoria_iso


def auditar(request, accion, modulo, identificador, detalle):
    """Registra en la bitácora ISO una operación hecha por la API (con usuario JWT e IP de origen)."""
    registrar_auditoria_iso(request._request, accion, modulo, identificador, detalle)


class AuditoriaCrudMixin:
    """
    Deja trazabilidad de cada alta, modificación y baja hecha por la API.
    Cada ViewSet define `modulo_auditoria` y `campo_identificador`.
    Además convierte el borrado de un registro con dependencias (PROTECT) en un 409 claro.
    """

    modulo_auditoria = 'HERRAMIENTAS'
    campo_identificador = 'pk'

    def _ident(self, obj):
        return str(getattr(obj, self.campo_identificador, obj.pk))

    def perform_create(self, serializer):
        obj = serializer.save()
        auditar(self.request, 'CREACION', self.modulo_auditoria, self._ident(obj),
                f'Alta de {obj._meta.verbose_name} vía REST API: {obj}')

    def perform_update(self, serializer):
        obj = serializer.save()
        campos = ', '.join(sorted(self.request.data.keys())) or 'sin cambios'
        auditar(self.request, 'MODIFICACION', self.modulo_auditoria, self._ident(obj),
                f'Modificación de {obj._meta.verbose_name} vía REST API. Campos: {campos}')

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        ident, descripcion = self._ident(obj), str(obj)
        try:
            obj.delete()
        except ProtectedError:
            return Response(
                {'detail': f'No se puede eliminar "{descripcion}": tiene registros asociados (préstamos u otros). '
                           'Desactívalo o cámbiale el estado en lugar de borrarlo.'},
                status=status.HTTP_409_CONFLICT,
            )
        auditar(request, 'ELIMINACION', self.modulo_auditoria, ident,
                f'Eliminación vía REST API por administrador: {descripcion}')
        return Response(status=status.HTTP_204_NO_CONTENT)


# ==============================================================================
# SALUD, REGISTRO Y SESIÓN
# ==============================================================================

class HealthCheckView(APIView):
    """Endpoint público de verificación de estado del servicio."""

    permission_classes = [AllowAny]

    def get(self, request):
        return Response({'status': 'ok', 'service': 'buildcorp-api'})


class RegisterView(generics.CreateAPIView):
    """Registro de nuevos usuarios con contraseña cifrada mediante Argon2."""

    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]


class MeView(APIView):
    """Devuelve los datos básicos del usuario autenticado vía JWT."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UsuarioSerializer(request.user).data)


# ==============================================================================
# DASHBOARD
# ==============================================================================

def evaluar_morosidad_global(request):
    """Marca como morosos los préstamos activos vencidos y bloquea a sus contratistas (con auditoría)."""
    hoy = timezone.now().date()
    nuevos = 0
    for prestamo in PrestamoHerramienta.objects.filter(estado='ACTIVO', fecha_pactada_devolucion__lt=hoy):
        prestamo.evaluar_morosidad()
        nuevos += 1
        auditar(request, 'BLOQUEO_MOROSIDAD', 'CONTRATISTAS', prestamo.contratista.rut,
                f'Bloqueo automático por morosidad en préstamo {prestamo.codigo_prestamo}')
    return nuevos


class DashboardView(APIView):
    """Indicadores del tablero principal (equivalente al dashboard web de la Evaluación 3)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        evaluar_morosidad_global(request)

        herramientas = Herramienta.objects.all()
        por_estado = dict(herramientas.values_list('estado').annotate(n=Count('id')))
        prestamos_visibles = PrestamoHerramienta.objects.select_related('contratista', 'obra')
        if not request.user.is_staff:
            prestamos_visibles = prestamos_visibles.filter(responsable_despacho=request.user)

        hoy = timezone.now().date()
        return Response({
            'herramientas': {
                'total': herramientas.count(),
                'disponibles': por_estado.get('DISPONIBLE', 0),
                'en_uso': por_estado.get('EN_USO', 0),
                'mantenimiento': por_estado.get('MANTENIMIENTO', 0),
                'baja': por_estado.get('DADO_DE_BAJA', 0),
                'valor_total': herramientas.aggregate(v=Sum('valor_reposicion'))['v'] or 0,
            },
            'prestamos': {
                'activos': PrestamoHerramienta.objects.filter(estado='ACTIVO').count(),
                'morosos': PrestamoHerramienta.objects.filter(estado='VENCIDO_MOROSO').count(),
                'vencen_hoy': PrestamoHerramienta.objects.filter(estado='ACTIVO', fecha_pactada_devolucion=hoy).count(),
            },
            'contratistas': {
                'total': Contratista.objects.count(),
                'bloqueados': Contratista.objects.exclude(estado='HABILITADO').count(),
            },
            'obras_activas': Obra.objects.filter(activa=True).count(),
            'alertas_pendientes': AlertaMorosidadSerializer(
                AlertaMorosidad.objects.filter(resuelta=False).select_related('prestamo', 'contratista')[:5], many=True
            ).data,
            'ultimos_prestamos': PrestamoHerramientaSerializer(
                prestamos_visibles.prefetch_related('items__herramienta').order_by('-fecha_prestamo')[:5], many=True
            ).data,
            'mantenimientos_pendientes': MantenimientoPreventivoSerializer(
                MantenimientoPreventivo.objects.filter(estado__in=['PROGRAMADO', 'EN_PROCESO'])
                .select_related('herramienta')[:5], many=True
            ).data,
        })


# ==============================================================================
# CATÁLOGOS: OBRAS, CONTRATISTAS, CATEGORÍAS, HERRAMIENTAS
# ==============================================================================

class ObraViewSet(AuditoriaCrudMixin, viewsets.ModelViewSet):
    queryset = Obra.objects.annotate(n_herramientas=Count('herramientas_asignadas')).all()
    serializer_class = ObraSerializer
    permission_classes = [EsAdminParaBorrar]
    filter_backends = [DjangoFilterBackend, SearchFilter]
    filterset_fields = ['activa']
    search_fields = ['codigo', 'nombre', 'supervisor_nombre', 'direccion']
    modulo_auditoria = 'OBRAS'
    campo_identificador = 'codigo'


class ContratistaViewSet(AuditoriaCrudMixin, viewsets.ModelViewSet):
    queryset = Contratista.objects.all()
    serializer_class = ContratistaSerializer
    permission_classes = [EsAdminParaBorrar]
    filter_backends = [DjangoFilterBackend, SearchFilter]
    filterset_fields = ['estado']
    search_fields = ['rut', 'razon_social', 'representante_legal']
    modulo_auditoria = 'CONTRATISTAS'
    campo_identificador = 'rut'

    @action(detail=True, methods=['post'], permission_classes=[IsAdminUser])
    def bloquear(self, request, pk=None):
        contratista = self.get_object()
        motivo = request.data.get('motivo') or 'Bloqueo manual administrativo.'
        contratista.bloquear_por_morosidad(motivo)
        auditar(request, 'BLOQUEO_MOROSIDAD', 'CONTRATISTAS', contratista.rut,
                f'Bloqueo manual administrativo vía REST API: {motivo}')
        return Response(ContratistaSerializer(contratista).data)

    @action(detail=True, methods=['post'], permission_classes=[IsAdminUser])
    def desbloquear(self, request, pk=None):
        contratista = self.get_object()
        contratista.desbloquear()
        AlertaMorosidad.objects.filter(contratista=contratista, resuelta=False).update(
            resuelta=True, fecha_resolucion=timezone.now()
        )
        auditar(request, 'DESBLOQUEO_CONTRATISTA', 'CONTRATISTAS', contratista.rut,
                'Desbloqueo y reactivación de contratista vía REST API')
        return Response(ContratistaSerializer(contratista).data)


class CategoriaHerramientaViewSet(AuditoriaCrudMixin, viewsets.ModelViewSet):
    queryset = CategoriaHerramienta.objects.annotate(n_herramientas=Count('herramientas')).all()
    serializer_class = CategoriaHerramientaSerializer
    permission_classes = [EsAdminParaBorrar]
    modulo_auditoria = 'HERRAMIENTAS'
    campo_identificador = 'nombre'


class HerramientaViewSet(AuditoriaCrudMixin, viewsets.ModelViewSet):
    queryset = Herramienta.objects.select_related('categoria', 'obra_actual').all()
    serializer_class = HerramientaSerializer
    permission_classes = [EsAdminParaBorrar]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['estado', 'categoria', 'bodega_actual', 'obra_actual']
    search_fields = ['codigo_inventario', 'nombre', 'marca', 'modelo', 'numero_serie']
    ordering_fields = ['codigo_inventario', 'horas_uso_acumuladas', 'fecha_adquisicion']
    modulo_auditoria = 'HERRAMIENTAS'
    campo_identificador = 'codigo_inventario'

    @action(detail=True, methods=['post'])
    def registrar_horas(self, request, pk=None):
        herramienta = self.get_object()
        try:
            horas = int(request.data.get('horas', 0))
        except (ValueError, TypeError):
            horas = 0
        if horas <= 0:
            return Response({'detail': 'Indica una cantidad de horas mayor a 0.'}, status=status.HTTP_400_BAD_REQUEST)

        estado_previo = herramienta.estado
        herramienta.registrar_horas(horas)
        auditar(request, 'MODIFICACION', 'HERRAMIENTAS', herramienta.codigo_inventario,
                f'Registro de {horas} hrs de uso vía REST API (total {herramienta.horas_uso_acumuladas} hrs)')
        if herramienta.estado == 'MANTENIMIENTO' and estado_previo != 'MANTENIMIENTO':
            auditar(request, 'ORDEN_MANTENIMIENTO', 'MANTENIMIENTO', herramienta.codigo_inventario,
                    f'Orden preventiva automática al superar {herramienta.horas_proximo_mantenimiento} hrs')
        return Response(HerramientaSerializer(herramienta).data)

    @action(detail=True, methods=['get'])
    def historial(self, request, pk=None):
        herramienta = self.get_object()
        prestamos = [
            {
                'folio': item.prestamo.codigo_prestamo,
                'obra': item.prestamo.obra.nombre,
                'contratista': item.prestamo.contratista.razon_social,
                'fecha': item.prestamo.fecha_prestamo,
                'horas_iniciales': item.horas_uso_iniciales,
                'horas_finales': item.horas_uso_finales,
                'devuelto': item.devuelto,
                'observaciones': item.observaciones_devolucion,
            }
            for item in herramienta.prestamos_registrados.select_related('prestamo__obra', 'prestamo__contratista')
            .order_by('-prestamo__fecha_prestamo')
        ]
        mantenimientos = MantenimientoPreventivoSerializer(
            herramienta.mantenimientos.order_by('-fecha_programada'), many=True
        ).data
        return Response({'prestamos': prestamos, 'mantenimientos': mantenimientos})


# ==============================================================================
# PRÉSTAMOS, DEVOLUCIONES Y MOROSIDAD
# ==============================================================================

class PrestamoHerramientaViewSet(viewsets.ModelViewSet):
    queryset = PrestamoHerramienta.objects.select_related(
        'contratista', 'obra', 'responsable_despacho'
    ).prefetch_related('items__herramienta').all()
    serializer_class = PrestamoHerramientaSerializer
    permission_classes = [EsDuenoOAdmin]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['estado', 'obra', 'contratista']
    search_fields = ['codigo_prestamo', 'contratista__razon_social', 'receptor_nombre']
    ordering_fields = ['fecha_prestamo', 'fecha_pactada_devolucion']

    def get_queryset(self):
        queryset = super().get_queryset()
        # En listados, un operador solo ve sus propios despachos (en detalle, EsDuenoOAdmin responde 403).
        if self.action == 'list' and not (self.request.user.is_staff or self.request.user.is_superuser):
            queryset = queryset.filter(responsable_despacho=self.request.user)
        return queryset

    def perform_create(self, serializer):
        prestamo = serializer.save(responsable_despacho=self.request.user)
        codigos = ', '.join(i.herramienta.codigo_inventario for i in prestamo.items.select_related('herramienta'))
        auditar(self.request, 'DESPACHO_PRESTAMO', 'PRESTAMOS', prestamo.codigo_prestamo,
                f"Despacho a '{prestamo.contratista.razon_social}' para obra '{prestamo.obra.nombre}'. "
                f"Activos: {codigos}. Recibe: {prestamo.receptor_nombre} ({prestamo.receptor_rut}), con firma.")

    def perform_update(self, serializer):
        prestamo = serializer.save()
        auditar(self.request, 'MODIFICACION', 'PRESTAMOS', prestamo.codigo_prestamo,
                f"Modificación de préstamo vía REST API. Campos: {', '.join(sorted(self.request.data.keys()))}")

    def destroy(self, request, *args, **kwargs):
        prestamo = self.get_object()
        if prestamo.estado in ('ACTIVO', 'VENCIDO_MOROSO'):
            return Response(
                {'detail': 'No se puede eliminar un préstamo con herramientas en terreno. Registra primero la devolución.'},
                status=status.HTTP_409_CONFLICT,
            )
        folio = prestamo.codigo_prestamo
        prestamo.delete()
        auditar(request, 'ELIMINACION', 'PRESTAMOS', folio, 'Eliminación de préstamo cerrado vía REST API')
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'])
    def devolver(self, request, pk=None):
        """Recepción en bodega: acta con firma, horómetro final por herramienta y cierre del préstamo."""
        prestamo = self.get_object()
        if prestamo.estado in ('DEVUELTO', 'DEVUELTO_OBSERVADO'):
            return Response({'detail': f'El préstamo {prestamo.codigo_prestamo} ya fue devuelto.'},
                            status=status.HTTP_409_CONFLICT)

        entrada = DevolucionInputSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        datos = entrada.validated_data
        if not datos['firma_digital_devolucion'].strip():
            return Response({'firma_digital_devolucion': ['La firma es obligatoria.']}, status=status.HTTP_400_BAD_REQUEST)

        detalle_items = {i['id']: i for i in datos['items']}
        hay_observaciones = bool(datos['observaciones_recepcion'].strip()) or datos['costo_penalizacion'] > 0
        mantenciones = []

        with transaction.atomic():
            for item in prestamo.items.select_related('herramienta').select_for_update():
                herramienta = item.herramienta
                info = detalle_items.get(item.id, {})
                horas_finales = info.get('horas_uso_finales', herramienta.horas_uso_acumuladas)
                if horas_finales < item.horas_uso_iniciales:
                    transaction.set_rollback(True)
                    return Response(
                        {'items': [f'{herramienta.codigo_inventario}: el horómetro final ({horas_finales}) no puede ser '
                                   f'menor al inicial ({item.horas_uso_iniciales}).']},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                item.horas_uso_finales = horas_finales
                item.devuelto = True
                item.observaciones_devolucion = info.get('observaciones', '')
                if item.observaciones_devolucion.strip():
                    hay_observaciones = True
                item.save()

                herramienta.horas_uso_acumuladas = horas_finales
                herramienta.obra_actual = None
                herramienta.bodega_actual = 'Bodega Central'
                if horas_finales >= herramienta.horas_proximo_mantenimiento:
                    herramienta.estado = 'MANTENIMIENTO'
                    mto = MantenimientoPreventivo.objects.create(
                        codigo_orden=f"MTO-AUTO-{herramienta.codigo_inventario}-{timezone.now().strftime('%Y%m%d%H%M%S')}",
                        herramienta=herramienta,
                        tipo='PREVENTIVO',
                        horas_al_momento=horas_finales,
                        fecha_programada=timezone.now().date(),
                        descripcion_trabajo=f'Mantenimiento automático al superar el umbral ({horas_finales} hrs).',
                        tecnico_responsable='Taller Central BuildCorp',
                    )
                    mantenciones.append(mto.codigo_orden)
                else:
                    herramienta.estado = 'DISPONIBLE'
                herramienta.save(update_fields=['horas_uso_acumuladas', 'estado', 'obra_actual', 'bodega_actual'])

            acta = DevolucionActa.objects.create(
                prestamo=prestamo,
                recibido_por=request.user,
                entregado_por_nombre=datos['entregado_por_nombre'],
                entregado_por_rut=datos['entregado_por_rut'],
                firma_digital_devolucion=datos['firma_digital_devolucion'],
                costo_penalizacion=datos['costo_penalizacion'],
                observaciones_recepcion=datos['observaciones_recepcion'],
            )
            prestamo.estado = 'DEVUELTO_OBSERVADO' if hay_observaciones else 'DEVUELTO'
            prestamo.fecha_real_devolucion = timezone.now()
            prestamo.save(update_fields=['estado', 'fecha_real_devolucion'])
            for alerta in AlertaMorosidad.objects.filter(prestamo=prestamo, resuelta=False):
                alerta.resolver()

        auditar(request, 'RECEPCION_DEVOLUCION', 'PRESTAMOS', prestamo.codigo_prestamo,
                f"Devolución con firma. Entrega: {acta.entregado_por_nombre} ({acta.entregado_por_rut}). "
                f"Penalización: ${acta.costo_penalizacion:,.0f} CLP. Estado: {prestamo.get_estado_display()}.")
        for codigo in mantenciones:
            auditar(request, 'ORDEN_MANTENIMIENTO', 'MANTENIMIENTO', codigo,
                    'Orden preventiva automática generada en la devolución')

        prestamo.refresh_from_db()
        return Response({
            'prestamo': PrestamoHerramientaSerializer(prestamo).data,
            'acta': DevolucionActaSerializer(acta).data,
            'mantenimientos_generados': mantenciones,
        })

    @action(detail=True, methods=['get'])
    def acta(self, request, pk=None):
        prestamo = self.get_object()
        acta = getattr(prestamo, 'acta_devolucion', None)
        if not acta:
            return Response({'detail': 'Este préstamo aún no tiene acta de devolución.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(DevolucionActaSerializer(acta).data)

    @action(detail=True, methods=['post'])
    def evaluar_morosidad(self, request, pk=None):
        prestamo = self.get_object()
        prestamo.evaluar_morosidad()
        return Response({
            'codigo_prestamo': prestamo.codigo_prestamo,
            'estado': prestamo.estado,
            'contratista_estado': prestamo.contratista.estado,
        })


class DevolucionActaViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Actas de devolución (solo lectura: se crean con POST /api/prestamos/{id}/devolver/)."""

    queryset = DevolucionActa.objects.select_related('prestamo', 'recibido_por').all()
    serializer_class = DevolucionActaSerializer
    permission_classes = [IsAuthenticated]


class AlertaMorosidadViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    queryset = AlertaMorosidad.objects.select_related('prestamo', 'contratista').all()
    serializer_class = AlertaMorosidadSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ['gravedad', 'resuelta', 'contratista_bloqueado']

    @action(detail=True, methods=['post'], permission_classes=[IsAdminUser])
    def resolver(self, request, pk=None):
        alerta = self.get_object()
        alerta.resolver()
        auditar(request, 'DESBLOQUEO_CONTRATISTA', 'CONTRATISTAS', alerta.contratista.rut,
                f'Resolución de alerta de morosidad #{alerta.id} vía REST API')
        alerta.contratista.refresh_from_db()
        return Response({'status': 'Alerta resuelta', 'contratista_estado': alerta.contratista.estado})


# ==============================================================================
# MANTENIMIENTO
# ==============================================================================

class MantenimientoPreventivoViewSet(AuditoriaCrudMixin, viewsets.ModelViewSet):
    queryset = MantenimientoPreventivo.objects.select_related('herramienta').all()
    serializer_class = MantenimientoPreventivoSerializer
    permission_classes = [EsAdminParaBorrar]
    filter_backends = [DjangoFilterBackend, SearchFilter]
    filterset_fields = ['tipo', 'estado', 'herramienta']
    search_fields = ['codigo_orden', 'herramienta__nombre', 'herramienta__codigo_inventario', 'tecnico_responsable']
    modulo_auditoria = 'MANTENIMIENTO'
    campo_identificador = 'codigo_orden'

    def perform_create(self, serializer):
        mto = serializer.save()
        auditar(self.request, 'ORDEN_MANTENIMIENTO', 'MANTENIMIENTO', mto.codigo_orden,
                f'Apertura de orden {mto.get_tipo_display()} para {mto.herramienta.codigo_inventario} '
                f"asignada a '{mto.tecnico_responsable}'")

    @action(detail=True, methods=['post'])
    def finalizar(self, request, pk=None):
        mto = self.get_object()
        if mto.estado in ('COMPLETADO', 'CANCELADO'):
            return Response({'detail': 'La orden ya está cerrada.'}, status=status.HTTP_409_CONFLICT)
        try:
            costo = float(request.data.get('costo', mto.costo))
            nuevas_horas = int(request.data.get('nuevas_horas_proximo', 100))
        except (TypeError, ValueError):
            return Response({'detail': 'Costo u horas inválidos.'}, status=status.HTTP_400_BAD_REQUEST)
        if costo < 0 or nuevas_horas < 1:
            return Response({'detail': 'El costo no puede ser negativo y las horas deben ser al menos 1.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if request.data.get('repuestos_utilizados'):
            mto.repuestos_utilizados = request.data['repuestos_utilizados']
        mto.finalizar_mantenimiento(costo_final=costo, nuevas_horas_proximo=nuevas_horas)
        auditar(request, 'CIERRE_MANTENIMIENTO', 'MANTENIMIENTO', mto.codigo_orden,
                f'Cierre de mantenimiento vía REST API. Costo: ${costo:,.0f} CLP. '
                f'{mto.herramienta.codigo_inventario} vuelve a DISPONIBLE.')
        return Response(MantenimientoPreventivoSerializer(mto).data)

    @action(detail=True, methods=['post'])
    def cancelar(self, request, pk=None):
        mto = self.get_object()
        if mto.estado in ('COMPLETADO', 'CANCELADO'):
            return Response({'detail': 'La orden ya está cerrada.'}, status=status.HTTP_409_CONFLICT)
        herramienta = mto.herramienta
        with transaction.atomic():
            mto.estado = 'CANCELADO'
            mto.save(update_fields=['estado'])
            otras_abiertas = MantenimientoPreventivo.objects.filter(
                herramienta=herramienta, estado__in=['PROGRAMADO', 'EN_PROCESO']
            ).exists()
            if not otras_abiertas and herramienta.estado == 'MANTENIMIENTO':
                herramienta.estado = 'DISPONIBLE'
                herramienta.save(update_fields=['estado'])
        auditar(request, 'ELIMINACION', 'MANTENIMIENTO', mto.codigo_orden,
                f'Cancelación de orden de mantenimiento para {herramienta.codigo_inventario}')
        return Response(MantenimientoPreventivoSerializer(mto).data)


# ==============================================================================
# AUDITORÍA Y USUARIOS (SOLO ADMINISTRADORES)
# ==============================================================================

class RegistroAuditoriaViewSet(viewsets.ReadOnlyModelViewSet):
    """Bitácora ISO 27001 de solo lectura: nadie, ni el administrador, puede editarla por la API."""

    queryset = RegistroAuditoria.objects.all()
    serializer_class = RegistroAuditoriaSerializer
    permission_classes = [IsAdminUser]
    filter_backends = [DjangoFilterBackend, SearchFilter]
    filterset_fields = ['modulo', 'accion', 'usuario_nombre']
    search_fields = ['usuario_nombre', 'identificador_objeto', 'descripcion_detalle', 'hash_integridad']

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        total = queryset.count()
        datos = self.get_serializer(queryset[:200], many=True).data
        return Response({'total': total, 'results': datos})


class UsuarioViewSet(viewsets.ReadOnlyModelViewSet):
    """Listado de usuarios y su rol (sin contraseñas: Django solo guarda el hash Argon2)."""

    queryset = User.objects.order_by('id')
    serializer_class = UsuarioSerializer
    permission_classes = [IsAdminUser]
