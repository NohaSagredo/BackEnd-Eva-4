# Recursos AWS — Evaluación 4

- **Cuenta AWS:** `743830559364`
- **Región:** `us-east-1`
- **VPC por defecto:** `vpc-077e1ee91f452a35a`

## Security Groups
- **`eva4-sg-backend`:** `sg-011831493864fc44b` (SSH 22 desde CloudShell, TCP 8000 y 80)
- **`eva4-sg-frontend`:** `sg-0a9f992f3cc26da50` (HTTP 80 y SSH 22)
- **`eva4-sg-rds`:** `sg-0145b3a6296a9be6e` (PostgreSQL 5432 **solo desde `sg-011831493864fc44b`**)

## RDS PostgreSQL
- **Identificador:** `eva4-db` (`db.t3.micro`, 20 GB, `postgres`, base `eva4`, retención respaldos 7 días)
- **Endpoint:** `eva4-db.cjczdt4ik8ho.us-east-1.rds.amazonaws.com:5432`
- **Cifrado en reposo:** `true` · **Acceso público:** `false`

## S3
- **Bucket:** `eva4-buildcorp-743830559364-us-east-1`
- **Block Public Access:** Todos en `true` · **Cifrado:** `AES256` · **Versionado:** `Enabled`

## EC2
- **`eva4-backend`:** `i-03489c5295f08c420` · IP `44.220.136.92` · DNS `ec2-44-220-136-92.compute-1.amazonaws.com` (IAM Instance Profile: `LabInstanceProfile`)
- **`eva4-frontend`:** `i-09aba71b7a9088329` · IP `98.81.246.17` (las IP públicas cambian al reiniciar el laboratorio; valores del 02-12-2026)
