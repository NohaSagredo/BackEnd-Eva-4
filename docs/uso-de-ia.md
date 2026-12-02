# Uso de Inteligencia Artificial y Validación Técnica

En el desarrollo de la Evaluación 4 se utilizó asistencia de IA para acelerar la configuración de seguridad, infraestructura AWS y pruebas. Toda recomendación de seguridad fue contrastada con documentación oficial antes de aplicarla.

## Recomendación 1: Usar `Argon2PasswordHasher` como hasher principal en Django
- **Qué recomendó la IA:** Configurar `PASSWORD_HASHERS` en `settings.py` poniendo `Argon2PasswordHasher` primero y `PBKDF2PasswordHasher` como respaldo, instalando `argon2-cffi`.
- **Contraste con documentación oficial:**
  - Documentación oficial de Django (*Password management in Django*): [https://docs.djangoproject.com/en/stable/topics/auth/passwords/#using-argon2-with-django](https://docs.djangoproject.com/en/stable/topics/auth/passwords/#using-argon2-with-django) — confirma que Django soporta Argon2 mediante `argon2-cffi` y lo recomienda como el algoritmo más fuerte disponible.
  - OWASP *Password Storage Cheat Sheet*: [https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) — recomienda Argon2id como primera opción frente a PBKDF2/bcrypt.
- **Decisión:** **Aplicada.** Se configuró en `backend/buildcorp_core/settings.py` y se verificó con `scripts/demo_password_hash.py` (`argon2$argon2id$...`).

## Recomendación 2: No exponer RDS públicamente y exigir TLS (`sslmode=require`)
- **Qué recomendó la IA:** Crear la instancia RDS con `--no-publicly-accessible`, `--storage-encrypted`, un Security Group dedicado (`eva4-sg-rds`) que solo acepte el puerto `5432` desde el Security Group de la EC2 backend (`eva4-sg-backend`), y configurar `sslmode=require` en Django.
- **Contraste con documentación oficial:**
  - AWS RDS *Security best practices*: [https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html) y [https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html) — confirman el uso de KMS para cifrado en reposo, aislamiento por Security Groups sin acceso público y TLS para cifrado en tránsito.
- **Decisión:** **Aplicada.** Se verificó `Encrypted: true`, `Public: false` y `SELECT ssl FROM pg_stat_ssl` devolviendo `(True,)` desde la EC2 backend.

## Recomendación 3: Evaluar `CORS_ALLOW_ALL_ORIGINS = True` para evitar problemas en el frontend
- **Qué recomendó/evaluó inicialmente la IA:** Permitir todos los orígenes (`*`) si el frontend cambiaba de IP en AWS Academy.
- **Contraste con documentación oficial:**
  - OWASP *Cross-Origin Resource Sharing*: [https://owasp.org/www-community/attacks/CORS_OriginHeaderScrutiny](https://owasp.org/www-community/attacks/CORS_OriginHeaderScrutiny) — advierte contra políticas permisivas de CORS en producción.
- **Decisión:** **Descartada para producción.** Se usó `CORS_ALLOWED_ORIGINS` explícito apuntando únicamente a la IP de la EC2 frontend (`http://184.73.67.44`) y `http://localhost:5173`.
