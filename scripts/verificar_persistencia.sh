#!/usr/bin/env bash
set -euo pipefail

# Verifica persistencia de extremo a extremo:
# 1) Crea una categoría y una herramienta vía API REST con JWT
# 2) Consulta directamente la base de datos para demostrar que quedó persistido

API_URL="${API_URL:-http://127.0.0.1:8000}"
USERNAME="${API_USER:-demo_argon2_eva4}"
PASSWORD="${API_PASS:-ClaveDemoSegura2026!}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
PYTHON_BIN="$ROOT_DIR/backend/.venv/bin/python"

echo "=== 1. Autenticando contra $API_URL/api/token/ ==="
TOKEN_JSON=$(curl -s -X POST "$API_URL/api/token/" \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"$USERNAME\",\"password\":\"$PASSWORD\"}")

ACCESS_TOKEN=$(echo "$TOKEN_JSON" | "$PYTHON_BIN" -c "import sys,json; print(json.load(sys.stdin)['access'])")
echo "Token JWT obtenido correctamente."

echo ""
echo "=== 2. Creando categoría y herramienta vía API ==="
CAT_RESP=$(curl -s -X POST "$API_URL/api/categorias/" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Persistencia Test","frecuencia_mantenimiento_horas":100,"dias_maximo_prestamo":10}')

CAT_ID=$(echo "$CAT_RESP" | "$PYTHON_BIN" -c "import sys,json; d=json.load(sys.stdin); print(d.get('id',''))")
if [ -z "$CAT_ID" ]; then
  CAT_ID=$(curl -s -H "Authorization: Bearer $ACCESS_TOKEN" "$API_URL/api/categorias/" | "$PYTHON_BIN" -c "import sys,json; print(json.load(sys.stdin)[0]['id'])")
fi

CODIGO="PERSIST-$(date +%s)"
TOOL_RESP=$(curl -s -X POST "$API_URL/api/herramientas/" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"codigo_inventario\":\"$CODIGO\",\"nombre\":\"Taladro Persistencia RDS\",\"categoria\":$CAT_ID,\"marca\":\"Bosch\",\"modelo\":\"GSB-13\",\"valor_reposicion\":\"95000.00\"}")
echo "$TOOL_RESP"

echo ""
echo "=== 3. Consultando directamente la base de datos (Django ORM / PostgreSQL) ==="
"$PYTHON_BIN" - <<PY
import os, sys
sys.path.insert(0, "$ROOT_DIR/backend")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "buildcorp_core.settings")
import django
django.setup()
from gestion_activos.models import Herramienta
obj = Herramienta.objects.get(codigo_inventario="$CODIGO")
print(f"Registro verificado en BD -> id={obj.id}, codigo={obj.codigo_inventario}, nombre={obj.nombre}, estado={obj.estado}")
PY
