#!/usr/bin/env bash
set -euo pipefail
export AWS_PAGER=""

# ==============================================================================
# Reactivar el entorno tras reiniciar el laboratorio de AWS Academy
# y desplegar la corrección de las alertas ZAP (HSTS y cookie Secure).
#
# Ejecutar en AWS CloudShell, en una carpeta que contenga:
#   - eva4-key.pem          (llave SSH de las EC2, chmod 400)
#   - eva4-fix-hsts.tar.gz  (archivos corregidos del backend)
#
# Qué hace:
#   1. Arranca las EC2 y la RDS si están detenidas y obtiene las IP públicas nuevas.
#   2. Actualiza la integración de API Gateway (IP del backend) y su CORS (IP del frontend).
#   3. Copia la corrección al backend, agrega BEHIND_HTTPS_PROXY=True y actualiza CORS en .env.
#   4. Reconstruye el frontend (VITE_API_URL no cambia: es la URL fija de API Gateway).
#   5. Verifica por API Gateway que llega la cabecera Strict-Transport-Security.
# ==============================================================================

REGION="us-east-1"
EC2_BACKEND="i-03489c5295f08c420"
EC2_FRONTEND="i-09aba71b7a9088329"
RDS_ID="eva4-db"
API_ID="qoktjkpf17"
API_URL="https://${API_ID}.execute-api.${REGION}.amazonaws.com"
SSH_OPTS=(-o StrictHostKeyChecking=no -i eva4-key.pem)

for f in eva4-key.pem eva4-fix-hsts.tar.gz; do
  [ -f "$f" ] || { echo "Falta $f en la carpeta actual."; exit 1; }
done

echo "=== 1. Arrancando recursos (si estaban detenidos) ==="
aws ec2 start-instances --instance-ids "$EC2_BACKEND" "$EC2_FRONTEND" --region "$REGION" >/dev/null
aws rds start-db-instance --db-instance-identifier "$RDS_ID" --region "$REGION" >/dev/null 2>&1 \
  || echo "RDS ya estaba iniciada (o iniciándose)."
aws ec2 wait instance-running --instance-ids "$EC2_BACKEND" "$EC2_FRONTEND" --region "$REGION"
echo "Esperando que RDS quede disponible (puede tardar varios minutos)..."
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
echo "=== 2. Actualizando API Gateway (integración y CORS) ==="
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
# CloudShell cambia de IP pública entre sesiones; la regla original del puerto 22
# apuntaba a la IP de la sesión anterior (solo /32, nunca 0.0.0.0/0).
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
echo "=== 3. Desplegando la corrección en el backend ==="
scp "${SSH_OPTS[@]}" eva4-fix-hsts.tar.gz ubuntu@"${BACKEND_IP}":~/eva4-fix-hsts.tar.gz
ssh "${SSH_OPTS[@]}" ubuntu@"${BACKEND_IP}" bash -s <<REMOTE_BE
set -euo pipefail
cd ~/eva4
tar -xzf ~/eva4-fix-hsts.tar.gz -C ~/eva4
cd backend
grep -q '^BEHIND_HTTPS_PROXY=' .env || echo 'BEHIND_HTTPS_PROXY=True' >> .env
sed -i 's/^BEHIND_HTTPS_PROXY=.*/BEHIND_HTTPS_PROXY=True/' .env
sed -i 's#^CORS_ALLOWED_ORIGINS=.*#CORS_ALLOWED_ORIGINS=http://${FRONTEND_IP},http://localhost:5173#' .env
.venv/bin/python manage.py check --deploy 2>&1 | tail -n 3 || true
sudo systemctl restart buildcorp
sleep 3
sudo systemctl is-active buildcorp
REMOTE_BE

echo ""
echo "=== 4. Reiniciando el frontend ==="
ssh "${SSH_OPTS[@]}" ubuntu@"${FRONTEND_IP}" "sudo systemctl restart nginx && systemctl is-active nginx"

echo ""
echo "=== 5. Verificación por API Gateway ==="
sleep 5
curl -sI "${API_URL}/api/health/" | grep -iE '^HTTP|strict-transport-security|x-frame-options|x-content-type'
curl -sI "${API_URL}/login/" | grep -iE '^HTTP|set-cookie' | sed -E 's/csrftoken=[A-Za-z0-9]+/csrftoken=<omitido>/'
echo ""
echo "Frontend: http://${FRONTEND_IP}"
echo "Si cambió la IP del frontend, actualiza docs/recursos-aws.md."
echo "Luego, en tu equipo: ./scripts/zap_reescaneo.sh"
