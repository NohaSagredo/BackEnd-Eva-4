"""
Demostración de almacenamiento seguro de contraseñas con Argon2 en Django.
Ejecutar desde la carpeta backend/:
    .venv/bin/python ../scripts/demo_password_hash.py
"""
import os
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent / 'backend'
sys.path.insert(0, str(BASE_DIR))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'buildcorp_core.settings')

import django

django.setup()

from django.conf import settings
from django.contrib.auth.models import User


def main():
    print('PASSWORD_HASHERS activos:')
    for hasher in settings.PASSWORD_HASHERS:
        print(f'  - {hasher}')

    username = 'demo_argon2_eva4'
    password_plana = 'ClaveDemoSegura2026!'
    User.objects.filter(username=username).delete()

    user = User.objects.create_user(
        username=username,
        email='demo@buildcorp.cl',
        password=password_plana,
    )
    user.refresh_from_db()

    print(f'\nUsuario creado: {user.username}')
    print(f'Contraseña ingresada (texto plano): {password_plana}')
    print(f'Campo password en BD:               {user.password}')
    print(f'¿Empieza con argon2$?:              {user.password.startswith("argon2$")}')
    print(f'¿Verificación check_password OK?:   {user.check_password(password_plana)}')


if __name__ == '__main__':
    main()
