#!/usr/bin/env bash
set -euo pipefail
export AWS_PAGER=""

# ==============================================================================
# Despliega la versión con funcionalidad completa (panel, despachos con firma,
# devoluciones, mantenimiento, morosidad, auditoría, usuarios) en AWS.
#
# Ejecutar en AWS CloudShell, en una carpeta que contenga:
#   - eva4-key.pem                  (llave SSH de las EC2, chmod 400)
#   - eva4-funcionalidad.tar.gz     (backend/gestion_activos + frontend/dist ya compilado)
#
# El paquete se arma en el equipo local con:
#   ./scripts/empaquetar_funcionalidad.sh
# ==============================================================================

REGION="us-east-1"
EC2_BACKEND="i-03489c5295f08c420"
EC2_FRONTEND="i-09aba71b7a9088329"
RDS_ID="eva4-db"
API_ID="qoktjkpf17"
API_URL="https://${API_ID}.execute-api.${REGION}.amazonaws.com"
PKG="eva4-funcionalidad.tar.gz"
SSH_OPTS=(-o StrictHostKeyChecking=no -i eva4-key.pem)

for f in eva4-key.pem "$PKG"; do
  [ -f "$f" ] || { echo "Falta $f en la carpeta actual."; exit 1; }
done
chmod 400 eva4-key.pem

echo "=== 1. Arrancando recursos (si estaban detenidos) ==="
aws ec2 start-instances --instance-ids "$EC2_BACKEND" "$EC2_FRONTEND" --region "$REGION" >/dev/null
aws rds start-db-instance --db-instance-identifier "$RDS_ID" --region "$REGION" >/dev/null 2>&1 \
  || echo "RDS ya estaba iniciada (o iniciándose)."
aws ec2 wait instance-running --instance-ids "$EC2_BACKEND" "$EC2_FRONTEND" --region "$REGION"
echo "Esperando que RDS quede disponible..."
aws rds wait db-instance-available --db-instance-identifier "$RDS_ID" --region "$REGION"

BACKEND_IP=$(aws ec2 describe-instances --instance-ids "$EC2_BACKEND" --region "$REGION" \
  --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)
BACKEND_DNS=$(aws ec2 describe-instances --instance-ids "$EC2_BACKEND" --region "$REGION" \
  --query 'Reservations[0].Instances[0].PublicDnsName' --output text)
FRONTEND_IP=$(aws ec2 describe-instances --instance-ids "$EC2_FRONTEND" --region "$REGION" \
  --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)
echo "Backend:  $BACKEND_IP ($BACKEND_DNS)"
echo "Frontend: $FRONTEND_IP"

echo ""
echo "=== 2. API Gateway (integración y CORS) ==="
INTEGRATION_ID=$(aws apigatewayv2 get-integrations --api-id "$API_ID" --region "$REGION" \
  --query 'Items[0].IntegrationId' --output text)
aws apigatewayv2 update-integration --api-id "$API_ID" --integration-id "$INTEGRATION_ID" \
  --integration-uri "http://${BACKEND_DNS}:8000/{proxy}" --region "$REGION" \
  --query '{Integracion:IntegrationId,Destino:IntegrationUri}'
aws apigatewayv2 update-api --api-id "$API_ID" --region "$REGION" \
  --cors-configuration "AllowOrigins=http://${FRONTEND_IP},http://localhost:5173,AllowMethods=GET,POST,PUT,PATCH,DELETE,OPTIONS,AllowHeaders=Authorization,Content-Type" \
  --query 'CorsConfiguration.AllowOrigins'

echo ""
echo "=== 2b. Permitiendo SSH desde la IP actual de CloudShell ==="
MI_IP="$(curl -s https://checkip.amazonaws.com | tr -d '[:space:]')/32"
for inst in "$EC2_BACKEND" "$EC2_FRONTEND"; do
  SG=$(aws ec2 describe-instances --instance-ids "$inst" --region "$REGION" \
    --query 'Reservations[0].Instances[0].SecurityGroups[0].GroupId' --output text)
  aws ec2 authorize-security-group-ingress --group-id "$SG" --protocol tcp --port 22 \
    --cidr "$MI_IP" --region "$REGION" >/dev/null 2>&1 \
    && echo "SSH permitido desde $MI_IP en $SG" \
    || echo "La regla SSH desde $MI_IP ya existía en $SG"
done
sleep 5

echo ""
echo "=== 3. Backend: código nuevo de gestion_activos + pruebas ==="
scp "${SSH_OPTS[@]}" "$PKG" ubuntu@"${BACKEND_IP}":~/"$PKG"
ssh "${SSH_OPTS[@]}" ubuntu@"${BACKEND_IP}" bash -s <<REMOTE_BE
set -euo pipefail
cd ~/eva4
cp -r backend/gestion_activos ~/gestion_activos.respaldo-\$(date +%Y%m%d%H%M%S)
tar -xzf ~/$PKG -C ~/eva4 backend
cd backend
sed -i 's#^CORS_ALLOWED_ORIGINS=.*#CORS_ALLOWED_ORIGINS=http://${FRONTEND_IP},http://localhost:5173#' .env
.venv/bin/python manage.py migrate --noinput | tail -n 2
.venv/bin/python manage.py check | tail -n 1
.venv/bin/python manage.py test gestion_activos 2>&1 | tail -n 3
sudo systemctl restart buildcorp
sleep 3
sudo systemctl is-active buildcorp
REMOTE_BE

echo ""
echo "=== 4. Frontend: publicando el build nuevo en Nginx ==="
scp "${SSH_OPTS[@]}" "$PKG" ubuntu@"${FRONTEND_IP}":~/"$PKG"
ssh "${SSH_OPTS[@]}" ubuntu@"${FRONTEND_IP}" bash -s <<REMOTE_FE
set -euo pipefail
rm -rf ~/fe-nuevo && mkdir -p ~/fe-nuevo
tar -xzf ~/$PKG -C ~/fe-nuevo frontend/dist
sudo rm -rf /var/www/html/*
sudo cp -r ~/fe-nuevo/frontend/dist/* /var/www/html/
# index.html sin caché (siempre apunta al bundle nuevo); los assets llevan hash y se cachean.
sudo tee /etc/nginx/sites-available/default >/dev/null <<'NGINX'
server {
    listen 80 default_server;
    root /var/www/html;
    index index.html;
    location = /index.html {
        add_header Cache-Control "no-cache, must-revalidate";
    }
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
    location / {
        try_files \$uri \$uri/ /index.html;
        add_header Cache-Control "no-cache, must-revalidate";
    }
}
NGINX
sudo nginx -t
sudo systemctl restart nginx
systemctl is-active nginx
REMOTE_FE

echo ""
echo "=== 5. Verificación por API Gateway ==="
sleep 4
curl -s -o /dev/null -w "health: %{http_code}\n" "${API_URL}/api/health/"
curl -s -o /dev/null -w "dashboard sin token (esperado 401): %{http_code}\n" "${API_URL}/api/dashboard/"
curl -s -o /dev/null -w "auditoria sin token (esperado 401): %{http_code}\n" "${API_URL}/api/auditoria/"
curl -sI "${API_URL}/api/health/" | grep -iE 'strict-transport-security' || echo "OJO: falta HSTS"
echo ""
echo "Listo. Frontend: http://${FRONTEND_IP}"
