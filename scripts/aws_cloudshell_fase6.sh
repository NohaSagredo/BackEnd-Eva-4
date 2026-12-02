#!/usr/bin/env bash
set -euo pipefail
export AWS_PAGER=""

# ==============================================================================
# FASE 6 — CloudWatch (Métricas, SNS, Alarma) y Respaldos RDS (Snapshots)
# Ejecutar en AWS CloudShell
# ==============================================================================

REGION="us-east-1"
EC2_BACKEND="i-03489c5295f08c420"
RDS_ID="eva4-db"
EMAIL_ALERTAS="${1:-}"

if [ -z "$EMAIL_ALERTAS" ]; then
  echo "Uso: ./aws_cloudshell_fase6.sh tu-correo@ejemplo.com"
  exit 1
fi

echo "=== 1. Métricas CloudWatch de EC2 Backend ($EC2_BACKEND) ==="
aws cloudwatch list-metrics --namespace AWS/EC2 \
  --dimensions Name=InstanceId,Value="$EC2_BACKEND" --region "$REGION" | head -n 30

START_TIME=$(date -u -d '30 minutes ago' +%Y-%m-%dT%H:%M:%SZ)
END_TIME=$(date -u +%Y-%m-%dT%H:%M:%SZ)
aws cloudwatch get-metric-statistics \
  --namespace AWS/EC2 --metric-name CPUUtilization \
  --dimensions Name=InstanceId,Value="$EC2_BACKEND" \
  --start-time "$START_TIME" --end-time "$END_TIME" \
  --period 300 --statistics Average --region "$REGION"

echo ""
echo "=== 2. Tópico SNS y Alarma CloudWatch (CPU > 70%) ==="
TOPIC_ARN=$(aws sns create-topic --name eva4-alertas --region "$REGION" --query 'TopicArn' --output text)
echo "TOPIC_ARN=$TOPIC_ARN"
aws sns subscribe --topic-arn "$TOPIC_ARN" --protocol email --notification-endpoint "$EMAIL_ALERTAS" --region "$REGION"
echo "IMPORTANTE: Revisa tu correo ($EMAIL_ALERTAS) y confirma la suscripción SNS."

aws cloudwatch put-metric-alarm \
  --alarm-name eva4-cpu-alta \
  --namespace AWS/EC2 --metric-name CPUUtilization \
  --dimensions Name=InstanceId,Value="$EC2_BACKEND" \
  --statistic Average --period 300 --evaluation-periods 2 \
  --threshold 70 --comparison-operator GreaterThanThreshold \
  --alarm-actions "$TOPIC_ARN" --region "$REGION"

aws cloudwatch describe-alarms --alarm-names eva4-cpu-alta --region "$REGION"

echo ""
echo "=== 3. Respaldos RDS y Snapshot Manual ==="
aws rds describe-db-instances --db-instance-identifier "$RDS_ID" \
  --query 'DBInstances[0].{Identifier:DBInstanceIdentifier,BackupRetentionPeriod:BackupRetentionPeriod,PreferredBackupWindow:PreferredBackupWindow}' \
  --region "$REGION"

SNAP_ID="eva4-snapshot-manual-$(date +%Y%m%d%H%M)"
aws rds create-db-snapshot \
  --db-instance-identifier "$RDS_ID" \
  --db-snapshot-identifier "$SNAP_ID" \
  --region "$REGION"

aws rds describe-db-snapshots --db-instance-identifier "$RDS_ID" --region "$REGION"

echo ""
echo "=== 4. Evidencia API Gateway Stage (Fase 4) ==="
aws apigatewayv2 get-stage --api-id qoktjkpf17 --stage-name '$default' --region "$REGION"
