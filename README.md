# StreamVerse

**A full-stack video streaming platform combining curated cinema, long-form creator uploads, custom artwork, channel subscriptions, and watch history — built with React, Nginx, Spring Boot microservices, Docker, and AWS.**

<p align="left">
  <img alt="Frontend" src="https://img.shields.io/badge/Frontend-React_18_+_Vite_+_Tailwind-0d0d0f?style=flat-square&logo=react&logoColor=d9a441" />
  <img alt="Backend" src="https://img.shields.io/badge/Backend-Spring_Boot_3_+_Java_17-141418?style=flat-square&logo=springboot&logoColor=d9a441" />
  <img alt="Database" src="https://img.shields.io/badge/Database-Amazon_RDS_MySQL_8.4-141418?style=flat-square&logo=mysql&logoColor=d9a441" />
  <img alt="Containers" src="https://img.shields.io/badge/Containers-Docker_+_Nginx-141418?style=flat-square&logo=docker&logoColor=d9a441" />
  <img alt="Cloud" src="https://img.shields.io/badge/Cloud-AWS_EC2_%7C_ECR_%7C_ECS_%7C_EKS-141418?style=flat-square&logo=amazonaws&logoColor=d9a441" />
</p>

---

## Table of Contents

- [Overview & Key Features](#overview--key-features)
- [Architecture](#architecture)
- [Repository Structure](#repository-structure)
- [AWS Pre-Setup Checklist (All Services in Order)](#aws-pre-setup-checklist-all-services-in-order)
- [AWS Prerequisites](#aws-prerequisites)
- [Step 1 — Provision Amazon RDS (MySQL)](#step-1--provision-amazon-rds-mysql)
- [Step 2 — Launch & Prepare AWS EC2](#step-2--launch--prepare-aws-ec2)
- [Step 3 — Build & Run Containers on EC2](#step-3--build--run-containers-on-ec2)
- [Step 4 — Verify Health & Open the App](#step-4--verify-health--open-the-app)
- [Attach Amazon S3 to `video-service` (Complete Guide)](#attach-amazon-s3-to-video-service-complete-guide)
- [Step 5 — Push Images to Amazon ECR & Deploy to ECS Fargate](#step-5--push-images-to-amazon-ecr--deploy-to-ecs-fargate)
- [Kubernetes / EKS Deployment](#kubernetes--eks-deployment)
- [Environment Variables Reference](#environment-variables-reference)
- [Jenkins CI/CD Pipeline Hints](#jenkins-cicd-pipeline-hints)
- [Troubleshooting](#troubleshooting)
- [Production Hardening Checklist](#production-hardening-checklist)

---

## Overview & Key Features

| Area | Capabilities |
| :--- | :--- |
| **Viewing Experience** | Editorial cinema UI (`Playfair Display` + `DM Sans` + `JetBrains Mono`), curated open-license films, theater mode, picture-in-picture, playback speed (`0.75x`–`2x`), quality selector (`480p`–`4K`), mute, and keyboard shortcuts (`Space`, `F`, `M`, `←`/`→`). |
| **Creator Uploads** | Upload videos (`MP4`, `WebM`, `MOV`, `M4V`, `MKV`) alongside custom thumbnail images (`JPG`, `PNG`, `WebP`) directly from the device with live 16:9 preview, upload progress, and public/private visibility toggles. |
| **Accounts & Social** | Sign up/sign in, editable creator profile, Watchlist (**My List**), **Watch History** with resume playback, Like/Dislike toggles, comments, and channel **Subscribe** counts. |
| **Memberships** | Tiered streaming and upload limits (`Free`, `Mobile`, `Basic`, `Standard`, `Premium`) with built-in test checkout mode and optional server-side Razorpay integration. |
| **Ops-Friendly Design** | Clean multi-stage Dockerfiles (`maven:3.9-eclipse-temurin-17-alpine`, `node:20-alpine`, `nginx:1.27-alpine`), zero hardcoded DB passwords, and Nginx reverse proxying so no backend IP is needed in frontend `.env` files. |

---

## Architecture

```text
                       ┌──────────────────────────────────────┐
   Browser (HTTPS/80)  │         AWS EC2 / Load Balancer      │
  ────────────────────►│     Nginx Frontend Container (:80)   │
                       │  Serves built React SPA (/dist)      │
                       └──────────┬────────────────┬──────────┘
                                  │                │
                    /api/auth/*   │                │   /api/videos/*
                    /api/payments/*                │
                                  ▼                ▼
                  ┌──────────────────────┐  ┌──────────────────────┐
                  │   auth-service       │  │   video-service      │
                  │   Spring Boot (:8081)│  │   Spring Boot (:8082)│
                  └──────────┬───────────┘  └───────┬─────────┬────┘
                             │ JDBC                 │ JDBC    │ Disk / Volume
                             ▼                      ▼         ▼
                    ┌────────────────────────────────┐  ┌──────────────┐
                    │     Amazon RDS (MySQL 8.4)     │  │ /app/uploads │
                    │  streamverse_auth_db           │  │ (videos &    │
                    │  streamverse_video_db  (:3306) │  │  thumbnails) │
                    └────────────────────────────────┘  └──────────────┘
```

- **Why Nginx reverse proxy?** All browser API requests go to the same origin (`/api/auth/`, `/api/videos/`, `/api/payments/`). Nginx forwards them internally over the Docker bridge network (`streamverse-net`) or ECS Service Connect aliases — avoiding CORS issues and hardcoded EC2 IPs in your React build.

---

## Repository Structure

```text
.
├── auth-service/                 # Spring Boot authentication & user profile service (port 8081)
│   ├── Dockerfile                # Multi-stage Maven 17 build -> Eclipse Temurin 17 JRE runtime
│   ├── pom.xml
│   └── src/main/resources/application.properties
├── video-service/                # Spring Boot video catalog, upload & streaming service (port 8082)
│   ├── Dockerfile                # Multi-stage Maven 17 build -> Eclipse Temurin 17 JRE runtime
│   ├── pom.xml
│   └── src/main/resources/application.properties
├── frontend/                     # React + Vite + Tailwind frontend served by Nginx (port 80)
│   ├── Dockerfile                # Multi-stage Node 20 build -> nginx:1.27-alpine
│   ├── nginx.conf                # Reverse proxy for /api/auth/, /api/payments/, /api/videos/
│   ├── package.json
│   └── src/
├── k8s/                          # Kubernetes manifests (Namespace, Deployments, Services)
│   ├── 00-namespace.yaml
│   ├── 01-auth-service.yaml
│   ├── 02-video-service.yaml
│   └── 03-frontend.yaml
├── .env.example                  # Sample environment variables (never commit real secrets)
└── README.md
```

---

## AWS Pre-Setup Checklist (All Services in Order)

Follow this order before starting the containers so every AWS service connects cleanly on the first try:

| Order | AWS Service | Key Configuration | Security / Verification |
| :--- | :--- | :--- | :--- |
| **1** | **Region & VPC** | Pick one region for everything (e.g. `ap-south-1` Mumbai). Use the same VPC for EC2, RDS, and ALB/ECS. | Never split EC2 and RDS across different VPCs unless peering is configured. |
| **2** | **Security Groups** | Create 3 groups: `streamverse-ec2-sg`, `streamverse-rds-sg`, and *(optional)* `streamverse-alb-sg`. | See exact port rules below. Never open `3306`, `8081`, or `8082` to `0.0.0.0/0`. |
| **3** | **Amazon RDS (MySQL 8.4)** | `db.t3.micro`, storage `gp3`, **Public access = No**, attach `streamverse-rds-sg`. | Test from EC2 with `nc -zv <RDS_ENDPOINT> 3306`. |
| **4** | **Amazon S3** | Create bucket `streamverse-media-<unique-id>`, keep **Block all public access = ON**, add CORS rule. | Videos/thumbnails stay private and are served via presigned URLs or CloudFront OAC. |
| **5** | **IAM Role (No Access Keys!)** | Create IAM Role (`streamverse-ec2-s3-role`) with least-privilege S3 policy (plus ECR/Secrets read if used). | Attach directly to EC2 (**Actions → Security → Modify IAM role**) or as ECS Task Role. |
| **6** | **AWS Secrets Manager** *(recommended)* | Store `DB_PASSWORD` and optional `GEMINI_API_KEY` as secrets instead of plain `.env` files. | Grant the IAM Role `secretsmanager:GetSecretValue` only on those specific secrets. |
| **7** | **EC2 Host** | Ubuntu 22.04/24.04 LTS (`t3.small` recommended), 20–30 GB `gp3` root volume, attach `streamverse-ec2-sg` + IAM Role. | Verify role works: `aws sts get-caller-identity` and `aws s3 ls s3://<YOUR_BUCKET>`. |
| **8** | **Optional: ALB + ACM + Route 53** | Point your domain to an Application Load Balancer with a free **ACM TLS certificate** on port `443`. | Redirect HTTP `80` → HTTPS `443` and forward traffic internally to port `80` of the frontend. |

**Exact Security Group Inbound Rules:**

| Security Group | Inbound Port | Source | Purpose |
| :--- | :--- | :--- | :--- |
| `streamverse-ec2-sg` | `TCP 22` | **My IP** | SSH access for setup |
| `streamverse-ec2-sg` | `TCP 80` | `0.0.0.0/0` (or `streamverse-alb-sg` if using ALB) | Public Nginx frontend |
| `streamverse-ec2-sg` | `TCP 443` | `0.0.0.0/0` | HTTPS (if terminating TLS on EC2/ALB) |
| `streamverse-rds-sg` | `TCP 3306` | **`streamverse-ec2-sg`** *(Security Group ID)* | Private MySQL JDBC from backend only |

---

## AWS Prerequisites

- An active **AWS account** (recommended region: `ap-south-1` Mumbai).
- An **EC2 instance** running **Ubuntu 22.04 / 24.04 LTS** or **Amazon Linux 2023** (`t3.small` or larger recommended for Maven/Node builds).
- **Security Group** inbound rules on EC2:
  - `TCP 22` (SSH) — restrict to **My IP**.
  - `TCP 80` (HTTP) — open to `0.0.0.0/0` (and `443` once TLS/HTTPS is configured).
  - *(Keep `8081`, `8082`, and `3306` closed to the public internet.)*

---

## Step 1 — Provision Amazon RDS (MySQL)

1. Open **AWS Console → RDS → Create database**.
2. Choose **Standard create → MySQL** (`8.4.x`), template **Free tier** (`db.t3.micro`, storage type `gp3`).
3. Set a master username (e.g. `admin`) and strong master password — store them securely.
4. Under **Connectivity**:
   - Place RDS in the **same VPC** as your EC2 instance.
   - Set **Public access** to **No**.
   - Create or choose a VPC Security Group allowing **Inbound TCP `3306`** **only** from your EC2 Security Group.
5. Note the generated **RDS Endpoint** (e.g. `streamverse-db.xxxxxx.ap-south-1.rds.amazonaws.com`).
6. Test connectivity from EC2:
   ```bash
   nc -zv <RDS_ENDPOINT> 3306
   ```

> Both services include `createDatabaseIfNotExist=true` in their JDBC URLs, so `streamverse_auth_db` and `streamverse_video_db` are created automatically on first startup.

---

## Step 2 — Launch & Prepare AWS EC2

SSH into your EC2 instance and install Docker and Git:

```bash
ssh -i your-key.pem ubuntu@<EC2_PUBLIC_IP>

# Update packages and install Git + Docker (Ubuntu)
sudo apt-get update -y
sudo apt-get install -y git docker.io netcat-openbsd
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"

# Log out and back in once so docker works without sudo
exit
```

Reconnect and clone your repository:

```bash
ssh -i your-key.pem ubuntu@<EC2_PUBLIC_IP>
git clone https://github.com/<YOUR_ORG_OR_USER>/<YOUR_REPO>.git streamverse
cd streamverse
```

Export your database environment variables in your current shell (or store them in a root-protected `.env` file **never** committed to Git):

```bash
export DB_HOST="<RDS_ENDPOINT>"
export DB_PORT="3306"
export DB_NAME_AUTH="streamverse_auth_db"
export DB_NAME_VIDEO="streamverse_video_db"
export DB_USERNAME="admin"
export DB_PASSWORD="<YOUR_RDS_PASSWORD>"
```

---

## Step 3 — Build & Run Containers on EC2

Every Dockerfile uses a clean **multi-stage build**, so you do not need Java, Maven, or Node installed on the EC2 host.

```bash
# 1. Create a private Docker bridge network for internal DNS aliases
docker network create streamverse-net 2>/dev/null || true

# 2. Build the three production images
docker build -t auth-backend:v1 ./auth-service
docker build -t video-backend:v1 ./video-service
docker build -t streamverse-frontend:v1 ./frontend

# 3. Create a persistent Docker volume for uploaded videos and thumbnails
docker volume create streamverse-uploads

# 4. Run auth-service (internal port 8081)
docker run -d \
  --name auth-cont \
  --network streamverse-net \
  --network-alias auth-service \
  --restart unless-stopped \
  -e DB_HOST="$DB_HOST" \
  -e DB_PORT="$DB_PORT" \
  -e DB_NAME_AUTH="$DB_NAME_AUTH" \
  -e DB_USERNAME="$DB_USERNAME" \
  -e DB_PASSWORD="$DB_PASSWORD" \
  auth-backend:v1

# 5. Run video-service (internal port 8082) with persistent uploads volume
docker run -d \
  --name video-cont \
  --network streamverse-net \
  --network-alias video-service \
  --restart unless-stopped \
  -v streamverse-uploads:/app/uploads \
  -e DB_HOST="$DB_HOST" \
  -e DB_PORT="$DB_PORT" \
  -e DB_NAME_VIDEO="$DB_NAME_VIDEO" \
  -e DB_USERNAME="$DB_USERNAME" \
  -e DB_PASSWORD="$DB_PASSWORD" \
  video-backend:v1

# 6. Run Nginx frontend (public port 80)
docker run -d \
  --name frontend-cont \
  --network streamverse-net \
  --restart unless-stopped \
  -p 80:80 \
  streamverse-frontend:v1
```

> **Note:** Only the frontend exposes port `80` publicly. `auth-service` and `video-service` are reached safely over `streamverse-net` via Nginx.

---

## Step 4 — Verify Health & Open the App

```bash
# Confirm all three containers are running
docker ps

# Check backend health through Nginx
curl -s http://localhost/api/auth/health
curl -s http://localhost/api/videos/health

# Tail logs if anything looks unexpected
docker logs --tail 50 auth-cont
docker logs --tail 50 video-cont
docker logs --tail 50 frontend-cont
```

Open your browser at:

```text
http://<EC2_PUBLIC_IP>
```

---

## Attach Amazon S3 to `video-service` (Complete Guide)

By default, `video-service` writes uploads to local disk (`UPLOAD_DIR=/app/uploads` backed by a Docker volume). To store and stream videos & custom thumbnails durably in **Amazon S3** (recommended before scaling beyond one EC2 instance), complete the AWS setup and backend wiring below.

### Part A — Create & Configure the S3 Bucket
1. Open **AWS Console → S3 → Create bucket**.
2. Choose a globally unique name (e.g., `streamverse-media-yourname-2025`) in the **same region** as EC2/RDS (`ap-south-1`).
3. Leave **Block all public access** turned **ON** (do **not** make your bucket public).
4. Enable **Default encryption** (`SSE-S3` / Amazon S3 managed keys) and click **Create bucket**.
5. Open your new bucket → **Permissions → Cross-origin resource sharing (CORS) → Edit**, and add:
   ```json
   [
     {
       "AllowedHeaders": ["*"],
       "AllowedMethods": ["GET", "PUT", "HEAD"],
       "AllowedOrigins": ["http://<EC2_PUBLIC_IP>", "https://<YOUR_DOMAIN>"],
       "ExposeHeaders": ["ETag", "Content-Length", "Content-Range"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```

### Part B — Create Least-Privilege IAM Policy & Role (No Access Keys!)
1. Open **AWS Console → IAM → Policies → Create policy → JSON**:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": ["s3:ListBucket"],
         "Resource": "arn:aws:s3:::streamverse-media-yourname-2025"
       },
       {
         "Effect": "Allow",
         "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
         "Resource": "arn:aws:s3:::streamverse-media-yourname-2025/*"
       }
     ]
   }
   ```
   Save it as `StreamVerseVideoS3Policy`.
2. Open **IAM → Roles → Create role → AWS service → EC2** *(or **Elastic Container Service Task** if running on Fargate)*.
3. Attach `StreamVerseVideoS3Policy` and name the role `streamverse-ec2-s3-role`.
4. Open **EC2 → Instances → Select your instance → Actions → Security → Modify IAM role**, pick `streamverse-ec2-s3-role`, and save.
5. Verify on EC2 (no `aws configure` keys needed!):
   ```bash
   sudo apt-get install -y awscli
   aws sts get-caller-identity
   aws s3 ls s3://streamverse-media-yourname-2025
   ```

### Part C — Wire AWS SDK v2 into `video-service`
1. Add AWS SDK for Java v2 (`s3` module) inside `video-service/pom.xml` `<dependencies>`:
   ```xml
   <dependency>
       <groupId>software.amazon.awssdk</groupId>
       <artifactId>s3</artifactId>
       <version>2.29.0</version>
   </dependency>
   ```
2. Add optional S3 settings to `video-service/src/main/resources/application.properties`:
   ```properties
   aws.s3.bucket=${S3_BUCKET:}
   aws.s3.region=${AWS_REGION:ap-south-1}
   ```
3. Create `video-service/src/main/java/com/streamverse/video/S3StorageService.java`:
   ```java
   package com.streamverse.video;

   import org.springframework.beans.factory.annotation.Value;
   import org.springframework.stereotype.Service;
   import org.springframework.web.multipart.MultipartFile;
   import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
   import software.amazon.awssdk.core.sync.RequestBody;
   import software.amazon.awssdk.regions.Region;
   import software.amazon.awssdk.services.s3.S3Client;
   import software.amazon.awssdk.services.s3.model.*;
   import software.amazon.awssdk.services.s3.presigner.S3Presigner;
   import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

   import java.io.IOException;
   import java.time.Duration;

   @Service
   public class S3StorageService {
       private final String bucket;
       private final S3Client s3Client;
       private final S3Presigner presigner;

       public S3StorageService(
               @Value("${aws.s3.bucket:}") String bucket,
               @Value("${aws.s3.region:ap-south-1}") String region) {
           this.bucket = bucket;
           Region awsRegion = Region.of(region);
           this.s3Client = S3Client.builder()
               .region(awsRegion)
               .credentialsProvider(DefaultCredentialsProvider.create())
               .build();
           this.presigner = S3Presigner.builder()
               .region(awsRegion)
               .credentialsProvider(DefaultCredentialsProvider.create())
               .build();
       }

       public boolean isEnabled() {
           return bucket != null && !bucket.isBlank();
       }

       public String upload(String key, MultipartFile file) throws IOException {
           PutObjectRequest req = PutObjectRequest.builder()
               .bucket(bucket)
               .key(key)
               .contentType(file.getContentType())
               .build();
           s3Client.putObject(req, RequestBody.fromInputStream(file.getInputStream(), file.getSize()));
           return key; // Store this S3 key in RDS (e.g. "videos/123_clip.mp4")
       }

       public String createPresignedGetUrl(String key, Duration ttl) {
           GetObjectRequest getReq = GetObjectRequest.builder()
               .bucket(bucket)
               .key(key)
               .build();
           GetObjectPresignRequest presignReq = GetObjectPresignRequest.builder()
               .signatureDuration(ttl)
               .getObjectRequest(getReq)
               .build();
           return presigner.presignGetObject(presignReq).url().toString();
       }

       public void delete(String key) {
           s3Client.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(key).build());
       }
   }
   ```
4. In `VideoController.java`:
   - On **upload**: call `s3StorageService.upload("videos/" + safeFilename, file)` (and `"thumbnails/" + safeThumbName` for cover art) and store the S3 object key in RDS instead of local path.
   - On **playback / download**: generate a short-lived signed URL with `s3StorageService.createPresignedGetUrl(key, Duration.ofMinutes(30))` and return it to the browser (S3 natively supports `HTTP 206 Range` seeking out of the box!).
   - On **delete**: call `s3StorageService.delete(key)`.
5. Rebuild `video-service` and pass `S3_BUCKET` and `AWS_REGION` when starting the container:
   ```bash
   docker build -t video-backend:v2 ./video-service
   docker stop video-cont && docker rm video-cont

   docker run -d \
     --name video-cont \
     --network streamverse-net \
     --network-alias video-service \
     --restart unless-stopped \
     -e DB_HOST="$DB_HOST" \
     -e DB_PORT="$DB_PORT" \
     -e DB_NAME_VIDEO="$DB_NAME_VIDEO" \
     -e DB_USERNAME="$DB_USERNAME" \
     -e DB_PASSWORD="$DB_PASSWORD" \
     -e S3_BUCKET="streamverse-media-yourname-2025" \
     -e AWS_REGION="ap-south-1" \
     video-backend:v2
   ```

> **Tip (Free Tier & Performance):** Put **Amazon CloudFront** with **Origin Access Control (OAC)** in front of your private S3 bucket when you have heavy traffic — CloudFront caches video chunks globally and lowers S3 egress costs. On ECS Fargate, assign `streamverse-ec2-s3-role` as the **Task Role** (not just the Execution Role).

---

## Step 5 — Push Images to Amazon ECR & Deploy to ECS Fargate

When moving beyond a single EC2 host to managed containers:

```bash
REGION="ap-south-1"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
ECR_URI="${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com"

# 1. Create ECR repositories
for repo in streamverse-auth streamverse-video streamverse-frontend; do
  aws ecr create-repository --repository-name "$repo" --region "$REGION" 2>/dev/null || true
done

# 2. Authenticate Docker to ECR
aws ecr get-login-password --region "$REGION" | \
  docker login --username AWS --password-stdin "$ECR_URI"

# 3. Tag and push
docker tag auth-backend:v1         "${ECR_URI}/streamverse-auth:v1"
docker tag video-backend:v1        "${ECR_URI}/streamverse-video:v1"
docker tag streamverse-frontend:v1 "${ECR_URI}/streamverse-frontend:v1"

docker push "${ECR_URI}/streamverse-auth:v1"
docker push "${ECR_URI}/streamverse-video:v1"
docker push "${ECR_URI}/streamverse-frontend:v1"
```

**ECS Fargate setup summary:**
1. Create cluster `streamverse-cluster` (Launch type: **Fargate**) inside the same VPC as RDS.
2. Create Task Definitions (`awsvpc`) for `auth-service` (`8081`), `video-service` (`8082`), and `frontend` (`80`).
3. Inject `DB_HOST`, `DB_USERNAME`, and `DB_PASSWORD` using **AWS Secrets Manager / SSM Parameter Store**.
4. Enable **ECS Service Connect** with aliases `auth-service` and `video-service` so `nginx.conf` keeps working unchanged.
5. Attach an **Application Load Balancer (ALB)** routing port `80`/`443` to the frontend target group, and attach **Amazon EFS** to `/app/uploads` (or refactor uploads to **Amazon S3** for horizontal scaling).

---

## Kubernetes / EKS Deployment

Update the `image:` fields in `k8s/01-auth-service.yaml`, `k8s/02-video-service.yaml`, and `k8s/03-frontend.yaml` with your ECR or Docker Hub registry URI, add a Kubernetes `Secret` for database credentials, and apply:

```bash
kubectl apply -f k8s/00-namespace.yaml
kubectl apply -f k8s/01-auth-service.yaml
kubectl apply -f k8s/02-video-service.yaml
kubectl apply -f k8s/03-frontend.yaml

kubectl get pods,svc -n streamverse
```

---

## Environment Variables Reference

| Variable | Service | Default | Description |
| :--- | :--- | :--- | :--- |
| `DB_HOST` | `auth`, `video` | `mysql` | Amazon RDS or MySQL hostname |
| `DB_PORT` | `auth`, `video` | `3306` | MySQL port |
| `DB_NAME_AUTH` | `auth-service` | `streamverse_auth_db` | Auth database name |
| `DB_NAME_VIDEO` | `video-service` | `streamverse_video_db` | Video catalog database name |
| `DB_USERNAME` | `auth`, `video` | `admin` | Database username |
| `DB_PASSWORD` | `auth`, `video` | *(empty)* | Database password (pass via env / Secrets Manager) |
| `UPLOAD_DIR` | `video-service` | `/app/uploads` | Local disk directory for uploads when S3 is disabled |
| `S3_BUCKET` | `video-service` | *(empty)* | Amazon S3 bucket name for durable video & thumbnail storage |
| `AWS_REGION` | `video-service` | `ap-south-1` | AWS region of the S3 bucket |
| `RAZORPAY_KEY_ID` | `auth-service` | *(optional)* | Razorpay Key ID (omit to keep test checkout mode) |
| `RAZORPAY_KEY_SECRET` | `auth-service` | *(optional)* | Razorpay Key Secret (server-side only) |

---

## Jenkins CI/CD Pipeline Hints

Because all Dockerfiles are self-contained multi-stage builds, a Jenkins pipeline only needs:
1. **Checkout** source code from GitHub.
2. **Build images** (`docker build` for `auth-service`, `video-service`, and `frontend`).
3. **Push images** to Amazon ECR or Docker Hub with build tag (`$BUILD_NUMBER`).
4. **Deploy** via SSH to EC2 (stop old container, `docker run` new tag with env credentials from Jenkins Credentials Binding) or trigger an ECS rolling update (`aws ecs update-service --force-new-deployment`).

---

## Troubleshooting

| Issue | Likely Cause & Fix |
| :--- | :--- |
| `host not found in upstream "auth-service"` | Frontend started without joining `streamverse-net` or backend lacks `--network-alias auth-service`. Recreate containers on the same network with the aliases shown in Step 3. |
| `Failed to load driver class com.mysql.cj.jdbc.Driver` | `pom.xml` missing `mysql-connector-j` or broken XML. Fix `pom.xml` and rebuild with `--no-cache`. |
| `Communications link failure` to RDS | Security group missing inbound TCP `3306` from EC2, or wrong `DB_HOST`. Verify with `nc -zv <RDS_ENDPOINT> 3306`. |
| `413 Request Entity Too Large` on upload | Check `client_max_body_size 2048M;` in `frontend/nginx.conf` and `spring.servlet.multipart.max-file-size=2048MB` in `video-service/src/main/resources/application.properties`. |
| Docker build fails with Java version mismatch | Ensure both builder and runtime stages use Java 17 (`maven:3.9-eclipse-temurin-17-alpine` and `eclipse-temurin:17-jre-alpine`). |
| `db.t3.micro` storage error in RDS | Switch storage type from `gp2` to `gp3` in the chosen Availability Zone. |

---

## Production Hardening Checklist

- Serve traffic over **HTTPS** using **AWS Certificate Manager (ACM)** on an ALB (or Certbot/Let's Encrypt on EC2).
- Store `DB_PASSWORD` and API credentials in **AWS Secrets Manager** instead of plain shell files.
- Use **Amazon S3 + CloudFront** for uploaded video/thumbnail storage and CDN streaming across multiple instances.
- Replace simple SHA-256 password hashing in the Java `AuthController` with **BCrypt** (`spring-security-crypto`) and signed **JWT** tokens.
- Enable **CloudWatch Logs**, automated RDS backups, and least-privilege IAM roles on EC2/ECS.
