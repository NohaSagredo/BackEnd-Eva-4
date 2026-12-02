#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# FASE 3 — Infraestructura AWS (Ejecutar en AWS CloudShell)
# Crea: Security Groups, RDS PostgreSQL cifrada, S3 seguro, KeyPair y EC2s
# ==============================================================================

REGION="us-east-1"
echo "=== 0. Verificando identidad AWS ==="
aws sts get-caller-identity
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)

# Definir antes de ejecutar: export RDS_PASS='una-clave-larga-y-unica'
: "${RDS_PASS:?Debes definir RDS_PASS antes de ejecutar este script.}"
MI_IP="${MI_IP:-$(curl -s https://checkip.amazonaws.com)/32}"
BUCKET_NAME="eva4-buildcorp-${ACCOUNT_ID}-${REGION}"

echo "Cuenta: $ACCOUNT_ID | Región: $REGION | IP permitida SSH: $MI_IP"
echo "Bucket S3: $BUCKET_NAME"

VPC_ID=$(aws ec2 describe-vpcs --filters "Name=isDefault,Values=true" --query "Vpcs[0].VpcId" --output text --region "$REGION")
echo "VPC por defecto: $VPC_ID"

echo ""
echo "=== 1. Creando Security Groups ==="
SG_BACKEND=$(aws ec2 create-security-group \
  --group-name eva4-sg-backend \
  --description "Backend Django BuildCorp (SSH + Gunicorn 8000 + HTTP 80)" \
  --vpc-id "$VPC_ID" --region "$REGION" --query GroupId --output text)

aws ec2 authorize-security-group-ingress --group-id "$SG_BACKEND" --protocol tcp --port 22 --cidr "$MI_IP" --region "$REGION"
aws ec2 authorize-security-group-ingress --group-id "$SG_BACKEND" --protocol tcp --port 8000 --cidr 0.0.0.0/0 --region "$REGION"
aws ec2 authorize-security-group-ingress --group-id "$SG_BACKEND" --protocol tcp --port 80 --cidr 0.0.0.0/0 --region "$REGION"

SG_FRONTEND=$(aws ec2 create-security-group \
  --group-name eva4-sg-frontend \
  --description "Frontend React Nginx (HTTP 80 + SSH)" \
  --vpc-id "$VPC_ID" --region "$REGION" --query GroupId --output text)

aws ec2 authorize-security-group-ingress --group-id "$SG_FRONTEND" --protocol tcp --port 80 --cidr 0.0.0.0/0 --region "$REGION"
aws ec2 authorize-security-group-ingress --group-id "$SG_FRONTEND" --protocol tcp --port 22 --cidr "$MI_IP" --region "$REGION"

SG_RDS=$(aws ec2 create-security-group \
  --group-name eva4-sg-rds \
  --description "RDS PostgreSQL solo desde sg-backend" \
  --vpc-id "$VPC_ID" --region "$REGION" --query GroupId --output text)

aws ec2 authorize-security-group-ingress \
  --group-id "$SG_RDS" --protocol tcp --port 5432 --source-group "$SG_BACKEND" --region "$REGION"

echo "SG_BACKEND=$SG_BACKEND"
echo "SG_FRONTEND=$SG_FRONTEND"
echo "SG_RDS=$SG_RDS"

echo ""
echo "=== 2. Creando RDS PostgreSQL cifrada (eva4-db) ==="
aws rds create-db-instance \
  --db-instance-identifier eva4-db \
  --engine postgres \
  --db-instance-class db.t3.micro \
  --allocated-storage 20 \
  --master-username eva4admin \
  --master-user-password "$RDS_PASS" \
  --vpc-security-group-ids "$SG_RDS" \
  --no-publicly-accessible \
  --storage-encrypted \
  --backup-retention-period 7 \
  --db-name eva4 \
  --region "$REGION"

echo ""
echo "=== 3. Creando Bucket S3 seguro ($BUCKET_NAME) ==="
aws s3api create-bucket --bucket "$BUCKET_NAME" --region "$REGION"
aws s3api put-public-access-block --bucket "$BUCKET_NAME" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-encryption --bucket "$BUCKET_NAME" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
aws s3api put-bucket-versioning --bucket "$BUCKET_NAME" \
  --versioning-configuration Status=Enabled

echo ""
echo "=== 4. Creando KeyPair y lanzando EC2 Backend + Frontend ==="
if [ ! -f eva4-key.pem ]; then
  aws ec2 create-key-pair --key-name eva4-key --query 'KeyMaterial' --output text --region "$REGION" > eva4-key.pem
  chmod 400 eva4-key.pem
fi

AMI_ID=$(aws ssm get-parameter \
  --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id \
  --query "Parameter.Value" --output text --region "$REGION")

EC2_BACKEND=$(aws ec2 run-instances \
  --image-id "$AMI_ID" \
  --instance-type t3.micro \
  --key-name eva4-key \
  --security-group-ids "$SG_BACKEND" \
  --iam-instance-profile Name=LabInstanceProfile \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=eva4-backend}]' \
  --region "$REGION" --query 'Instances[0].InstanceId' --output text)

EC2_FRONTEND=$(aws ec2 run-instances \
  --image-id "$AMI_ID" \
  --instance-type t3.micro \
  --key-name eva4-key \
  --security-group-ids "$SG_FRONTEND" \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=eva4-frontend}]' \
  --region "$REGION" --query 'Instances[0].InstanceId' --output text)

echo "EC2_BACKEND=$EC2_BACKEND"
echo "EC2_FRONTEND=$EC2_FRONTEND"

echo ""
echo "Esperando a que las EC2 tengan IP/DNS público..."
aws ec2 wait instance-running --instance-ids "$EC2_BACKEND" "$EC2_FRONTEND" --region "$REGION"

aws ec2 describe-instances --instance-ids "$EC2_BACKEND" "$EC2_FRONTEND" \
  --query 'Reservations[*].Instances[*].[Tags[?Key==`Name`].Value|[0],InstanceId,PublicIpAddress,PublicDnsName]' \
  --output table --region "$REGION"

echo ""
echo "Esperando a que RDS eva4-db esté disponible (puede tardar 5-7 min)..."
aws rds wait db-instance-available --db-instance-identifier eva4-db --region "$REGION"
RDS_ENDPOINT=$(aws rds describe-db-instances --db-instance-identifier eva4-db --query 'DBInstances[0].Endpoint.Address' --output text --region "$REGION")
echo "RDS_ENDPOINT=$RDS_ENDPOINT"

echo ""
echo "=== RESUMEN DE RECURSOS CREADOS ==="
echo "VPC_ID=$VPC_ID"
echo "SG_BACKEND=$SG_BACKEND"
echo "SG_FRONTEND=$SG_FRONTEND"
echo "SG_RDS=$SG_RDS"
echo "BUCKET_NAME=$BUCKET_NAME"
echo "EC2_BACKEND=$EC2_BACKEND"
echo "EC2_FRONTEND=$EC2_FRONTEND"
echo "RDS_ENDPOINT=$RDS_ENDPOINT"
