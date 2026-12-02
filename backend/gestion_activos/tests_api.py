from datetime import date, timedelta

from django.contrib.auth.models import User
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import CategoriaHerramienta, Contratista, Herramienta, Obra, PrestamoHerramienta, RegistroAuditoria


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


class FlujoOperativoApiTests(APITestCase):
    """Flujo completo por la API: despacho con firma, devolución, mantenimiento, morosidad y auditoría."""

    def setUp(self):
        self.operador = User.objects.create_user('operador_flujo', 'op@buildcorp.cl', 'PasswordFuerte2026!')
        self.admin = User.objects.create_superuser('admin_flujo', 'adm@buildcorp.cl', 'AdminPassword2026!')
        self.categoria = CategoriaHerramienta.objects.create(nombre='Perforación', frecuencia_mantenimiento_horas=100)
        self.obra = Obra.objects.create(
            codigo='OBR-F1', nombre='Puente Cautín', direccion='Ruta 5 Sur km 670',
            supervisor_nombre='Laura Díaz', supervisor_telefono='+56922223333',
            fecha_inicio=date.today(), fecha_estimada_cierre=date.today() + timedelta(days=60),
        )
        self.contratista = Contratista.objects.create(
            rut='77.111.222-3', razon_social='Montajes Norte SpA', representante_legal='Pedro Lagos',
            email='pl@montajes.cl', telefono='+56944445555',
        )
        self.h1 = Herramienta.objects.create(codigo_inventario='TAL-01', nombre='Taladro', categoria=self.categoria,
                                             marca='DeWalt', modelo='DCD996', horas_uso_acumuladas=10,
                                             horas_proximo_mantenimiento=100)
        self.h2 = Herramienta.objects.create(codigo_inventario='SIE-01', nombre='Sierra', categoria=self.categoria,
                                             marca='Makita', modelo='HS7601', horas_uso_acumuladas=90,
                                             horas_proximo_mantenimiento=100)

    def _login(self, user):
        self.client.force_authenticate(user=user)

    def _despachar(self, herramientas):
        return self.client.post('/api/prestamos/', {
            'contratista': self.contratista.id, 'obra': self.obra.id,
            'fecha_pactada_devolucion': str(date.today() + timedelta(days=7)),
            'receptor_nombre': 'Juan Soto', 'receptor_rut': '15.222.333-4',
            'firma_digital_entrega': 'data:image/png;base64,FIRMA', 'herramientas': herramientas,
        }, format='json')

    def test_despacho_asigna_herramientas_y_audita(self):
        self._login(self.operador)
        resp = self._despachar([self.h1.id, self.h2.id])
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        self.assertTrue(resp.data['codigo_prestamo'].startswith('PREST-'))
        self.assertEqual(len(resp.data['items']), 2)
        self.h1.refresh_from_db()
        self.assertEqual(self.h1.estado, 'EN_USO')
        self.assertEqual(self.h1.obra_actual, self.obra)
        self.assertTrue(RegistroAuditoria.objects.filter(accion='DESPACHO_PRESTAMO', usuario=self.operador).exists())

        # La misma herramienta no puede despacharse dos veces
        resp_dup = self._despachar([self.h1.id])
        self.assertEqual(resp_dup.status_code, status.HTTP_400_BAD_REQUEST)

    def test_despacho_sin_herramientas_o_sin_firma_retorna_400(self):
        self._login(self.operador)
        self.assertEqual(self._despachar([]).status_code, status.HTTP_400_BAD_REQUEST)
        resp = self.client.post('/api/prestamos/', {
            'contratista': self.contratista.id, 'obra': self.obra.id,
            'fecha_pactada_devolucion': str(date.today() + timedelta(days=7)),
            'receptor_nombre': 'Juan', 'receptor_rut': '1-9', 'firma_digital_entrega': '  ',
            'herramientas': [self.h1.id],
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_contratista_bloqueado_no_recibe_despacho(self):
        self.contratista.bloquear_por_morosidad('Prueba')
        self._login(self.operador)
        resp = self._despachar([self.h1.id])
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('contratista', resp.data)

    def test_devolucion_cierra_prestamo_y_dispara_mantenimiento(self):
        self._login(self.operador)
        prestamo_id = self._despachar([self.h1.id, self.h2.id]).data['id']
        items = {i['herramienta_codigo']: i['id'] for i in self.client.get(f'/api/prestamos/{prestamo_id}/').data['items']}

        resp = self.client.post(f'/api/prestamos/{prestamo_id}/devolver/', {
            'entregado_por_nombre': 'Juan Soto', 'entregado_por_rut': '15.222.333-4',
            'firma_digital_devolucion': 'data:image/png;base64,FIRMA2', 'costo_penalizacion': '0',
            'items': [
                {'id': items['TAL-01'], 'horas_uso_finales': 30},
                {'id': items['SIE-01'], 'horas_uso_finales': 120},
            ],
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.data)
        self.assertEqual(resp.data['prestamo']['estado'], 'DEVUELTO')
        self.assertEqual(len(resp.data['mantenimientos_generados']), 1)

        self.h1.refresh_from_db(); self.h2.refresh_from_db()
        self.assertEqual((self.h1.estado, self.h1.horas_uso_acumuladas), ('DISPONIBLE', 30))
        self.assertEqual(self.h2.estado, 'MANTENIMIENTO')
        self.assertIsNone(self.h1.obra_actual)

        # No se puede devolver dos veces
        resp2 = self.client.post(f'/api/prestamos/{prestamo_id}/devolver/', {
            'entregado_por_nombre': 'x', 'entregado_por_rut': '1-9', 'firma_digital_devolucion': 'f',
        }, format='json')
        self.assertEqual(resp2.status_code, status.HTTP_409_CONFLICT)

    def test_devolucion_rechaza_horometro_menor_al_inicial(self):
        self._login(self.operador)
        prestamo_id = self._despachar([self.h1.id]).data['id']
        item_id = self.client.get(f'/api/prestamos/{prestamo_id}/').data['items'][0]['id']
        resp = self.client.post(f'/api/prestamos/{prestamo_id}/devolver/', {
            'entregado_por_nombre': 'Juan', 'entregado_por_rut': '1-9', 'firma_digital_devolucion': 'f',
            'items': [{'id': item_id, 'horas_uso_finales': 5}],
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.h1.refresh_from_db()
        self.assertEqual(self.h1.estado, 'EN_USO')  # rollback: nada cambió

    def test_devolucion_con_observaciones_queda_observada(self):
        self._login(self.operador)
        prestamo_id = self._despachar([self.h1.id]).data['id']
        resp = self.client.post(f'/api/prestamos/{prestamo_id}/devolver/', {
            'entregado_por_nombre': 'Juan', 'entregado_por_rut': '1-9', 'firma_digital_devolucion': 'f',
            'costo_penalizacion': '15000', 'observaciones_recepcion': 'Carcasa trizada',
        }, format='json')
        self.assertEqual(resp.data['prestamo']['estado'], 'DEVUELTO_OBSERVADO')

    def test_prestamo_activo_no_se_puede_borrar(self):
        self._login(self.operador)
        prestamo_id = self._despachar([self.h1.id]).data['id']
        self._login(self.admin)
        self.assertEqual(self.client.delete(f'/api/prestamos/{prestamo_id}/').status_code, status.HTTP_409_CONFLICT)

    def test_mantenimiento_manual_y_cierre(self):
        self._login(self.operador)
        resp = self.client.post('/api/mantenimientos/', {
            'herramienta': self.h1.id, 'tipo': 'CORRECTIVO', 'fecha_programada': str(date.today()),
            'tecnico_responsable': 'Taller Temuco', 'descripcion_trabajo': 'Cambio de carbones',
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        self.h1.refresh_from_db()
        self.assertEqual(self.h1.estado, 'MANTENIMIENTO')

        resp_fin = self.client.post(f"/api/mantenimientos/{resp.data['id']}/finalizar/", {'costo': 35000}, format='json')
        self.assertEqual(resp_fin.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_fin.data['estado'], 'COMPLETADO')
        self.h1.refresh_from_db()
        self.assertEqual(self.h1.estado, 'DISPONIBLE')
        self.assertEqual(self.h1.horas_proximo_mantenimiento, 110)

    def test_morosidad_bloquea_contratista_y_alerta_se_resuelve(self):
        prestamo = PrestamoHerramienta.objects.create(
            codigo_prestamo='PRES-VENC', contratista=self.contratista, obra=self.obra,
            fecha_pactada_devolucion=date.today() - timedelta(days=3), responsable_despacho=self.operador,
            receptor_nombre='Juan', receptor_rut='1-9', firma_digital_entrega='f',
        )
        self._login(self.admin)
        dash = self.client.get('/api/dashboard/')
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        self.assertEqual(dash.data['prestamos']['morosos'], 1)
        self.contratista.refresh_from_db()
        self.assertEqual(self.contratista.estado, 'BLOQUEADO_MOROSIDAD')

        alerta_id = dash.data['alertas_pendientes'][0]['id']
        self._login(self.operador)
        self.assertEqual(self.client.post(f'/api/alertas/{alerta_id}/resolver/').status_code, status.HTTP_403_FORBIDDEN)
        self._login(self.admin)
        self.assertEqual(self.client.post(f'/api/alertas/{alerta_id}/resolver/').status_code, status.HTTP_200_OK)
        self.contratista.refresh_from_db()
        self.assertEqual(self.contratista.estado, 'HABILITADO')
        prestamo.refresh_from_db()
        self.assertEqual(prestamo.estado, 'VENCIDO_MOROSO')

    def test_auditoria_solo_admin_y_hash_integro(self):
        self._login(self.operador)
        self.client.post('/api/obras/', {
            'codigo': 'OBR-AUD', 'nombre': 'Obra auditada', 'direccion': 'Temuco',
            'supervisor_nombre': 'Ana', 'supervisor_telefono': '+569', 'fecha_inicio': str(date.today()),
            'fecha_estimada_cierre': str(date.today()),
        }, format='json')
        self.assertEqual(self.client.get('/api/auditoria/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get('/api/usuarios/').status_code, status.HTTP_403_FORBIDDEN)

        self._login(self.admin)
        resp = self.client.get('/api/auditoria/?modulo=OBRAS')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['total'], 1)
        registro = resp.data['results'][0]
        self.assertEqual(registro['accion'], 'CREACION')
        self.assertEqual(registro['usuario_nombre'], 'operador_flujo')
        self.assertTrue(registro['integro'])

        # Alterar el registro directamente en la BD rompe la verificación del hash
        RegistroAuditoria.objects.filter(pk=registro['id']).update(descripcion_detalle='alterado')
        self.assertFalse(self.client.get(f"/api/auditoria/{registro['id']}/").data['integro'])

        # La bitácora es de solo lectura incluso para el administrador
        self.assertEqual(self.client.delete(f"/api/auditoria/{registro['id']}/").status_code,
                         status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_borrar_obra_con_prestamos_retorna_409(self):
        self._login(self.operador)
        self._despachar([self.h1.id])
        self._login(self.admin)
        self.assertEqual(self.client.delete(f'/api/obras/{self.obra.id}/').status_code, status.HTTP_409_CONFLICT)

    def test_usuarios_muestra_roles_sin_password(self):
        self._login(self.admin)
        resp = self.client.get('/api/usuarios/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        roles = {u['username']: u['rol'] for u in resp.data}
        self.assertEqual(roles['admin_flujo'], 'Administrador')
        self.assertEqual(roles['operador_flujo'], 'Operador')
        self.assertNotIn('password', resp.data[0])
