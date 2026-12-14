# Shipyard — Self-Hosted Frontend Deployment Platform

**Shipyard** is a **100% self-hosted, cloud-agnostic frontend deployment engine** inspired by Vercel and Netlify. Paste any GitHub repository URL to build static web apps inside isolated **Docker containers**, stream real-time build logs over **Redis Pub/Sub + Socket.IO**, store build artifacts in self-hosted **S3-compatible object storage (MinIO)**, and serve live deployments instantly via **dynamic subdomain routing**.

> **Zero Cloud Lock-In:** Originally designed for AWS ECS + S3, this platform has been re-architected to run completely on self-hosted infrastructure using local Docker workers and MinIO—requiring zero AWS/cloud accounts while remaining 100% compatible with AWS S3, Backblaze B2, Cloudflare R2, or DigitalOcean Spaces.

---

## Architecture & How It Works

```mermaid
flowchart LR
    UI["Shipyard Dashboard\n(Next.js :3000)"] -- "POST /project\n{ gitURL, slug }" --> API["API Server\n(:9000)"]
    UI <== "Live Build Logs\n(Socket.IO :9002)" ==> API
    API -- "docker run --rm" --> Builder["Isolated Builder Container\n(Ubuntu + Node 20 + Git)"]
    Builder -- "git clone" --> GH[("GitHub Repo")]
    Builder -- "PUBLISH logs:<slug>" --> Redis[("Redis Pub/Sub\n(:6379)")]
    Redis -- "PSUBSCRIBE logs:*" --> API
    Builder -- "PutObject (__outputs/<slug>/*)" --> MinIO[("MinIO Private S3\n(:9005 API / :9001 UI)")]
    Browser["User Browser\n<slug>.localhost:8000"] --> Proxy["S3 Reverse Proxy\n(:8000)"]
    Proxy -- "Authenticated GetObject" --> MinIO
```

### Deployment Lifecycle
1. **Queue Deployment:** The user submits a GitHub repository URL (and optional custom slug) from the Next.js dashboard to `POST /project` on `api-server`.
2. **Ephemeral Build Container:** `api-server` validates the request and spawns an isolated, single-use Docker container (`builder-image`) with `GIT_REPOSITORY__URL` and `PROJECT_ID`.
3. **Clone & Build:** Inside the container, `main.sh` clones the repository and runs `script.js`, executing `npm install && npm run build`.
4. **Real-Time Log Streaming:** Every `stdout`/`stderr` line from the build and upload pipeline is published to a Redis channel (`logs:<slug>`). `api-server` subscribes to `logs:*` and broadcasts events over Socket.IO directly to the user's browser terminal.
5. **Private S3 Artifact Upload:** Once compiled, `script.js` ensures the target bucket exists and uploads all build artifacts (`dist/*`) with proper MIME types to private MinIO object storage under `__outputs/<slug>/`, then cleanly terminates and removes the container (`--rm`).
6. **Wildcard Subdomain Routing:** When a visitor opens `http://<slug>.localhost:8000`, `s3-reverse-proxy` extracts `<slug>` from the `Host` header, resolves `/` to `/index.html`, performs an authenticated `GetObject` stream from the private MinIO bucket, and forwards HTTP caching headers (`ETag`, `If-None-Match` / `304 Not Modified`, `Content-Type`).

---

## Key Features

- **Isolated Ephemeral Builds:** Every deployment runs inside a fresh Docker container that automatically destroys itself upon completion (`docker run --rm`).
- **Self-Hosted Private S3 Storage:** Uses **MinIO** via `@aws-sdk/client-s3` with `forcePathStyle: true`—keeping raw bucket contents private while serving sites exclusively through the reverse proxy.
- **S3-Compatible Anywhere:** Switch between MinIO, AWS S3, Backblaze B2, or Cloudflare R2 purely via `.env` variables—no code changes required.
- **Real-Time Build Terminal:** Live log streaming powered by **Redis Pub/Sub** and **Socket.IO**.
- **Dynamic Subdomain Reverse Proxy:** Serves unlimited projects concurrently on `<project-slug>.localhost:8000` with path-traversal protection and HTTP `ETag` caching.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend Dashboard** | Next.js 14 (App Router), TypeScript, Tailwind CSS, Radix UI / shadcn, Socket.IO Client |
| **API & Log Server** | Node.js, Express, Socket.IO, `ioredis`, Docker CLI orchestration |
| **Build Worker** | Docker (`ubuntu:focal`, Node.js 20, Git), `@aws-sdk/client-s3`, `mime-types` |
| **Subdomain Reverse Proxy** | Node.js, Express, `@aws-sdk/client-s3` (streaming `GetObject`) |
| **Infrastructure** | Docker Compose, MinIO (`cgr.dev/chainguard/minio`), Redis 7 (`redis:7-alpine`) |

---

## Project Structure

```text
.
├── docker-compose.yml        # Self-hosted MinIO (S3) + Redis infrastructure
├── api-server/               # REST API (:9000) + Socket.IO log server (:9002)
│   ├── index.js              # Spawns build containers & bridges Redis -> Socket.IO
│   └── .env.example
├── build-server/             # Ephemeral Docker build worker image
│   ├── Dockerfile            # Ubuntu + Node 20 + Git builder environment
│   ├── main.sh               # Entrypoint: clones target GitHub repo
│   ├── script.js             # Runs build, streams logs to Redis, uploads dist/ to S3
│   └── .env.example
├── s3-reverse-proxy/         # Subdomain router (:8000) -> private S3 bucket
│   ├── index.js              # Streams <slug>.localhost:8000 from MinIO
│   └── .env.example
└── frontend-nextjs/          # Shipyard Next.js 14 web dashboard (:3000)
```

---

## Quick Start (Local Self-Hosted Setup)

### Prerequisites
- **Node.js** `v20+` (uses native `process.loadEnvFile`)
- **Docker Desktop** (or Docker Engine + Docker Compose) running

### 1. Start Infrastructure (MinIO + Redis)
```bash
docker compose up -d
```
- **MinIO S3 API:** `http://localhost:9005`
- **MinIO Web Console:** `http://localhost:9001` (Default login: `minioadmin` / `minioadmin123`)
- **Redis:** `localhost:6379`

### 2. Build the Ephemeral Builder Docker Image
```bash
docker build -t builder-image ./build-server
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` in the backend services (the defaults already match `docker-compose.yml`):

```bash
cp build-server/.env.example build-server/.env
cp s3-reverse-proxy/.env.example s3-reverse-proxy/.env
# Optional (defaults work out of the box):
cp api-server/.env.example api-server/.env
```

> **Note on Docker Networking:** `build-server/.env` uses `http://host.docker.internal:9005` and `redis://host.docker.internal:6379` because `script.js` runs *inside* a Docker container and connects back to MinIO and Redis exposed on the host machine.

### 4. Install Dependencies & Start Services

**Terminal 1 — API & Socket.IO Server:**
```bash
cd api-server
npm install
node index.js
```

**Terminal 2 — Subdomain Reverse Proxy:**
```bash
cd s3-reverse-proxy
npm install
node index.js
```

**Terminal 3 — Next.js Dashboard:**
```bash
cd frontend-nextjs
npm install
npm run dev
```

*(Also run `cd build-server && npm install` if you ever want to test `build-server/script.js` directly outside Docker.)*

---

## Service Ports Overview

| Service | Port / URL | Description |
| :--- | :--- | :--- |
| **Shipyard UI** | `http://localhost:3000` | Web dashboard to trigger deployments, pick custom subdomains & view live logs |
| **Reverse Proxy** | `http://<slug>.localhost:8000` | Serves deployed static applications by subdomain |
| **API Server** | `http://localhost:9000` | `POST /project` endpoint to trigger Docker builds |
| **Socket.IO Server** | `http://localhost:9002` | Real-time WebSocket build log stream |
| **MinIO Console** | `http://localhost:9001` | Self-hosted S3 web dashboard (`minioadmin` / `minioadmin123`) |
| **MinIO S3 API** | `http://localhost:9005` | S3-compatible object storage endpoint |
| **Redis** | `localhost:6379` | Pub/Sub message broker for build logs |

---

## Deploying Your First App

1. Open **http://localhost:3000**.
2. Paste the URL of any public **Vite / React / static** GitHub repository (that outputs to a `dist/` folder on `npm run build`).
3. Click **Deploy** and watch the container build & upload logs stream in real time.
4. Once `Done` appears, open the generated **`http://<slug>.localhost:8000`** link in your browser!

### API Usage (Without Frontend)
You can also trigger deployments directly via `curl`:
```bash
curl -X POST http://localhost:9000/project \
  -H "Content-Type: application/json" \
  -d '{"gitURL": "https://github.com/your-username/your-vite-app", "slug": "my-app"}'
```
Your app will be live at `http://my-app.localhost:8000` once the build container exits.

---

## Switching to Cloud S3 (AWS S3 / Backblaze B2 / Cloudflare R2)

Because storage uses `@aws-sdk/client-s3`, you can point `build-server/.env` and `s3-reverse-proxy/.env` to any external S3 provider at any time:

```env
S3_ENDPOINT=https://s3.us-east-005.backblazeb2.com
S3_REGION=us-east-005
S3_ACCESS_KEY=<your-access-key>
S3_SECRET_KEY=<your-secret-key>
S3_BUCKET=<your-private-bucket-name>
S3_FORCE_PATH_STYLE=false
```

---

## Stopping & Cleaning Up

```bash
# Stop MinIO and Redis containers (keeps uploaded deployments)
docker compose down

# Stop containers AND wipe all stored deployments / volumes
docker compose down -v
```
