#!/usr/bin/env bash
set -euo pipefail
export AWS_PAGER=""

# ==============================================================================
# Carga los datos demo de BuildCorp (seed_buildcorp) en la RDS de producción.
#
# Ejecutar en AWS CloudShell, en la carpeta con eva4-key.pem.
#
# - seed_buildcorp no borra nada: usa update_or_create / get_or_create.
# - El seed trae usuarios con contraseñas débiles de ejemplo (admin, bodega_central,
#   supervisor_obra). En el MISMO proceso Python, apenas termina el seed, se les
#   asigna una contraseña aleatoria fuerte (secrets.token_urlsafe), así nunca
#   quedan expuestas en la API pública. Las nuevas se muestran UNA sola vez.
# - Antes se toma un snapshot manual de RDS como respaldo.
# ==============================================================================

REGION="us-east-1"
EC2_BACKEND="i-03489c5295f08c420"
RDS_ID="eva4-db"
SSH_OPTS=(-o StrictHostKeyChecking=no -i eva4-key.pem)

[ -f eva4-key.pem ] || { echo "Falta eva4-key.pem en la carpeta actual."; exit 1; }
chmod 400 eva4-key.pem

BACKEND_IP=$(aws ec2 describe-instances --instance-ids "$EC2_BACKEND" --region "$REGION" \
  --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)
echo "Backend: $BACKEND_IP"

echo ""
echo "=== 1. Snapshot de RDS antes de cargar datos ==="
SNAP="eva4-db-antes-demo-$(date +%Y%m%d%H%M)"
aws rds create-db-snapshot --db-instance-identifier "$RDS_ID" --db-snapshot-identifier "$SNAP" \
  --region "$REGION" --query 'DBSnapshot.[DBSnapshotIdentifier,Status]' --output text \
  || echo "No se pudo crear el snapshot (AWS Academy puede limitarlo); RDS mantiene sus respaldos automáticos."

echo ""
echo "=== 2. SSH desde la IP actual de CloudShell ==="
MI_IP="$(curl -s https://checkip.amazonaws.com | tr -d '[:space:]')/32"
SG=$(aws ec2 describe-instances --instance-ids "$EC2_BACKEND" --region "$REGION" \
  --query 'Reservations[0].Instances[0].SecurityGroups[0].GroupId' --output text)
aws ec2 authorize-security-group-ingress --group-id "$SG" --protocol tcp --port 22 \
  --cidr "$MI_IP" --region "$REGION" >/dev/null 2>&1 \
  && echo "SSH permitido desde $MI_IP" || echo "La regla SSH desde $MI_IP ya existía"
sleep 3

echo ""
echo "=== 3. Cargando datos demo en RDS y asegurando las cuentas del seed ==="
ssh "${SSH_OPTS[@]}" ubuntu@"${BACKEND_IP}" bash -s <<'REMOTE'
set -euo pipefail
cd ~/eva4/backend
.venv/bin/python manage.py shell <<'PY'
import secrets
from django.core.management import call_command
from django.contrib.auth import get_user_model
from django.db import connection
from gestion_activos.models import (Herramienta, Obra, Contratista, PrestamoHerramienta,
                                    MantenimientoPreventivo, AlertaMorosidad, RegistroAuditoria)

print("Base de datos:", connection.settings_dict["HOST"])
call_command("seed_buildcorp")

User = get_user_model()
print("")
print("Contraseñas NUEVAS de las cuentas del seed (guárdalas; no se vuelven a mostrar):")
for username in ("admin", "bodega_central", "supervisor_obra"):
    u = User.objects.get(username=username)
    pwd = "Bc-" + secrets.token_urlsafe(12)
    u.set_password(pwd)
    u.save(update_fields=["password"])
    rol = "Administrador" if u.is_superuser else ("Jefe de bodega" if u.is_staff else "Operador")
    print(f"  {username:16} {rol:15} {pwd}")

print("")
print("Totales en RDS:")
for m in (Herramienta, Obra, Contratista, PrestamoHerramienta, MantenimientoPreventivo, AlertaMorosidad, RegistroAuditoria):
    print(f"  {m.__name__:26} {m.objects.count()}")
print("  Usuarios:", ", ".join(User.objects.order_by("id").values_list("username", flat=True)))
PY
REMOTE

echo ""
echo "=== 4. Verificación: la contraseña de ejemplo ya NO funciona por API Gateway ==="
API_URL="https://qoktjkpf17.execute-api.us-east-1.amazonaws.com"
curl -s -o /dev/null -w "login admin/admin123 (esperado 401): %{http_code}\n" \
  -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin123"}' "${API_URL}/api/token/"
echo ""
echo "Listo. Recarga http://<IP-frontend> (Ctrl+Shift+R)."
