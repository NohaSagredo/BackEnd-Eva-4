#!/usr/bin/env bash
set -euo pipefail
export AWS_PAGER=""

# ==============================================================================
# Verificación de persistencia en RDS (evidencia 18 / demo funcional)
#
# Uso en la defensa:
#   1. Crea o edita una herramienta desde el frontend React (pasa por API Gateway).
#   2. En CloudShell (con eva4-key.pem): bash aws_cloudshell_verificar_rds.sh
#   3. El registro aparece en la consulta hecha desde la EC2 backend contra RDS,
#      junto con el motor, el host de RDS y el estado TLS de la conexión.
#
# Para guardar la evidencia:
#   bash aws_cloudshell_verificar_rds.sh | tee verificar_persistencia_rds.txt
# ==============================================================================

REGION="us-east-1"
EC2_BACKEND="i-03489c5295f08c420"

[ -f eva4-key.pem ] || { echo "Falta eva4-key.pem en la carpeta actual."; exit 1; }

BACKEND_IP=$(aws ec2 describe-instances --instance-ids "$EC2_BACKEND" --region "$REGION" \
  --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)
echo "=== Verificación de persistencia en RDS desde eva4-backend ($BACKEND_IP) ==="
echo "Fecha: $(date -u '+%Y-%m-%d %H:%M:%S UTC')"

ssh -o StrictHostKeyChecking=no -i eva4-key.pem ubuntu@"${BACKEND_IP}" bash -s <<'REMOTE'
set -euo pipefail
cd ~/eva4/backend
.venv/bin/python manage.py shell <<'PY'
from django.db import connection
from gestion_activos.models import Herramienta

with connection.cursor() as c:
    c.execute("SELECT version()")
    version = c.fetchone()[0].split(",")[0]
    c.execute("SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()")
    ssl = c.fetchone()[0]

print(f"Motor: {connection.vendor} | {version}")
print(f"Host:  {connection.settings_dict['HOST']}")
print(f"TLS activo en la conexión: {ssl}")
print(f"Total de herramientas en RDS: {Herramienta.objects.count()}")
print("Últimas 5 herramientas (más reciente primero):")
for h in Herramienta.objects.order_by('-id')[:5]:
    print(f"  id={h.id} | {h.codigo_inventario} | {h.nombre} | {h.estado} | categoría={h.categoria.nombre}")
PY
REMOTE
