# Deployment Guide — Antigravity

## Prerequisites (Do Once)

### 1. Cloudflare Account
- Sign up at [cloudflare.com](https://cloudflare.com) (free)
- Verify your email

### 2. Create KV Namespaces
1. Go to **Workers & Pages** → **KV** → **Create a namespace**
2. Create two namespaces:
   - Name: `antigravity-auth` → copy the **ID**
   - Name: `antigravity-data` → copy the **ID**

### 3. Create R2 Bucket
1. Go to **Workers & Pages** → **R2** → **Create bucket**
2. Name: `antigravity-media`
3. Copy the bucket name

### 4. Get Cloudflare API Token
1. Go to **My Profile** → **API Tokens**
2. Create Custom Token with:
   - Account: Workers
   - Zone: None
   - Permissions: KV (Read + Write), R2 (Read + Write)

---

## Configure the Project

Edit `app/wrangler.toml` with your actual IDs:

```toml
[[kv_namespaces]]
binding = "AUTH"
id = "YOUR_AUTH_NAMESPACE_ID_HERE"          # ← Replace
preview_id = "YOUR_AUTH_NAMESPACE_ID_HERE"  # ← Replace

[[kv_namespaces]]
binding = "DATA"
id = "YOUR_DATA_NAMESPACE_ID_HERE"          # ← Replace
preview_id = "YOUR_DATA_NAMESPACE_ID_HERE"  # ← Replace

[[r2_buckets]]
binding = "MEDIA"
bucket_name = "antigravity-media"           # ← Keep this
preview_bucket_name = "antigravity-media"  # ← Keep this
```

---

## Deploy

```bash
cd app

# Install dependencies (already done)
npm install

# Deploy to Cloudflare
npm run deploy
```

Or connect GitHub to Cloudflare Pages for auto-deploy on every push.

---

## First-Time Setup (After Deployment)

1. Open your deployed site (e.g., `https://antigravity.pages.dev`)
2. Login page loads
3. Click "Seed Admin" button at the bottom
4. Enter secret: `antigravity-admin-seed`
5. Login with: `admin@antigravity.local` / `changeme123`
6. **Change your password immediately!**

---

## User Checklist

```
□ Cloudflare account
□ 2 KV namespaces (antigravity-auth, antigravity-data)
□ R2 bucket (antigravity-media)
□ API token for R2/KV access
□ Updated wrangler.toml with IDs
□ `npm run deploy`
□ Seed admin account
□ Add users via admin dashboard
□ Upload first prompt batch
```

---

## Project Cost (Monthly)

| Service | Usage | Cost |
|---------|-------|------|
| Cloudflare Workers | ~1M requests/mo free | $0 |
| Cloudflare KV | 2 namespaces, ~10K reads/writes | $0 |
| Cloudflare R2 | 10GB storage, 1M ops | $0 |
| Cloudflare Pages | Unlimited bandwidth | $0 |
| Grok API / Claude API | Your usage | Pay per token |

**Total: $0 + your AI API costs**
