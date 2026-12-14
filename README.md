# Vercel Clone

YouTube Video Link: https://youtu.be/0A_JpLYG7hM

Whiteboard Diagram: https://app.eraser.io/workspace/0f8XnDF61iGcatypPqIR?origin=share

### Prerequisite

- Node.JS: [Master NodeJS Playlist](https://youtube.com/playlist?list=PLinedj3B30sDby4Al-i13hQJGQoRQDfPo&si=5gaDmQ_mzuBHvAsg)
- Redis: [Redis Crash Course](https://youtu.be/Vx2zPMPvmug?si=Z_XT6BMNgkgwnX49)
- Learn Docker:
  - Part 1: [Docker in One Shot - Part 1](https://youtu.be/31k6AtW-b3Y?si=FIPffAKieiBGgo5c)
  - Part 2: [Docker in One Shot - Part 2](https://youtu.be/xPT8mXa-sJg?si=-6z_HkJZXsvrvSpO)
- Docker with AWS ECS and ECR: [Real World Docker Deployments with AWS](https://youtu.be/AiiFbsAlLaI?si=dKrFZFr7fLBXKSab)

### Setup Guide

This Project contains following services and folders:

- `docker-compose.yml`: Spins up self-hosted **MinIO** (S3-compatible object storage) + **Redis** and auto-creates the `vercel-clone-outputs` bucket
- `api-server`: HTTP API Server for REST API's. Starts a builder container on the **local Docker engine** per deployment
- `build-server`: Docker Image code which clones, builds and uploads the static build to **MinIO**
- `s3-reverse-proxy`: Maps `<slug>.localhost:8000` to files inside the private MinIO bucket (authenticated S3 reads)

### Prerequisites (100% Self-Hosted, Zero Cloud Accounts)

- Node.js 20+
- Docker Desktop running

### Local Setup

1. Start **MinIO + Redis** (and auto-create the bucket):
   ```bash
   docker compose up -d
   ```
   - MinIO Web Console: `http://localhost:9001` (`minioadmin` / `minioadmin123`)
   - MinIO S3 API: `http://localhost:9005`
2. Build the builder Docker image:
   ```bash
   docker build -t builder-image ./build-server
   ```
3. Run `npm install` in `api-server`, `build-server`, and `s3-reverse-proxy` (`.env` files are pre-configured for local MinIO)
4. Run `node index.js` in `api-server` and `s3-reverse-proxy`
5. Run the frontend: `cd frontend-nextjs && npm install && npm run dev`, open `http://localhost:3000`

Each deployment is served at `http://<slug>.localhost:8000`.

At this point following services would be up and running:

| S.No | Service            | PORT    |
| ---- | ------------------ | ------- |
| 1    | `api-server`       | `:9000` |
| 2    | `socket.io-server` | `:9002` |
| 3    | `s3-reverse-proxy` | `:8000` |
| 4    | `MinIO S3 API`     | `:9005` |
| 5    | `MinIO Console UI` | `:9001` |
| 6    | `Redis`            | `:6379` |

### Demo

[Watch The Demo Video](https://imgur.com/I6KgmNR)

### Architecture

![Vercel Clone Architecture](https://i.imgur.com/r7QUXqZ.png)
