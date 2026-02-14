# RepoViz Deployment Guide

## Prerequisites
1. Cloudflare account with Workers, D1, R2, and KV enabled
2. `wrangler` CLI authenticated (`npx wrangler login`)

## 1. Create Cloudflare Resources

### D1 Database
```bash
npx wrangler d1 create repo-viz-db
# Copy the database_id into apps/api/wrangler.toml
```

### R2 Bucket
```bash
npx wrangler r2 bucket create repo-viz-data
```

### KV Namespace
```bash
npx wrangler kv:namespace create CACHE
# Copy the id into apps/api/wrangler.toml
```

## 2. Deploy API Worker
```bash
cd apps/api
npx wrangler d1 migrations apply repo-viz-db
npx wrangler deploy
```

## 3. Deploy Frontend (Cloudflare Pages)
```bash
cd apps/web
pnpm pages:build
pnpm pages:deploy
```

Set the `API_URL` environment variable in Cloudflare Pages dashboard to your worker URL (e.g., `https://repo-viz-api.your-subdomain.workers.dev`).

## Environment Variables

### API Worker (`apps/api/wrangler.toml`)
| Variable | Description | Required |
|----------|-------------|----------|
| `ENVIRONMENT` | `production` or `development` | Yes |
| `FRONTEND_URL` | Your Pages URL for CORS | Yes |
| `GITHUB_TOKEN` | GitHub PAT for higher rate limits | No |

### Frontend (`apps/web`)
| Variable | Description |
|----------|-------------|
| `API_URL` | Worker API base URL |

## Local Development
```bash
# Terminal 1 — API
cd apps/api && npx wrangler dev --local

# Terminal 2 — Frontend
cd apps/web && pnpm dev
```
