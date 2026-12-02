#!/usr/bin/env bash
set -euo pipefail
export AWS_PAGER=""

REGION="us-east-1"
ACCOUNT_ID="743830559364"
SG_BACKEND="sg-011831493864fc44b"
SG_FRONTEND="sg-0a9f992f3cc26da50"
SG_RDS="sg-0145b3a6296a9be6e"
BUCKET_NAME="eva4-buildcorp-${ACCOUNT_ID}-${REGION}"

echo "=== 3. Verificando/Creando Bucket S3 seguro ($BUCKET_NAME) ==="
if ! aws s3api head-bucket --bucket "$BUCKET_NAME" 2>/dev/null; then
  aws s3api create-bucket --bucket "$BUCKET_NAME" --region "$REGION"
fi
aws s3api put-public-access-block --bucket "$BUCKET_NAME" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-encryption --bucket "$BUCKET_NAME" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
aws s3api put-bucket-versioning --bucket "$BUCKET_NAME" \
  --versioning-configuration Status=Enabled

echo ""
echo "=== 4. Creando KeyPair y lanzando EC2 Backend + Frontend ==="
if [ ! -f eva4-key.pem ]; then
  aws ec2 describe-key-pairs --key-names eva4-key --region "$REGION" >/dev/null 2>&1 || \
    aws ec2 create-key-pair --key-name eva4-key --query 'KeyMaterial' --output text --region "$REGION" > eva4-key.pem
  [ -f eva4-key.pem ] && chmod 400 eva4-key.pem
fi

AMI_ID=$(aws ssm get-parameter \
  --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id \
  --query "Parameter.Value" --output text --region "$REGION")

EC2_BACKEND=$(aws ec2 describe-instances \
  --filters "Name=tag:Name,Values=eva4-backend" "Name=instance-state-name,Values=pending,running" \
  --query 'Reservations[0].Instances[0].InstanceId' --output text --region "$REGION")

if [ "$EC2_BACKEND" = "None" ] || [ -z "$EC2_BACKEND" ]; then
  EC2_BACKEND=$(aws ec2 run-instances \
    --image-id "$AMI_ID" \
    --instance-type t3.micro \
    --key-name eva4-key \
    --security-group-ids "$SG_BACKEND" \
    --iam-instance-profile Name=LabInstanceProfile \
    --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=eva4-backend}]' \
    --region "$REGION" --query 'Instances[0].InstanceId' --output text)
fi

EC2_FRONTEND=$(aws ec2 describe-instances \
  --filters "Name=tag:Name,Values=eva4-frontend" "Name=instance-state-name,Values=pending,running" \
  --query 'Reservations[0].Instances[0].InstanceId' --output text --region "$REGION")

if [ "$EC2_FRONTEND" = "None" ] || [ -z "$EC2_FRONTEND" ]; then
  EC2_FRONTEND=$(aws ec2 run-instances \
    --image-id "$AMI_ID" \
    --instance-type t3.micro \
    --key-name eva4-key \
    --security-group-ids "$SG_FRONTEND" \
    --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=eva4-frontend}]' \
    --region "$REGION" --query 'Instances[0].InstanceId' --output text)
fi

echo "Esperando a que las EC2 estén en ejecución..."
aws ec2 wait instance-running --instance-ids "$EC2_BACKEND" "$EC2_FRONTEND" --region "$REGION"

echo ""
echo "=== EC2 INSTANCES ==="
aws ec2 describe-instances --instance-ids "$EC2_BACKEND" "$EC2_FRONTEND" \
  --query 'Reservations[*].Instances[*].[Tags[?Key==`Name`].Value|[0],InstanceId,PublicIpAddress,PublicDnsName]' \
  --output table --region "$REGION"

echo ""
echo "Esperando a que RDS eva4-db esté available..."
aws rds wait db-instance-available --db-instance-identifier eva4-db --region "$REGION"

echo ""
echo "=== RDS DESCRIBE (para evidencia) ==="
aws rds describe-db-instances --db-instance-identifier eva4-db \
  --query 'DBInstances[0].{Identifier:DBInstanceIdentifier,Endpoint:Endpoint.Address,Port:Endpoint.Port,Encrypted:StorageEncrypted,Public:PubliclyAccessible,BackupRetention:BackupRetentionPeriod,Status:DBInstanceStatus}' \
  --output json --region "$REGION"

echo ""
echo "=== S3 CONFIG (para evidencia) ==="
aws s3api get-public-access-block --bucket "$BUCKET_NAME" --region "$REGION"
aws s3api get-bucket-encryption --bucket "$BUCKET_NAME" --region "$REGION"
aws s3api get-bucket-versioning --bucket "$BUCKET_NAME" --region "$REGION"
