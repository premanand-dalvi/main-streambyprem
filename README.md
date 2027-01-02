<div align="center">

# StreamVerse

**Curated Cinema & Independent Video Streaming Platform**

Full-stack microservices streaming platform built with **React**, **Nginx**, **Spring Boot (Java 17)**, **Docker**, and **AWS** — featuring multi-stage container builds, reverse proxying, private VPC networking, **Amazon RDS MySQL 8.4**, and **Amazon EFS / EBS** persistent media storage.

<p>
  <img alt="Frontend" src="https://img.shields.io/badge/Frontend-React_18_+_Vite_+_Tailwind-0d0d0f?style=flat-square&logo=react&logoColor=d9a441" />
  <img alt="Backend" src="https://img.shields.io/badge/Backend-Spring_Boot_3_+_Java_17-141418?style=flat-square&logo=springboot&logoColor=d9a441" />
  <img alt="Database" src="https://img.shields.io/badge/Database-Amazon_RDS_MySQL_8.4-141418?style=flat-square&logo=mysql&logoColor=d9a441" />
  <img alt="Storage" src="https://img.shields.io/badge/Storage-Amazon_EFS_%7C_EBS_gp3-141418?style=flat-square&logo=amazonaws&logoColor=d9a441" />
  <img alt="Containers" src="https://img.shields.io/badge/Containers-Docker_+_Nginx_1.27-141418?style=flat-square&logo=docker&logoColor=d9a441" />
</p>

<p>
  <a href="https://main-streambyprem-1.onrender.com"><strong>Live Demo → https://main-streambyprem-1.onrender.com</strong></a>
</p>

<img src="./frontend/public/images/streamverse-preview.jpg" alt="StreamVerse Editorial Cinema Interface" width="100%" />

</div>

---

## Visual Showcase

Every title in the default catalog is a genuine open-license film with bespoke widescreen theatrical artwork — paired with an editorial dark-room interface designed for focused viewing.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./frontend/public/images/cinema-tears-of-steel.jpg" alt="Tears of Steel" width="100%" /><br/>
      <strong>Tears of Steel</strong> · Sci-Fi · 4K · 12:14
    </td>
    <td width="50%" align="center">
      <img src="./frontend/public/images/cinema-sintel.jpg" alt="Sintel" width="100%" /><br/>
      <strong>Sintel</strong> · Fantasy · 4K · 14:48
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./frontend/public/images/cinema-big-buck-bunny.jpg" alt="Big Buck Bunny" width="100%" /><br/>
      <strong>Big Buck Bunny</strong> · Animation · 4K · 09:56
    </td>
    <td width="50%" align="center">
      <img src="./frontend/public/images/cinema-elephants-dream.jpg" alt="Elephants Dream" width="100%" /><br/>
      <strong>Elephants Dream</strong> · Sci-Fi · 1080p · 10:53
    </td>
  </tr>
</table>

<p align="center">
  <img src="./frontend/public/images/auth-cinema-lobby.jpg" alt="StreamVerse Sign-In Experience" width="88%" /><br/>
  <sub><em>Split editorial sign-in experience crafted with Playfair Display, DM Sans, and JetBrains Mono.</em></sub>
</p>

---

## Table of Contents

- [Overview & Key Features](#overview--key-features)
- [Architecture](#architecture)
- [Media Storage Decision — Why Amazon EFS & EBS](#media-storage-decision--why-amazon-efs--ebs)
- [Repository Structure](#repository-structure)
- [AWS Pre-Setup Checklist (All Services in Order)](#aws-pre-setup-checklist-all-services-in-order)
- [Step 1 — Provision Amazon RDS (MySQL 8.4)](#step-1--provision-amazon-rds-mysql-84)
- [Step 2 — Attach Persistent Media Storage (Amazon EFS or EBS)](#step-2--attach-persistent-media-storage-amazon-efs-or-ebs)
- [Step 3 — Launch & Prepare AWS EC2](#step-3--launch--prepare-aws-ec2)
- [Step 4 — Build & Run Containers on EC2](#step-4--build--run-containers-on-ec2)
- [Step 5 — Verify Health & Open the App](#step-5--verify-health--open-the-app)
- [Step 6 — Push Images to Amazon ECR & Deploy to ECS Fargate](#step-6--push-images-to-amazon-ecr--deploy-to-ecs-fargate)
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
| **Creator Studio** | Upload original videos (`MP4`, `WebM`, `MOV`, `M4V`, `MKV`) alongside **custom thumbnail images** (`JPG`, `PNG`, `WebP`) directly from the device with live 16:9 preview, progress bar, and public/private visibility toggles. |
| **Accounts & Social** | Sign up/sign in, editable creator profile, **My List**, **Watch History** with automatic resume playback, Like/Dislike toggles, comments, and channel **Subscribe** counts. |
| **Memberships** | Tiered streaming and upload limits (`Free`, `Mobile`, `Basic`, `Standard`, `Premium`) with built-in test checkout mode and optional server-side Razorpay integration. |
| **Ops-Friendly Design** | Clean multi-stage Dockerfiles (`maven:3.9-eclipse-temurin-17-alpine`, `node:20-alpine`, `nginx:1.27-alpine`), zero hardcoded credentials, and Nginx reverse proxying so no backend IP is needed in frontend `.env` files. |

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
                             │ JDBC                 │ JDBC    │ POSIX Mount
                             ▼                      ▼         ▼
                    ┌────────────────────────────────┐  ┌──────────────────┐
                    │     Amazon RDS (MySQL 8.4)     │  │ Amazon EFS / EBS │
                    │  streamverse_auth_db           │  │   /app/uploads   │
                    │  streamverse_video_db  (:3306) │  │ (videos & thumbs)│
                    └────────────────────────────────┘  └──────────────────┘
```

- **Why Nginx reverse proxy?** All browser API requests go to the same origin (`/api/auth`, `/api/videos`, `/api/payments`). Location blocks omit trailing slashes so **Spring Boot 3.2.5** receives exact paths (avoiding `301 → 404` on `/api/videos`). Nginx forwards requests internally over `streamverse-net` — eliminating CORS issues and hardcoded EC2 IPs in the frontend build.

---

## Media Storage Decision — Why Amazon EFS & EBS

StreamVerse uses **Amazon EFS** (for multi-instance/ECS/EKS deployments) and **Amazon EBS `gp3`** (for single-EC2 deployments) mounted at `/app/uploads` instead of object storage for this stage of the architecture.

| Engineering Factor | Why EFS / EBS Fits StreamVerse Better Here |
| :--- | :--- |
| **Predictable Cost & Zero API Request Fees** | High-frequency video scrubbing (`HTTP 206` byte-range requests) and repeated thumbnail reads generate many small requests. With EFS/EBS, storage cost is straightforward without accumulating per-request `GET`/`PUT` charges or extra NAT/data-transfer hops during active development and moderate traffic. |
| **Zero Vendor Lock-In & Clean Codebase** | `video-service` reads and writes standard POSIX paths via Java NIO / Spring `UrlResource`. No cloud-specific storage SDK is coupled into application logic, keeping the Docker image smaller, builds faster, and the exact same container portable across local Docker, EC2, ECS Fargate, and Kubernetes. |
| **Low-Latency Local & VPC Throughput** | EBS `gp3` delivers direct SSD IOPS inside the host with sub-millisecond latency. EFS runs privately inside the same VPC over NFSv4.1, letting multiple containers and Availability Zones share one consistent media directory with zero data duplication. |
| **Faster Operations & Simpler Blast Radius** | Access is controlled strictly at the network layer via VPC Security Groups (`TCP 2049`), avoiding extra public bucket exposure risks, cross-origin policies, and signed-URL lifecycle management while keeping media private inside the VPC. |
| **Clear Path to Global Scale** | If StreamVerse later grows to serve global multi-region traffic, static assets and transcoded HLS/DASH segments can be offloaded to an object store behind **Amazon CloudFront** without changing core catalog/auth services. |

---

## Repository Structure

```text
.
├── auth-service/                 # Spring Boot auth, profile & payments service (port 8081)
│   ├── Dockerfile                # Multi-stage Maven 17 build -> Eclipse Temurin 17 JRE runtime
│   ├── pom.xml
│   └── src/main/java/com/streamverse/auth/
│       ├── AuthController.java   # Salted signup/login, Bearer token, /me, /logout, /profile
│       ├── PaymentController.java # Plans config, sandbox checkout orders & verify
│       ├── TokenUtil.java        # HMAC-SHA256 stateless token signer & verifier
│       └── User.java             # JPA entity synced to Amazon RDS MySQL
├── video-service/                # Spring Boot video catalog, upload & streaming service (port 8082)
│   ├── Dockerfile                # Multi-stage Maven 17 build -> Eclipse Temurin 17 JRE runtime
│   ├── pom.xml
│   └── src/main/java/com/streamverse/video/
│       ├── VideoController.java  # 4 open-license films, dual video+thumbnail upload, streaming
│       ├── TokenUtil.java        # HMAC-SHA256 Bearer token verifier
│       └── VideoItem.java        # JPA entity synced to Amazon RDS MySQL
├── frontend/                     # React + Vite + Tailwind frontend served by Nginx (port 80)
│   ├── Dockerfile                # Multi-stage Node 20 build -> nginx:1.27-alpine
│   ├── nginx.conf                # Reverse proxy for /api/auth, /api/payments, /api/videos
│   ├── public/images/            # Editorial posters & README preview visuals
│   └── src/
├── k8s/                          # Kubernetes manifests (Namespace, Deployments, Services)
│   ├── 00-namespace.yaml
│   ├── 01-auth-service.yaml
│   ├── 02-video-service.yaml
│   └── 03-frontend.yaml
├── docker-compose.yml            # One-command stack (auth-service, video-service, frontend)
├── .env.example                  # Sample environment variables (never commit real secrets)
└── README.md
```

---

## AWS Pre-Setup Checklist (All Services in Order)

Complete these items in order before starting the containers so every AWS service connects cleanly inside your VPC:

| Order | AWS Service | Key Configuration | Verification |
| :--- | :--- | :--- | :--- |
| **1** | **Region & VPC** | Pick one region for all resources (e.g. `ap-south-1` Mumbai). Keep EC2, RDS, EFS, and ALB/ECS in the **same VPC**. | Confirm matching VPC ID across EC2, RDS, and EFS consoles. |
| **2** | **Security Groups** | Create `streamverse-ec2-sg`, `streamverse-rds-sg`, and `streamverse-efs-sg`. | See exact inbound rules below — never expose `3306`, `2049`, `8081`, or `8082` publicly. |
| **3** | **Amazon RDS (MySQL 8.4)** | `db.t3.micro`, storage `gp3`, **Public access = No**, attach `streamverse-rds-sg`. | `nc -zv <RDS_ENDPOINT> 3306` from EC2. |
| **4** | **Amazon EFS** *(or EBS `gp3`)* | Create regional EFS `streamverse-media` in the same VPC with `streamverse-efs-sg` *(use a Docker/EBS volume for a single EC2 host)*. | `df -h /mnt/efs` shows mounted NFSv4.1 drive. |
| **5** | **AWS Secrets Manager** *(recommended)* | Store `DB_PASSWORD` and optional keys securely outside Git; attach read-only IAM Role to EC2/ECS. | Never commit plaintext passwords into `application.properties`. |
| **6** | **EC2 Host** | Ubuntu 22.04 / 24.04 LTS (`t3.small` recommended), `20–30 GB gp3` root disk, attach `streamverse-ec2-sg`. | `docker --version` and `curl -I http://localhost`. |
| **7** | **Optional: ALB + ACM + Route 53** | Point your domain to an Application Load Balancer with a free **ACM TLS certificate** on port `443`. | Redirect HTTP `80` → HTTPS `443` and target frontend `:80`. |

**Exact Security Group Inbound Rules:**

| Security Group | Inbound Port | Source | Purpose |
| :--- | :--- | :--- | :--- |
| `streamverse-ec2-sg` | `TCP 22` | **My IP** | Administrative SSH access |
| `streamverse-ec2-sg` | `TCP 80` | `0.0.0.0/0` *(or ALB SG)* | Public Nginx frontend |
| `streamverse-ec2-sg` | `TCP 443` | `0.0.0.0/0` | HTTPS traffic |
| `streamverse-rds-sg` | `TCP 3306` | **`streamverse-ec2-sg`** *(SG ID)* | Private MySQL JDBC from backend only |
| `streamverse-efs-sg` | `TCP 2049` (NFS) | **`streamverse-ec2-sg`** *(SG ID)* | Private EFS mount from EC2 / ECS tasks |

---

## Step 1 — Provision Amazon RDS (MySQL 8.4)

1. Open **AWS Console → RDS → Create database**.
2. Choose **Standard create → MySQL** (`8.4.x`), template **Free tier** (`db.t3.micro`, storage type **`gp3`**).
3. Set a master username (e.g. `admin`) and strong password — store them securely.
4. Under **Connectivity**:
   - Place RDS in the **same VPC** as EC2.
   - Set **Public access** to **No**.
   - Attach **`streamverse-rds-sg`** allowing inbound `TCP 3306` only from `streamverse-ec2-sg`.
5. Note the generated **RDS Endpoint** (e.g. `streamverse-db.xxxxxx.ap-south-1.rds.amazonaws.com`).
6. Test connectivity from EC2:
   ```bash
   nc -zv <RDS_ENDPOINT> 3306
   ```

> Both Spring Boot services include `createDatabaseIfNotExist=true` in their JDBC URLs, so `streamverse_auth_db` and `streamverse_video_db` are created automatically on first startup.

---

## Step 2 — Attach Persistent Media Storage (Amazon EFS or EBS)

**Is EFS mandatory? No.** `video-service` simply writes uploaded videos and thumbnails to `/app/uploads`. Pick the simplest storage option for your deployment — **zero code changes required**:

| Deployment Setup | Recommended Storage | Needs Manual Mounting? |
| :--- | :--- | :--- |
| **Single EC2 (Easiest)** | **Docker Named Volume (`streamverse-uploads`)** on EBS `gp3` | **No** — 1 line in Docker / Compose |
| **Multi-EC2 with EFS** | **Amazon EFS** via EC2 Launch Wizard (*Add shared file system*) | **No** — AWS auto-mounts it at `/mnt/efs/fs1` |
| **ECS Fargate / EKS** | **Amazon EFS** selected from Task Definition dropdown | **No** — mounted at `/app/uploads` |

---

### Option A — Docker Named Volume on EBS `gp3` (Best & Easiest for Single EC2)

No `nfs-common`, no `mount`, no `/etc/fstab`, and no extra Security Group port `2049`:

- **With `docker-compose.yml`** (already configured in this repo):
  ```bash
  docker compose up -d --build
  ```
- **With plain `docker run`:** pass this single flag to `video-service`:
  ```bash
  -v streamverse-uploads:/app/uploads
  ```
- **Verify anytime:**
  ```bash
  docker volume ls   # shows streamverse-uploads
  ```
  Uploaded videos and custom thumbnails persist even when you remove or rebuild the `video-service` container.

---

### Option B — Amazon EFS via AWS Console (Zero Manual Commands)

Use this when running **multiple EC2 instances or ECS tasks** so every container shares the exact same uploaded media folder.

#### 1. On EC2 (Auto-Mount via Launch Wizard)
1. Open **AWS Console → EFS → Create file system**.
2. Enter name **`streamverse-media`**, select your **EC2 VPC**, and click **Create**.
3. Open **AWS Console → EC2 → Launch instance**.
4. Scroll to **Configure storage → File systems → Edit → Add shared file system**.
5. Select **`streamverse-media`** and keep **Automatically create and attach security groups** checked *(AWS opens port `2049` and configures auto-mount on boot automatically)*.
6. Note the mount path shown by AWS (typically **`/mnt/efs/fs1`**), then launch the instance.
7. Run `video-service` pointing `/app/uploads` to that path:
   ```bash
   -v /mnt/efs/fs1:/app/uploads
   ```

#### 2. On ECS Fargate (Dropdown Only)
1. Ensure the EFS Security Group allows inbound **`NFS (TCP 2049)`** from your ECS Security Group.
2. Open your **Task Definition → Storage → Volumes → Add volume**:
   - **Volume type:** `EFS`
   - **File system ID:** select **`streamverse-media`**
3. Inside the **`video-service`** container → **Mount points**:
   - **Source volume:** select the EFS volume you added
   - **Container path:** `/app/uploads`

<details>
<summary><strong>Advanced: Manual EFS Mount CLI (for an already-running EC2 instance)</strong></summary>

If your EC2 instance is already launched and you cannot use the Launch Wizard, mount EFS manually over NFSv4.1 (make sure `streamverse-efs-sg` allows inbound `TCP 2049` from `streamverse-ec2-sg`):

```bash
sudo apt-get update -y && sudo apt-get install -y nfs-common
sudo mkdir -p /mnt/efs

export EFS_DNS="<YOUR_EFS_DNS_NAME>"
sudo mount -t nfs4 -o nfsvers=4.1 "${EFS_DNS}:/" /mnt/efs

# Persist mount across EC2 restarts
echo "${EFS_DNS}:/ /mnt/efs nfs4 defaults,_netdev 0 0" | sudo tee -a /etc/fstab

# Verify and mount into video-service
df -h /mnt/efs
# -v /mnt/efs:/app/uploads
```

</details>

---

## Step 3 — Launch & Prepare AWS EC2

SSH into your EC2 instance and install Git, Docker, and networking utilities:

```bash
ssh -i your-key.pem ubuntu@<EC2_PUBLIC_IP>

sudo apt-get update -y
sudo apt-get install -y git docker.io netcat-openbsd nfs-common
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"

# Re-login once so docker runs without sudo
exit
```

Clone the repository and export runtime environment variables (keep credentials out of Git):

```bash
ssh -i your-key.pem ubuntu@<EC2_PUBLIC_IP>
git clone https://github.com/<YOUR_ORG_OR_USER>/<YOUR_REPO>.git streamverse
cd streamverse

export DB_HOST="<RDS_ENDPOINT>"
export DB_PORT="3306"
export DB_NAME_AUTH="streamverse_auth_db"
export DB_NAME_VIDEO="streamverse_video_db"
export DB_USERNAME="admin"
export DB_PASSWORD="<YOUR_RDS_PASSWORD>"
export UPLOAD_HOST_PATH="/mnt/efs"   # or "streamverse-uploads" for Docker volume
```

---

## Step 4 — Build & Run Containers on EC2

Every Dockerfile is a self-contained **multi-stage build**, so Java, Maven, and Node do not need to be installed on the EC2 host.

Create `/opt/streamverse/.env` once on the server (never commit this file or leave trailing spaces after values):

```bash
sudo mkdir -p /opt/streamverse
cat <<EOF | sudo tee /opt/streamverse/.env > /dev/null
DB_HOST=<RDS_ENDPOINT>
DB_PORT=3306
DB_USERNAME=admin
DB_PASSWORD=<YOUR_RDS_PASSWORD>
TOKEN_SECRET=$(openssl rand -hex 32)
EOF
sudo chmod 600 /opt/streamverse/.env
```

### Option A — Docker Compose (Recommended)

```bash
docker compose up -d --build
```

### Option B — Plain Docker CLI (No Compose Plugin Required)

```bash
docker network create streamverse-net 2>/dev/null || true

docker build -t streamverse-auth ./auth-service
docker build -t streamverse-video ./video-service
docker build -t streamverse-frontend ./frontend

docker run -d --name auth-service --restart unless-stopped \
  --network streamverse-net -p 8081:8081 \
  --env-file /opt/streamverse/.env streamverse-auth

docker run -d --name video-service --restart unless-stopped \
  --network streamverse-net -p 8082:8082 \
  -v streamverse-uploads:/app/uploads \
  --env-file /opt/streamverse/.env streamverse-video

docker run -d --name frontend --restart unless-stopped \
  --network streamverse-net -p 80:80 streamverse-frontend
```

> **Note:** `auth-service` and `video-service` share `TOKEN_SECRET` via `/opt/streamverse/.env` so stateless Bearer tokens issued by `auth-service` are verified cleanly by `video-service`.

---

## Step 5 — Verify Health & Open the App

```bash
docker ps
curl -s http://localhost/api/auth/health
curl -s http://localhost/api/videos/health
curl -s http://localhost/api/payments/config | head -c 200
curl -s http://localhost/api/videos | head -c 250

# Inspect logs if needed
docker logs --tail 50 auth-service
docker logs --tail 50 video-service
docker logs --tail 50 frontend
```

**Live deployment:** [https://main-streambyprem-1.onrender.com](https://main-streambyprem-1.onrender.com) *(or your own `http://<EC2_PUBLIC_IP>`)*

---

## Step 6 — Push Images to Amazon ECR & Deploy to ECS Fargate

```bash
REGION="ap-south-1"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
ECR_URI="${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com"

for repo in streamverse-auth streamverse-video streamverse-frontend; do
  aws ecr create-repository --repository-name "$repo" --region "$REGION" 2>/dev/null || true
done

aws ecr get-login-password --region "$REGION" | \
  docker login --username AWS --password-stdin "$ECR_URI"

docker tag auth-backend:v1         "${ECR_URI}/streamverse-auth:v1"
docker tag video-backend:v1        "${ECR_URI}/streamverse-video:v1"
docker tag streamverse-frontend:v1 "${ECR_URI}/streamverse-frontend:v1"

docker push "${ECR_URI}/streamverse-auth:v1"
docker push "${ECR_URI}/streamverse-video:v1"
docker push "${ECR_URI}/streamverse-frontend:v1"
```

**ECS Fargate setup summary:**
1. Create cluster `streamverse-cluster` (**Fargate**) inside the same VPC as RDS and EFS.
2. Create Task Definitions (`awsvpc`) for `auth-service` (`8081`), `video-service` (`8082`), and `frontend` (`80`).
3. Attach your **`streamverse-media` EFS file system** directly to the `video-service` task volume at `/app/uploads` — zero application changes required.
4. Inject `DB_HOST`, `DB_USERNAME`, and `DB_PASSWORD` via **AWS Secrets Manager / SSM Parameter Store**.
5. Enable **ECS Service Connect** with aliases `auth-service` and `video-service` so `frontend/nginx.conf` routes unchanged.
6. Front the service with an **Application Load Balancer (ALB)** and **AWS Certificate Manager (ACM)** TLS certificate on port `443`.

---

## Kubernetes / EKS Deployment

Update the `image:` fields in `k8s/01-auth-service.yaml`, `k8s/02-video-service.yaml`, and `k8s/03-frontend.yaml` with your ECR or Docker Hub image URIs, add a Kubernetes `Secret` for database credentials (and an EFS CSI `PersistentVolumeClaim` for `/app/uploads`), then apply:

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
| `DB_PASSWORD` | `auth`, `video` | *(empty)* | Database password (inject via `/opt/streamverse/.env` or Secrets Manager; no trailing spaces) |
| `TOKEN_SECRET` | `auth`, `video` | *(generated per-process)* | Shared HMAC-SHA256 secret (`openssl rand -hex 32`) required across both services |
| `UPLOAD_DIR` | `video-service` | `/app/uploads` | Container path backed by **Amazon EFS** or **EBS / Docker volume** |
| `RAZORPAY_KEY_ID` | `auth-service` | *(optional)* | Razorpay Key ID (omit for built-in test checkout mode) |
| `RAZORPAY_KEY_SECRET` | `auth-service` | *(optional)* | Razorpay Key Secret (server-side only) |

---

## Jenkins CI/CD Pipeline Hints

Because all three Dockerfiles are self-contained multi-stage builds, a Jenkins pipeline needs only four clean stages:
1. **Checkout** source code from GitHub.
2. **Build** images tagged with `$BUILD_NUMBER` (`docker build` for `auth-service`, `video-service`, and `frontend`).
3. **Push** images to Amazon ECR or Docker Hub.
4. **Deploy** via SSH to EC2 (re-run container with `-v /mnt/efs:/app/uploads` and credentials from Jenkins Credentials Binding) or trigger an ECS rolling update (`aws ecs update-service --force-new-deployment`).

---

## Troubleshooting

| Issue | Likely Cause & Fix |
| :--- | :--- |
| `301 Moved Permanently → 404` on `/api/videos` | Trailing slash in `frontend/nginx.conf` (`location /api/videos/`). Use `location /api/videos` and `proxy_pass http://video-service:8082;` so Spring Boot 3.2.5 receives exact URIs. |
| `Access denied for user` on RDS | Extra space at the end of `DB_PASSWORD` in `.env` or wrong password. Recreate `/opt/streamverse/.env` with no trailing spaces and restart containers. |
| `unknown shorthand flag: 'd' in -d` on `docker compose` | Compose plugin is not installed on Ubuntu EC2. Use Option B (plain `docker build` + `docker run --env-file`) or install `docker-compose-v2`. |
| `host not found in upstream "auth-service"` | Frontend started outside `streamverse-net` or backend lacks container name/alias `auth-service`. Recreate containers on the same network. |
| `Communications link failure` to RDS | `streamverse-rds-sg` missing inbound `TCP 3306` (common when RDS used *"Connect to an EC2"* pointing to an older instance). Allow `TCP 3306` from your current SG / VPC CIDR `172.31.0.0/16`. |
| `mount.nfs4: Connection timed out` on EFS | `streamverse-efs-sg` missing inbound `TCP 2049` (NFS) from `streamverse-ec2-sg`, or EFS mount target not created in your EC2 subnet's AZ. |
| `413 Request Entity Too Large` on upload | Check `client_max_body_size 2048M;` in `frontend/nginx.conf` and `spring.servlet.multipart.max-file-size=2048MB` in `video-service/src/main/resources/application.properties`. |
| `db.t3.micro` storage error in RDS | Switch storage type from `gp2` to `gp3` in the chosen Availability Zone. |

---

## Production Hardening Checklist

- Terminate **HTTPS** using **AWS Certificate Manager (ACM)** on an ALB (or Certbot/Let's Encrypt on EC2).
- Store `DB_PASSWORD` and `TOKEN_SECRET` in **AWS Secrets Manager** instead of plain shell exports, and rotate credentials if ever exposed.
- Enable **EFS Lifecycle Management** (move older inactive files to *EFS Infrequent Access* automatically) and automated RDS snapshots.
- Upgrade salted SHA-256 password hashing in `AuthController` to **BCrypt / Argon2** (`spring-security-crypto`) for stronger key stretching.
- Enable **CloudWatch Logs**, least-privilege IAM roles, and immutable Docker image tags (`$BUILD_NUMBER` / Git SHA).
