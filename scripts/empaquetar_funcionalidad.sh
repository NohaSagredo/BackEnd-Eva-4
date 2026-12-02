#!/usr/bin/env bash
# Arma eva4-funcionalidad.tar.gz para scripts/aws_cloudshell_deploy_funcionalidad.sh:
#   - backend/gestion_activos (sin __pycache__)
#   - frontend/dist compilado contra la URL fija de API Gateway
set -euo pipefail
cd "$(dirname "$0")/.."
API_URL="${API_URL:-https://qoktjkpf17.execute-api.us-east-1.amazonaws.com}"
(cd frontend && VITE_API_URL="$API_URL" npm run build)
tar --exclude='__pycache__' -czf eva4-funcionalidad.tar.gz backend/gestion_activos frontend/dist
echo "Paquete listo: $(pwd)/eva4-funcionalidad.tar.gz ($(du -h eva4-funcionalidad.tar.gz | cut -f1))"
