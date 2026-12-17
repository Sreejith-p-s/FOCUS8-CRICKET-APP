# Deployment Infrastructure

## MVP Deployment
| Component | Recommended |
|---|---|
| Frontend | Vercel or Docker-hosted Next.js |
| API | Docker container on cloud VM/App Platform |
| DB | Managed PostgreSQL |
| Redis | Managed Redis |
| Reverse Proxy | Nginx |
| Storage | S3-compatible storage later |

## Docker Files
```txt
infra/docker/api.Dockerfile
infra/docker/web.Dockerfile
docker-compose.yml
```

## Nginx
Use Nginx for:
- HTTPS termination if self-hosting.
- Reverse proxy to API and web.
- WebSocket upgrade headers.

## Environment Variables
Create `.env.example` with placeholders only:
```txt
DATABASE_URL=
REDIS_URL=
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
WEB_ORIGIN=
API_BASE_URL=
NODE_ENV=
```

## Health Checks
```http
GET /health
GET /health/db
GET /health/redis
```

## Backup
- Daily DB backup.
- Retain 7 daily backups initially.
- Manual restore script.
