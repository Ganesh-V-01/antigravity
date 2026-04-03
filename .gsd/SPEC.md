# SPEC.md — Antigravity: Prompt + Video Assembly Platform

> **Status:** FINALIZED

## Project Overview

| Field | Value |
|-------|-------|
| **Name** | Antigravity |
| **Type** | Web platform (admin + user dashboard) |
| **Core Functionality** | Admin distributes AI prompts + reference images → users create videos → system auto-combines clips + audio → download ready |
| **Primary Stack** | Cloudflare Pages + Workers, TypeScript, R2 Storage, FFmpeg |

## Vision

A minimal, fast, mobile-friendly platform where an admin orchestrates AI video creation for a small group (10 users). Admin uploads prompts and media, users execute on SORA (or any AI video tool), upload clips, and receive auto-assembled final videos with music — all with zero friction, zero cost except API keys.

---

## User Roles

### Admin (You)
- Upload prompt files (`.txt`, `.md`, or `.json`) with `{}` block format
- Attach optional reference image per prompt
- Attach one audio file per batch (e.g., viral song)
- Set how many clips each user must upload (e.g., 2)
- Batch-schedule prompts 10-20 days ahead — locked until release
- View all user uploads and final videos
- **No manual approval** — auto-process on upload

### Users (10 invited members)
- Login with invite-only credentials
- See only their day's prompts (others invisible)
- One-click copy prompt text
- View optional reference image
- Upload required number of clips (exact count set by admin)
- Download final assembled video immediately after processing

---

## Core Features

### F1: Authentication
- Invite-only login (email + password, or simple credential set)
- Two roles: `admin` and `user`
- Session management via Cloudflare Workers KV
- Users see only their own content
- No payments, no subscriptions

### F2: Prompt File Upload (Admin)
- Upload `.txt` / `.md` / `.json` files
- `{}` block parsing: each `{}` = one prompt
- JSON format (preferred): `[{ "prompt": "...", "image_url": "...", "day": 1 }]`
- Text format: `{prompt text}{another prompt}` parsed automatically
- Assign prompts to specific users or all users
- Set release date (lock prompts until that day)
- One audio file per batch (stored in R2)

### F3: User Dashboard
- Per-user dashboard showing today's active prompt(s)
- One-click copy button (mobile-friendly, no friction)
- Optional reference image displayed inline
- Upload interface for clips (drag-and-drop or tap)
- Progress tracker: "0/2 clips uploaded"
- Download button appears after auto-processing completes

### F4: Video Assembly (Auto-Process)
- Triggered automatically when user uploads final required clip
- FFmpeg concatenates clips in sequential order
- Overlays admin's audio track (mixed to clip length or audio trimmed)
- No transitions, no effects — sequential cut only
- Output: single MP4 file
- Captions: **NOT included** (out of scope)

### F5: Admin Dashboard
- Overview: all users, upload status, download status
- Upload new prompt batch
- View all final assembled videos
- Manage users (invite, revoke access)

### F6: Batch Scheduling
- Admin sets `release_date` per batch
- Users cannot see prompts before release date
- Admin can prep 20+ days in advance
- Locked prompts invisible to users until unlock

---

## Data Model

### Prompt Batch
```
{
  id: string,
  name: string,
  audio_url: string | null,
  clip_count: number,
  release_date: ISO date string,
  prompts: Prompt[]
}
```

### Prompt
```
{
  id: string,
  batch_id: string,
  user_id: string,
  text: string,
  image_url: string | null,
  order: number
}
```

### User
```
{
  id: string,
  email: string,
  role: "admin" | "user",
  created_at: ISO date string
}
```

### Upload
```
{
  id: string,
  prompt_id: string,
  user_id: string,
  clips: string[],  // R2 file paths
  final_video_url: string | null,
  status: "pending" | "processing" | "done"
}
```

---

## Tech Stack

| Layer | Technology | Cost |
|-------|-----------|------|
| Frontend | Vanilla HTML/CSS/JS (ultra-minimal) | Free |
| Hosting | Cloudflare Pages | Free |
| Backend | Cloudflare Workers (TypeScript) | Free tier |
| Storage | Cloudflare R2 | Free (10GB) |
| Auth | Cloudflare Workers KV | Free |
| AI (prompt gen) | Grok API + Claude Opus | User's keys |
| Video Processing | FFmpeg (via Workers or separate service) | TBD |
| Domain | Cloudflare (or `.pages.dev` subdomain) | Free |

---

## Architecture Decisions

| Decision | Choice | Reason |
|----------|--------|--------|
| Primary file format | `.json` | Structured, easy to parse, extensible |
| Fallback file format | `.txt` / `.md` with `{}` blocks | User preference |
| Video storage | R2 | Free tier, S3-compatible, no egress fees within Cloudflare |
| Video processing | FFmpeg WASM in Workers (Phase 2) | Keep Phase 1 simple, VPS decision deferred |
| Auth storage | KV store | Native to Cloudflare, free |
| Deployment | GitHub-connected Cloudflare Pages | Fits GitHub Student Plan |

---

## Out of Scope

- Payment processing
- Admin approval workflows (auto-process only)
- Caption/subtitle generation
- Multiple audio tracks
- Transitions, effects, or video editing beyond concatenation
- Public registration (invite-only only)
- SORA API integration (manual copy-paste workflow)
- Mobile native app (web only)

---

## Non-Functional Requirements

- **Performance**: Page load < 2s on 3G (ultra-minimal frontend)
- **Mobile**: Must work on low-end Android devices
- **Security**: No XSS, SQL injection, or auth bypass vulnerabilities
- **Cost**: Zero infrastructure cost except API key usage
- **Reliability**: Graceful degradation if FFmpeg processing fails

---

*Status: FINALIZED — 2026-04-02*
