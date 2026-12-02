#!/usr/bin/env bash
set -euo pipefail
export AWS_PAGER=""

# ==============================================================================
# FASE 3 (Deploy EC2 + TLS RDS + S3) y FASE 4 (API Gateway + Rate Limit)
# Ejecutar en AWS CloudShell teniendo eva4-key.pem y eva4-deploy.tar.gz
# ==============================================================================

REGION="us-east-1"
BACKEND_IP="18.234.87.199"
BACKEND_DNS="ec2-18-234-87-199.compute-1.amazonaws.com"
FRONTEND_IP="184.73.67.44"
RDS_ENDPOINT="eva4-db.cjczdt4ik8ho.us-east-1.rds.amazonaws.com"
# No hay claves por defecto: definir ambos valores antes de ejecutar el script.
: "${RDS_PASS:?Debes definir RDS_PASS antes de ejecutar este script.}"
: "${ADMIN_PASSWORD:?Debes definir ADMIN_PASSWORD antes de ejecutar este script.}"
BUCKET_NAME="eva4-buildcorp-743830559364-us-east-1"

echo "=== 1. Creando API Gateway HTTP API (eva4-api) con Rate Limit ==="
API_ID=$(aws apigatewayv2 create-api \
  --name eva4-api \
  --protocol-type HTTP \
  --cors-configuration "AllowOrigins=http://${FRONTEND_IP},http://localhost:5173,AllowMethods=GET,POST,PUT,PATCH,DELETE,OPTIONS,AllowHeaders=Authorization,Content-Type" \
  --region "$REGION" --query 'ApiId' --output text)

INTEGRATION_ID=$(aws apigatewayv2 create-integration \
  --api-id "$API_ID" \
  --integration-type HTTP_PROXY \
  --integration-method ANY \
  --integration-uri "http://${BACKEND_DNS}:8000/{proxy}" \
  --payload-format-version 1.0 \
  --region "$REGION" --query 'IntegrationId' --output text)

aws apigatewayv2 create-route \
  --api-id "$API_ID" \
  --route-key 'ANY /{proxy+}' \
  --target "integrations/${INTEGRATION_ID}" \
  --region "$REGION" >/dev/null

aws apigatewayv2 create-stage \
  --api-id "$API_ID" \
  --stage-name '$default' \
  --auto-deploy \
  --region "$REGION" >/dev/null || true

aws apigatewayv2 update-stage \
  --api-id "$API_ID" \
  --stage-name '$default' \
  --default-route-settings ThrottlingBurstLimit=5,ThrottlingRateLimit=2 \
  --region "$REGION"

API_URL="https://${API_ID}.execute-api.${REGION}.amazonaws.com"
echo "API_GATEWAY_URL=$API_URL"

echo ""
echo "=== 2. Desplegando Backend en EC2 ($BACKEND_IP) ==="
scp -o StrictHostKeyChecking=no -i eva4-key.pem eva4-deploy.tar.gz ubuntu@"${BACKEND_IP}":~/eva4-deploy.tar.gz

ssh -o StrictHostKeyChecking=no -i eva4-key.pem ubuntu@"${BACKEND_IP}" bash -s <<REMOTE_BE
set -euo pipefail
sudo apt-get update -y
sudo apt-get install -y python3-venv python3-pip libpq-dev
mkdir -p ~/eva4
tar -xzf ~/eva4-deploy.tar.gz -C ~/eva4
cd ~/eva4/backend
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt

SECRET_GEN=\$(.venv/bin/python -c "import secrets; print(secrets.token_urlsafe(48))")
cat > .env <<EOF
SECRET_KEY=\${SECRET_GEN}
DEBUG=False
ALLOWED_HOSTS=*
DATABASE_URL=postgresql://eva4admin:${RDS_PASS}@${RDS_ENDPOINT}:5432/eva4
DB_SSLMODE=require
CORS_ALLOWED_ORIGINS=http://${FRONTEND_IP},http://localhost:5173
USE_S3=True
AWS_STORAGE_BUCKET_NAME=${BUCKET_NAME}
AWS_S3_REGION_NAME=${REGION}
EOF

.venv/bin/python manage.py migrate --noinput
.venv/bin/python manage.py collectstatic --noinput

.venv/bin/python - <<PY
import os, django
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "buildcorp_core.settings")
django.setup()
from django.contrib.auth.models import User
from django.db import connection
if not User.objects.filter(username="admin_eva4").exists():
    User.objects.create_superuser("admin_eva4", "admin@buildcorp.cl", "${ADMIN_PASSWORD}")
with connection.cursor() as c:
    c.execute("SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid();")
    print("RDS_SSL_ACTIVE=", c.fetchone())
import boto3
s3 = boto3.client("s3", region_name="${REGION}")
s3.put_object(Bucket="${BUCKET_NAME}", Key="pruebas/verificacion_eva4.txt", Body=b"Archivo de prueba cifrado S3 Eva4")
url = s3.generate_presigned_url("get_object", Params={"Bucket": "${BUCKET_NAME}", "Key": "pruebas/verificacion_eva4.txt"}, ExpiresIn=300)
print("S3_PRESIGNED_URL_OK=", url[:80] + "...")
PY

sudo tee /etc/systemd/system/buildcorp.service >/dev/null <<'UNIT'
[Unit]
Description=BuildCorp Gunicorn Django API
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/eva4/backend
ExecStart=/home/ubuntu/eva4/backend/.venv/bin/gunicorn buildcorp_core.wsgi:application --bind 0.0.0.0:8000 --workers 2
Restart=always

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable --now buildcorp
sudo systemctl status buildcorp --no-pager | head -n 12
REMOTE_BE

echo ""
echo "=== 3. Desplegando Frontend en EC2 ($FRONTEND_IP) ==="
scp -o StrictHostKeyChecking=no -i eva4-key.pem eva4-deploy.tar.gz ubuntu@"${FRONTEND_IP}":~/eva4-deploy.tar.gz

ssh -o StrictHostKeyChecking=no -i eva4-key.pem ubuntu@"${FRONTEND_IP}" bash -s <<REMOTE_FE
set -euo pipefail
sudo apt-get update -y
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs nginx
mkdir -p ~/eva4
tar -xzf ~/eva4-deploy.tar.gz -C ~/eva4
cd ~/eva4/frontend
echo "VITE_API_URL=${API_URL}" > .env
npm install
npm run build
sudo rm -rf /var/www/html/*
sudo cp -r dist/* /var/www/html/
sudo tee /etc/nginx/sites-available/default >/dev/null <<'NGINX'
server {
    listen 80 default_server;
    root /var/www/html;
    index index.html;
    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
NGINX
sudo systemctl restart nginx
REMOTE_FE

echo ""
echo "=== 4. Probando Rate Limit (30 solicitudes rápidas a $API_URL/api/health/) ==="
sleep 2
(
  for i in $(seq 1 30); do
    curl -s -o /dev/null -w "%{http_code}\n" "${API_URL}/api/health/" &
  done
  wait
) | sort | uniq -c

echo ""
echo "=== DESPLIEGUE COMPLETADO ==="
echo "Frontend URL: http://${FRONTEND_IP}"
echo "API Gateway URL: ${API_URL}"
echo "Swagger Docs: ${API_URL}/api/docs/"
