# Respaldos y Recuperación en RDS PostgreSQL (`eva4-db`)

## 1. Respaldo Automático vs Snapshot Manual
- **Respaldo automático:** Lo gestiona AWS RDS diariamente dentro de la ventana configurada (`07:15-07:45 UTC`) y se retiene por `BackupRetentionPeriod = 7 días`. Además, habilita el registro continuo de transacciones (WAL) para recuperación a un punto en el tiempo (*Point-in-Time Recovery*, PITR). Se elimina automáticamente si se borra la instancia RDS (salvo que se indique snapshot final).
- **Snapshot manual (`eva4-snapshot-manual-202611261444`):** Lo dispara el administrador bajo demanda (antes de migraciones o cambios críticos). Permanece almacenado indefinidamente hasta que el usuario lo elimine de forma explícita, y hereda el cifrado KMS de la instancia (`Encrypted: true`).

## 2. Opciones de Recuperación
- **Restaurar desde Snapshot:** Crea una nueva instancia RDS a partir de un snapshot manual o automático específico.
- **Recuperación a un punto en el tiempo (PITR):** Permite restaurar una nueva instancia RDS al estado exacto de cualquier segundo dentro del período de retención (últimos 7 días), combinando el último respaldo automático con los logs transaccionales.

## 3. Respaldo programado cada 7 horas (Arquitectura)
RDS no posee un parámetro nativo para programar respaldos cada 7 horas (su respaldo automático es diario). Para cumplir una política de respaldo cada 7 horas se utiliza:
1. **Amazon EventBridge Scheduler** con expresión `rate(7 hours)`.
2. **AWS Lambda** (con rol de ejecución que tenga permiso `rds:CreateDBSnapshot`) que invoca `boto3.client('rds').create_db_snapshot(...)` con un identificador único basado en la fecha/hora.

## 4. Monitoreo en CloudWatch: Métricas vs Logs vs Alarmas
- **Métricas:** Series temporales numéricas (ej. `CPUUtilization` de la EC2 `i-03489c5295f08c420`, `EBSReadOps`, `EBSWriteOps`).
- **Logs:** Registros textuales detallados de eventos o solicitudes (ej. logs de Gunicorn/Django o Nginx).
- **Alarmas (`eva4-cpu-alta`):** Reglas que evalúan una métrica en el tiempo (ej. `CPUUtilization > 70%` durante 2 períodos de 5 minutos) y disparan una notificación vía **Amazon SNS** al correo configurado.
