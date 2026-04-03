# ARCHITECTURE.md — Technical Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────┐
│  Cloudflare Edge (Workers + Pages)                          │
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │  Admin       │  │  User        │  │  Static Assets   │  │
│  │  Dashboard   │  │  Dashboard   │  │  (HTML/CSS/JS)   │  │
│  └──────┬───────┘  └──────┬───────┘  └────────┬─────────┘  │
│         │                 │                    │            │
│  ┌──────▼─────────────────▼────────────────────▼─────────┐ │
│  │           Cloudflare Workers API (TypeScript)          │ │
│  │                                                        │ │
│  │  /api/auth/*    — Login, logout, session              │ │
│  │  /api/batch/*   — CRUD prompt batches (admin)         │ │
│  │  /api/prompts/* — User prompt views                   │ │
│  │  /api/upload/*  — Clip + image + audio upload         │ │
│  │  /api/download/*— Serve final video                   │ │
│  └──────┬─────────────────┬──────────────────┬────────────┘ │
│         │                 │                  │              │
│  ┌──────▼───────┐  ┌──────▼──────┐  ┌──────▼──────────┐  │
│  │   KV Store    │  │  R2 Storage │  │  FFmpeg Worker   │  │
│  │  (Auth/Sess)  │  │ (Media)     │  │  (Video Process) │  │
│  └──────────────┘  └─────────────┘  └──────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## Directory Structure

```
antigravity/app/                          # Cloudflare Workers source
│   ├── index.ts                  # Worker entry point
│   ├── auth.ts                   # Auth utilities
│   ├── routes/                   # API route handlers
│   │   ├── auth.ts
│   │   ├── batch.ts
│   │   ├── prompts.ts
│   │   └── upload.ts
│   ├── lib/
│   │   ├── kv.ts                # KV helpers
│   │   ├── r2.ts                # R2 helpers
│   │   └── parser.ts            # {} block parser
│   └── types.ts                 # TypeScript types
│
├── public/                       # Cloudflare Pages static files
│   ├── index.html                # Login page
│   ├── admin.html                # Admin dashboard
│   ├── user.html                 # User dashboard
│   ├── css/
│   │   └── style.css
│   └── js/
│       ├── admin.js
│       ├── user.js
│       └── api.js               # Shared API client
│
├── .gsd/                         # GSD methodology files
├── wrangler.toml                 # Cloudflare Workers config
└── package.json
```

## API Design

### Auth
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/login` | Login with email + password |
| POST | `/api/auth/logout` | Clear session |
| GET | `/api/auth/me` | Get current user + role |

### Batch (Admin)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/batch` | List all batches |
| POST | `/api/batch` | Create new batch |
| GET | `/api/batch/:id` | Get batch detail |
| DELETE | `/api/batch/:id` | Delete batch |

### Prompts (User)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/prompts` | Get user's active prompts (after release_date) |
| GET | `/api/prompts/:id` | Get single prompt detail |

### Upload
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/upload/clip` | Upload a video clip (multipart) |
| POST | `/api/upload/image` | Upload reference image |
| POST | `/api/upload/audio` | Upload batch audio |
| GET | `/api/download/:uploadId` | Get download URL for final video |

## Data Storage

### Cloudflare KV Namespaces
- **AUTH_KV** (`antigravity-auth`): Sessions, users, roles
- **DATA_KV** (`antigravity-data`): Batches, prompts, upload records

### Cloudflare R2 Buckets
- **prompts-media** (`antigravity-media`): Reference images, audio files, raw clips, final videos

## Security Model

- All routes require valid session token (stored in httpOnly cookie)
- Admin routes check `role === 'admin'`
- User routes check `role === 'user'` + `userId` ownership
- R2 URLs are signed (presigned URLs for uploads/downloads)
- No direct R2 bucket access from browser
- CORS configured for Pages domain only

## Video Processing (Phase 4)

FFmpeg WASM in a dedicated Cloudflare Worker:

```
User uploads final clip
    → Worker queues job
    → FFmpeg concatenates clips (sequential)
    → FFmpeg mixes audio overlay
    → Output saved to R2
    → Signed download URL generated
    → User notified (polling or WebSocket)
```

Deferred decision: If WASM proves too slow/resource-constrained, migrate to small $5/mo VPS.

## Environment Variables

```
R2_BUCKET_NAME=antigravity-media
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
AUTH_KV_NAMESPACE_ID=...
DATA_KV_NAMESPACE_ID=...
WORKER_SECRET=... (for internal signed requests)
```
