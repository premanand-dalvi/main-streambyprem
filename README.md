# StreamVerse Microservices

Full-stack video streaming platform with **Spring Boot** microservices (`auth-service`, `video-service`), a **React + Nginx** frontend, **Docker**, **Amazon RDS MySQL**, **Amazon ECR**, and **Amazon ECS (Fargate)**.

## Starting Database Setup (PostgreSQL -> Amazon RDS MySQL)
1. Provision **RDS MySQL 8.4.x** in `ap-south-1` on port `3306` (prefer `gp3` if `gp2` reports AZ capacity limits for `db.t3.micro`).
2. Allow inbound TCP `3306` in the RDS security group from your EC2 / ECS task security group, then test with `nc -zv <RDS_ENDPOINT> 3306`.
3. Ensure `auth-service/pom.xml` and `video-service/pom.xml` use `mysql-connector-j` (with `org.postgresql` removed and valid XML).
4. Configure `application.properties` via environment variables (`DB_HOST`, `DB_USERNAME`, `DB_PASSWORD`) for `streamverse_auth_db` and `streamverse_video_db`.

## Run on EC2 with Docker
~~~bash
cd auth-service && mvn clean package -DskipTests && docker build -t auth-backend:v1 .
cd ../video-service && mvn clean package -DskipTests && docker build -t video-backend:v1 .

docker network create streamverse-net 2>/dev/null || true

docker run -d --network streamverse-net --network-alias auth-service \
  --restart unless-stopped -p 8081:8081 --name auth-cont auth-backend:v1

docker run -d --network streamverse-net --network-alias video-service \
  --restart unless-stopped -p 8082:8082 --name video-cont video-backend:v1

docker run -d --network streamverse-net \
  --restart unless-stopped -p 80:80 --name frontend-cont frontend:v2
~~~

## Push to Amazon ECR
~~~bash
REGION="ap-south-1"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
ECR_URI="${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com"

for repo in streamverse-auth streamverse-video streamverse-frontend; do
  aws ecr create-repository --repository-name "$repo" --region "$REGION" 2>/dev/null || true
done

aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$ECR_URI"

docker tag auth-backend:v1  "${ECR_URI}/streamverse-auth:v1"
docker tag video-backend:v1 "${ECR_URI}/streamverse-video:v1"
docker tag frontend:v2      "${ECR_URI}/streamverse-frontend:v2"

docker push "${ECR_URI}/streamverse-auth:v1"
docker push "${ECR_URI}/streamverse-video:v1"
docker push "${ECR_URI}/streamverse-frontend:v2"
~~~

## Deploy to Amazon ECS (Fargate)
- Create cluster `streamverse-cluster` (`FARGATE`) in the same VPC as RDS.
- Register task definitions for `auth` (`8081`), `video` (`8082`), and `frontend` (`80`) with `awsvpc`.
- Enable Service Connect aliases (`auth-service`, `video-service`) and route traffic via ALB target groups.

## Key Fixes
- **`Failed to load driver class com.mysql.cj.jdbc.Driver`**: Fix `pom.xml` XML, rebuild JAR, then rebuild image.
- **`host not found in upstream "auth-service"`**: Keep containers on `streamverse-net` with `--network-alias`.
