# Teoría de Criptografía y Almacenamiento Seguro de Contraseñas

## 1. Función Hash y sus Propiedades
Una **función hash criptográfica** transforma una entrada de longitud arbitraria en una cadena de longitud fija (*digest*). Sus propiedades clave son:
- **Determinismo:** la misma entrada siempre produce el mismo hash.
- **Unidireccionalidad (preimagen):** es computacionalmente inviable recuperar la entrada original a partir del hash.
- **Resistencia a colisiones:** es inviable encontrar dos entradas distintas que generen el mismo hash.
- **Efecto avalancha:** cambiar un solo bit de la entrada altera completamente el hash resultante.

## 2. Hash vs Cifrado vs Codificación
| Concepto | Propósito | ¿Es reversible? | Ejemplo en el proyecto |
|---|---|---|---|
| **Hash** | Verificar integridad o almacenar contraseñas | No (unidireccional) | `Argon2id` para contraseñas; `SHA-256` en `RegistroAuditoria.hash_integridad` |
| **Cifrado** | Confidencialidad de datos en tránsito o reposo | Sí (con la clave) | TLS (`sslmode=require`) hacia RDS; AES-256 en S3 y KMS en RDS |
| **Codificación** | Representar datos para transporte/formato | Sí (sin clave, es público) | Base64 en el payload de tokens JWT o firmas digitales |

## 3. ¿Por qué MD5 y SHA-1/2/3 no sirven solos para contraseñas?
- **MD5:** Roto criptográficamente (colisiones triviales) y extremadamente rápido; permite probar miles de millones de contraseñas por segundo con GPU.
- **SHA-1:** Obsoleto por colisiones demostradas (SHAttered, 2017).
- **SHA-2 (SHA-256) y SHA-3:** Seguros para integridad de archivos, firmas digitales y certificados (como nuestro `hash_integridad` en auditoría), **pero no para contraseñas**, porque están diseñados para ser muy rápidos en hardware, lo que facilita ataques de fuerza bruta por GPU/ASIC.

## 4. Salt y Funciones Adaptativas (Argon2 y PBKDF2)
- **Salt:** Valor aleatorio único generado por cada usuario al crear o cambiar su contraseña. Se concatena antes de calcular el hash y se guarda junto a él. Impide ataques con *rainbow tables* y evita que dos usuarios con la misma contraseña tengan el mismo hash.
- **Cómo guarda Django las contraseñas (`PASSWORD_HASHERS`):**
  Django almacena el formato `<algoritmo>$<parámetros>$<salt>$<hash>`. En este proyecto configuramos **Argon2** (`Argon2PasswordHasher`) como principal y **PBKDF2** (`PBKDF2PasswordHasher`) como respaldo.
  - **Argon2id** (usado en `demo_password_hash.py`: `argon2$argon2id$v=19$m=102400,t=2,p=8$...`) es *memory-hard*: exige mucha memoria RAM además de CPU, encareciendo enormemente los ataques masivos con GPU/ASIC.
  - **PBKDF2-SHA256** aplica decenas de miles de iteraciones para hacer lento cada intento de fuerza bruta.
