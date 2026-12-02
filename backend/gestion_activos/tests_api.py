from datetime import date, timedelta

from django.contrib.auth.models import User
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import CategoriaHerramienta, Contratista, Herramienta, Obra, PrestamoHerramienta


class ApiSeguridadYCrudTests(APITestCase):
    def setUp(self):
        self.user_a = User.objects.create_user(
            username='operador_a',
            email='a@buildcorp.cl',
            password='PasswordFuerte2026!',
        )
        self.user_b = User.objects.create_user(
            username='operador_b',
            email='b@buildcorp.cl',
            password='PasswordFuerte2026!',
        )
        self.admin = User.objects.create_superuser(
            username='admin_eva4',
            email='admin@buildcorp.cl',
            password='AdminPassword2026!',
        )

        self.categoria = CategoriaHerramienta.objects.create(
            nombre='Demolición Eléctrica',
            frecuencia_mantenimiento_horas=100,
            dias_maximo_prestamo=10,
        )
        self.obra = Obra.objects.create(
            codigo='OBR-001',
            nombre='Edificio Araucanía',
            direccion='Av. Alemania 1200, Temuco',
            supervisor_nombre='Carlos Pérez',
            supervisor_telefono='+56911112222',
            fecha_inicio=date.today(),
            fecha_estimada_cierre=date.today() + timedelta(days=90),
        )
        self.contratista = Contratista.objects.create(
            rut='76.123.456-7',
            razon_social='Constructora Sur Ltda.',
            representante_legal='Ana Gómez',
            email='contacto@sur.cl',
            telefono='+56933334444',
        )
        self.herramienta = Herramienta.objects.create(
            codigo_inventario='HERR-001',
            nombre='Rotomartillo Bosch GBH',
            categoria=self.categoria,
            marca='Bosch',
            modelo='GBH 2-26',
            valor_reposicion=250000,
        )
        self.prestamo_a = PrestamoHerramienta.objects.create(
            codigo_prestamo='PRES-001',
            contratista=self.contratista,
            obra=self.obra,
            fecha_pactada_devolucion=date.today() + timedelta(days=5),
            responsable_despacho=self.user_a,
            receptor_nombre='Juan Soto',
            receptor_rut='15.222.333-4',
            firma_digital_entrega='data:image/png;base64,TEST',
        )

    def _autenticar(self, username, password):
        resp = self.client.post(
            reverse('token_obtain_pair'),
            {'username': username, 'password': password},
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        token = resp.data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_acceso_sin_token_retorna_401(self):
        resp = self.client.get('/api/herramientas/')
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_registro_usuario_y_hash_argon2(self):
        resp = self.client.post(
            '/api/auth/register/',
            {
                'username': 'nuevo_usuario',
                'email': 'nuevo@buildcorp.cl',
                'password': 'ClaveSegura2026!#',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username='nuevo_usuario')
        self.assertTrue(user.password.startswith('argon2$'))

    def test_crud_herramientas_autenticado(self):
        self._autenticar('operador_a', 'PasswordFuerte2026!')

        # Listar
        resp_list = self.client.get('/api/herramientas/')
        self.assertEqual(resp_list.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp_list.data), 1)

        # Crear
        resp_create = self.client.post(
            '/api/herramientas/',
            {
                'codigo_inventario': 'HERR-002',
                'nombre': 'Esmeril Angular Makita',
                'categoria': self.categoria.id,
                'marca': 'Makita',
                'modelo': 'GA4530',
                'valor_reposicion': '85000.00',
            },
            format='json',
        )
        self.assertEqual(resp_create.status_code, status.HTTP_201_CREATED)
        nuevo_id = resp_create.data['id']

        # Actualizar
        resp_patch = self.client.patch(
            f'/api/herramientas/{nuevo_id}/',
            {'bodega_actual': 'Bodega Temuco Sur'},
            format='json',
        )
        self.assertEqual(resp_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_patch.data['bodega_actual'], 'Bodega Temuco Sur')

        # Borrar como operador normal -> 403
        resp_del_user = self.client.delete(f'/api/herramientas/{nuevo_id}/')
        self.assertEqual(resp_del_user.status_code, status.HTTP_403_FORBIDDEN)

        # Borrar como admin -> 204
        self._autenticar('admin_eva4', 'AdminPassword2026!')
        resp_del_admin = self.client.delete(f'/api/herramientas/{nuevo_id}/')
        self.assertEqual(resp_del_admin.status_code, status.HTTP_204_NO_CONTENT)

    def test_validacion_valor_negativo_retorna_400(self):
        self._autenticar('operador_a', 'PasswordFuerte2026!')
        resp = self.client.post(
            '/api/herramientas/',
            {
                'codigo_inventario': 'HERR-ERR',
                'nombre': 'Taladro Inválido',
                'categoria': self.categoria.id,
                'marca': 'DeWalt',
                'modelo': 'DCD771',
                'valor_reposicion': '-5000.00',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_acceso_a_prestamo_ajeno_retorna_403(self):
        self._autenticar('operador_b', 'PasswordFuerte2026!')

        # En listado solo ve los suyos (0)
        resp_list = self.client.get('/api/prestamos/')
        self.assertEqual(resp_list.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp_list.data), 0)

        # Acceso directo a préstamo de operador_a -> 403 Forbidden
        resp_detail = self.client.get(f'/api/prestamos/{self.prestamo_a.id}/')
        self.assertEqual(resp_detail.status_code, status.HTTP_403_FORBIDDEN)

        resp_patch = self.client.patch(
            f'/api/prestamos/{self.prestamo_a.id}/',
            {'observaciones_entrega': 'Intento no autorizado'},
            format='json',
        )
        self.assertEqual(resp_patch.status_code, status.HTTP_403_FORBIDDEN)


class CabecerasSeguridadTests(APITestCase):
    """Verifica la corrección de las alertas ZAP de cabeceras (evidencia 16)."""

    def test_cabeceras_base_presentes(self):
        response = self.client.get(reverse('api_health'))
        self.assertEqual(response['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(response['X-Frame-Options'], 'DENY')
        self.assertIn("frame-ancestors 'none'", response['Content-Security-Policy'])

    @override_settings(HSTS_BEHIND_PROXY_SECONDS=31536000)
    def test_hsts_activo_detras_de_proxy_https(self):
        response = self.client.get(reverse('api_health'))
        self.assertEqual(response['Strict-Transport-Security'], 'max-age=31536000')

    @override_settings(HSTS_BEHIND_PROXY_SECONDS=0)
    def test_hsts_desactivado_en_desarrollo_local(self):
        response = self.client.get(reverse('api_health'))
        self.assertNotIn('Strict-Transport-Security', response)
