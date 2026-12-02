from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from .models import (
    AlertaMorosidad,
    CategoriaHerramienta,
    Contratista,
    DevolucionActa,
    Herramienta,
    ItemPrestamo,
    MantenimientoPreventivo,
    Obra,
    PrestamoHerramienta,
    RegistroAuditoria,
)


class RegisterSerializer(serializers.ModelSerializer):
    """Registro seguro de usuarios usando create_user (hash Argon2) y validadores de Django."""

    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'password')

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password'],
        )


class ObraSerializer(serializers.ModelSerializer):
    n_herramientas = serializers.SerializerMethodField()

    def get_n_herramientas(self, obj):
        return getattr(obj, 'n_herramientas', None)

    class Meta:
        model = Obra
        fields = '__all__'

    def validate(self, attrs):
        inicio = attrs.get('fecha_inicio') or getattr(self.instance, 'fecha_inicio', None)
        cierre = attrs.get('fecha_estimada_cierre') or getattr(self.instance, 'fecha_estimada_cierre', None)
        if inicio and cierre and cierre < inicio:
            raise serializers.ValidationError(
                {'fecha_estimada_cierre': 'La fecha estimada de cierre no puede ser anterior a la fecha de inicio.'}
            )
        return attrs


class ContratistaSerializer(serializers.ModelSerializer):
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)

    class Meta:
        model = Contratista
        fields = '__all__'


class CategoriaHerramientaSerializer(serializers.ModelSerializer):
    n_herramientas = serializers.SerializerMethodField()

    def get_n_herramientas(self, obj):
        return getattr(obj, 'n_herramientas', None)

    class Meta:
        model = CategoriaHerramienta
        fields = '__all__'

    def validate_frecuencia_mantenimiento_horas(self, value):
        if value < 1:
            raise serializers.ValidationError('La frecuencia de mantenimiento debe ser al menos 1 hora.')
        return value

    def validate_dias_maximo_prestamo(self, value):
        if value < 1:
            raise serializers.ValidationError('Los días máximos de préstamo deben ser al menos 1.')
        return value


class HerramientaSerializer(serializers.ModelSerializer):
    categoria_nombre = serializers.CharField(source='categoria.nombre', read_only=True)
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)
    obra_nombre = serializers.CharField(source='obra_actual.nombre', read_only=True, default=None)

    class Meta:
        model = Herramienta
        fields = '__all__'

    def validate_valor_reposicion(self, value):
        if value < 0:
            raise serializers.ValidationError('El valor de reposición no puede ser negativo.')
        return value

    def validate_horas_uso_acumuladas(self, value):
        if value < 0:
            raise serializers.ValidationError('Las horas de uso acumuladas no pueden ser negativas.')
        return value


class ItemPrestamoSerializer(serializers.ModelSerializer):
    herramienta_nombre = serializers.CharField(source='herramienta.nombre', read_only=True)
    herramienta_codigo = serializers.CharField(source='herramienta.codigo_inventario', read_only=True)

    class Meta:
        model = ItemPrestamo
        fields = '__all__'


class PrestamoHerramientaSerializer(serializers.ModelSerializer):
    """
    Préstamo / guía de despacho. Al crear, recibe la lista de herramientas a
    entregar (`herramientas`, solo escritura) y en una única transacción:
    crea el préstamo, un ItemPrestamo por herramienta con su horómetro inicial
    y deja cada herramienta EN_USO asignada a la obra.
    """

    contratista_nombre = serializers.CharField(source='contratista.razon_social', read_only=True)
    contratista_estado = serializers.CharField(source='contratista.estado', read_only=True)
    obra_nombre = serializers.CharField(source='obra.nombre', read_only=True)
    responsable_username = serializers.CharField(source='responsable_despacho.username', read_only=True)
    items = ItemPrestamoSerializer(many=True, read_only=True)
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)
    herramientas = serializers.PrimaryKeyRelatedField(
        queryset=Herramienta.objects.all(), many=True, write_only=True, required=False
    )
    codigo_prestamo = serializers.CharField(max_length=30, required=False)

    class Meta:
        model = PrestamoHerramienta
        fields = '__all__'
        read_only_fields = ('responsable_despacho', 'estado', 'fecha_real_devolucion', 'fecha_prestamo')

    def validate(self, attrs):
        contratista = attrs.get('contratista')
        if contratista and contratista.estado == 'BLOQUEADO_MOROSIDAD':
            raise serializers.ValidationError(
                {'contratista': f"El contratista '{contratista.razon_social}' está BLOQUEADO POR MOROSIDAD. Despacho denegado."}
            )
        if contratista and contratista.estado == 'SUSPENDIDO':
            raise serializers.ValidationError(
                {'contratista': f"El contratista '{contratista.razon_social}' está SUSPENDIDO. Despacho denegado."}
            )
        fecha_devolucion = attrs.get('fecha_pactada_devolucion')
        if not self.instance and fecha_devolucion and fecha_devolucion < timezone.now().date():
            raise serializers.ValidationError(
                {'fecha_pactada_devolucion': 'La fecha pactada de devolución no puede ser anterior a hoy.'}
            )
        if not self.instance:
            herramientas = attrs.get('herramientas') or []
            if not herramientas:
                raise serializers.ValidationError(
                    {'herramientas': 'Debes seleccionar al menos una herramienta para el despacho.'}
                )
            no_disponibles = [h.codigo_inventario for h in herramientas if h.estado != 'DISPONIBLE']
            if no_disponibles:
                raise serializers.ValidationError(
                    {'herramientas': f"No están disponibles: {', '.join(no_disponibles)}."}
                )
            if not (attrs.get('firma_digital_entrega') or '').strip():
                raise serializers.ValidationError(
                    {'firma_digital_entrega': 'La firma del receptor es obligatoria.'}
                )
        else:
            attrs.pop('herramientas', None)
        return attrs

    def create(self, validated_data):
        herramientas = validated_data.pop('herramientas')
        if not validated_data.get('codigo_prestamo'):
            hoy = timezone.now().strftime('%Y%m%d')
            validated_data['codigo_prestamo'] = (
                f"PREST-{hoy}-{PrestamoHerramienta.objects.count() + 1:04d}"
            )
        with transaction.atomic():
            prestamo = PrestamoHerramienta.objects.create(estado='ACTIVO', **validated_data)
            for herramienta in Herramienta.objects.select_for_update().filter(
                pk__in=[h.pk for h in herramientas]
            ):
                if herramienta.estado != 'DISPONIBLE':
                    raise serializers.ValidationError(
                        {'herramientas': f'{herramienta.codigo_inventario} ya no está disponible.'}
                    )
                ItemPrestamo.objects.create(
                    prestamo=prestamo,
                    herramienta=herramienta,
                    horas_uso_iniciales=herramienta.horas_uso_acumuladas,
                )
                herramienta.estado = 'EN_USO'
                herramienta.obra_actual = prestamo.obra
                herramienta.bodega_actual = f'En obra: {prestamo.obra.nombre}'
                herramienta.save(update_fields=['estado', 'obra_actual', 'bodega_actual'])
        return prestamo


class ItemDevolucionSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    horas_uso_finales = serializers.IntegerField(min_value=0)
    observaciones = serializers.CharField(required=False, allow_blank=True, default='')


class DevolucionInputSerializer(serializers.Serializer):
    """Datos del acta de devolución que envía el frontend."""

    entregado_por_nombre = serializers.CharField(max_length=120)
    entregado_por_rut = serializers.CharField(max_length=15)
    firma_digital_devolucion = serializers.CharField()
    costo_penalizacion = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0, default=0)
    observaciones_recepcion = serializers.CharField(required=False, allow_blank=True, default='')
    items = ItemDevolucionSerializer(many=True, required=False, default=list)


class DevolucionActaSerializer(serializers.ModelSerializer):
    prestamo_folio = serializers.CharField(source='prestamo.codigo_prestamo', read_only=True)
    recibido_por_username = serializers.CharField(source='recibido_por.username', read_only=True)

    class Meta:
        model = DevolucionActa
        fields = '__all__'
        read_only_fields = ('recibido_por',)


class MantenimientoPreventivoSerializer(serializers.ModelSerializer):
    herramienta_nombre = serializers.CharField(source='herramienta.nombre', read_only=True)
    herramienta_codigo = serializers.CharField(source='herramienta.codigo_inventario', read_only=True)
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)
    tipo_display = serializers.CharField(source='get_tipo_display', read_only=True)
    codigo_orden = serializers.CharField(max_length=40, required=False)
    horas_al_momento = serializers.IntegerField(min_value=0, required=False)

    class Meta:
        model = MantenimientoPreventivo
        fields = '__all__'
        read_only_fields = ('fecha_ejecucion',)

    def validate_costo(self, value):
        if value < 0:
            raise serializers.ValidationError('El costo no puede ser negativo.')
        return value

    def validate(self, attrs):
        herramienta = attrs.get('herramienta')
        if not self.instance and herramienta and herramienta.estado in ('EN_USO', 'DADO_DE_BAJA'):
            raise serializers.ValidationError(
                {'herramienta': f'{herramienta.codigo_inventario} está {herramienta.get_estado_display()}; no puede ingresar a taller.'}
            )
        return attrs

    def create(self, validated_data):
        herramienta = validated_data['herramienta']
        validated_data.setdefault('horas_al_momento', herramienta.horas_uso_acumuladas)
        if not validated_data.get('codigo_orden'):
            validated_data['codigo_orden'] = (
                f"MTO-{herramienta.codigo_inventario}-{timezone.now().strftime('%Y%m%d%H%M%S')}"
            )
        validated_data.setdefault('estado', 'EN_PROCESO')
        with transaction.atomic():
            mto = super().create(validated_data)
            herramienta.estado = 'MANTENIMIENTO'
            herramienta.save(update_fields=['estado'])
        return mto


class AlertaMorosidadSerializer(serializers.ModelSerializer):
    contratista_nombre = serializers.CharField(source='contratista.razon_social', read_only=True)
    contratista_rut = serializers.CharField(source='contratista.rut', read_only=True)
    prestamo_folio = serializers.CharField(source='prestamo.codigo_prestamo', read_only=True)
    gravedad_display = serializers.CharField(source='get_gravedad_display', read_only=True)

    class Meta:
        model = AlertaMorosidad
        fields = '__all__'


class RegistroAuditoriaSerializer(serializers.ModelSerializer):
    accion_display = serializers.CharField(source='get_accion_display', read_only=True)
    modulo_display = serializers.CharField(source='get_modulo_display', read_only=True)
    integro = serializers.SerializerMethodField()

    class Meta:
        model = RegistroAuditoria
        fields = (
            'id', 'fecha_hora', 'usuario_nombre', 'accion', 'accion_display', 'modulo',
            'modulo_display', 'identificador_objeto', 'descripcion_detalle', 'ip_origen',
            'hash_integridad', 'integro',
        )

    def get_integro(self, obj):
        """Recalcula el SHA-256 del registro y lo compara con el guardado (detecta alteraciones)."""
        return obj.hash_integridad == obj.calcular_hash()


class UsuarioSerializer(serializers.ModelSerializer):
    rol = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'is_staff', 'is_superuser', 'is_active', 'date_joined', 'last_login', 'rol')

    def get_rol(self, obj):
        if obj.is_superuser:
            return 'Administrador'
        if obj.is_staff:
            return 'Jefe de bodega'
        return 'Operador'
