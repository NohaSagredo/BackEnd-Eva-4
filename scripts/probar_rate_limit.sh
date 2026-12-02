#!/usr/bin/env bash
set -euo pipefail

# Prueba de Rate Limit sobre API Gateway (Fase 4)
API_GW_URL="${1:-https://qoktjkpf17.execute-api.us-east-1.amazonaws.com}"
TARGET="${API_GW_URL%/}/api/health/"
TOTAL="${2:-60}"

echo "Disparando $TOTAL solicitudes rápidas a $TARGET ..."
(
  for i in $(seq 1 "$TOTAL"); do
    curl -s -o /dev/null -w "%{http_code}\n" "$TARGET" &
  done
  wait
) | sort | uniq -c
