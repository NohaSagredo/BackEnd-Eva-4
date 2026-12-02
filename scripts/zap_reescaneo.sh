#!/usr/bin/env bash
set -euo pipefail

# Reescaneo OWASP ZAP Baseline (pasivo) de la aplicación PROPIA tras corregir HSTS.
# Solo apunta a la URL de API Gateway de BuildCorp; no usar contra sitios de terceros.
# Requiere Docker. Ejecutar desde la raíz del proyecto.

URL="${1:-https://qoktjkpf17.execute-api.us-east-1.amazonaws.com/}"
OUT_DIR="$(pwd)/evidence/08-sast-dast"

code=$(curl -s -o /dev/null -w '%{http_code}' "${URL}api/health/" || true)
if [ "$code" != "200" ]; then
  echo "La API no responde 200 (respondió '$code'). Inicia el laboratorio y ejecuta"
  echo "scripts/aws_cloudshell_reactivar_y_fix_hsts.sh antes de reescanear."
  exit 1
fi

# zap-baseline.py devuelve 1 o 2 si hay alertas WARN/FAIL; no es un error del escaneo.
docker run --rm --user "$(id -u):$(id -g)" -v "${OUT_DIR}:/zap/wrk:rw" -t zaproxy/zap-stable \
  zap-baseline.py -t "$URL" -r zap-reporte-despues.html -J zap-reporte-despues.json || true

python3 -I - "$OUT_DIR/zap-reporte-despues.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
nombres = {a["alert"] for s in d["site"] for a in s["alerts"]}
for alerta in ("Strict-Transport-Security Header Not Set", "Cookie Without Secure Flag"):
    print(f"{alerta}: {'SIGUE PRESENTE' if alerta in nombres else 'corregida (ya no aparece)'}")
print(f"Total de tipos de alerta: {len(nombres)}")
PY
