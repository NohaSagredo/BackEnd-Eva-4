from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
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
    contratista_nombre = serializers.CharField(source='contratista.razon_social', read_only=True)
    obra_nombre = serializers.CharField(source='obra.nombre', read_only=True)
    responsable_username = serializers.CharField(source='responsable_despacho.username', read_only=True)
    items = ItemPrestamoSerializer(many=True, read_only=True)
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)

    class Meta:
        model = PrestamoHerramienta
        fields = '__all__'
        read_only_fields = ('responsable_despacho',)

    def validate(self, attrs):
        contratista = attrs.get('contratista')
        if contratista and contratista.estado == 'BLOQUEADO_MOROSIDAD':
            raise serializers.ValidationError(
                {'contratista': f"El contratista '{contratista.razon_social}' está BLOQUEADO POR MOROSIDAD. Despacho denegado."}
            )
        fecha_devolucion = attrs.get('fecha_pactada_devolucion')
        if not self.instance and fecha_devolucion and fecha_devolucion < timezone.now().date():
            raise serializers.ValidationError(
                {'fecha_pactada_devolucion': 'La fecha pactada de devolución no puede ser anterior a hoy.'}
            )
        return attrs


class DevolucionActaSerializer(serializers.ModelSerializer):
    class Meta:
        model = DevolucionActa
        fields = '__all__'


class MantenimientoPreventivoSerializer(serializers.ModelSerializer):
    herramienta_nombre = serializers.CharField(source='herramienta.nombre', read_only=True)
    herramienta_codigo = serializers.CharField(source='herramienta.codigo_inventario', read_only=True)
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)

    class Meta:
        model = MantenimientoPreventivo
        fields = '__all__'


class AlertaMorosidadSerializer(serializers.ModelSerializer):
    contratista_nombre = serializers.CharField(source='contratista.razon_social', read_only=True)
    prestamo_folio = serializers.CharField(source='prestamo.codigo_prestamo', read_only=True)

    class Meta:
        model = AlertaMorosidad
        fields = '__all__'
