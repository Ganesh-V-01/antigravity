# ROADMAP.md — Antigravity Project Roadmap

## Phases

### Phase 1: Infrastructure & Core Auth
- [x] Cloudflare Pages + Workers project scaffold
- [x] Cloudflare R2 bucket setup
- [x] Cloudflare KV for auth + data storage
- [x] Basic login/logout for admin + users
- [x] Minimal frontend shell (HTML/CSS/JS)

### Phase 2: Admin Core
- [x] Admin: prompt file upload (.json, .txt with {})
- [x] Admin: reference image upload per prompt
- [x] Admin: audio file upload per batch
- [x] Admin: set clip count per batch
- [x] Admin: user management (invite/revoke)

### Phase 3: User Dashboard
- [x] User sees their assigned prompts (one-click copy)
- [x] Reference image display
- [x] Clip upload interface (per prompt)
- [x] Progress tracker (clips uploaded / required)
- [x] Release date enforcement (locked prompts hidden)

### Phase 4: Video Assembly
- [x] FFmpeg integration for clip concatenation
- [x] Audio overlay on combined video
- [x] Auto-trigger when final clip uploaded
- [x] Final video storage in R2
- [x] Download link generation

### Phase 5: Polish & Admin Dashboard
- [x] Admin overview: all users, status, downloads
- [x] Batch scheduling (advance date setting)
- [x] Error handling and user feedback
- [x] Mobile responsiveness pass
- [x] Security hardening

---

## Progress

| Phase | Status | Notes |
|-------|--------|-------|
| Phase 1 | DONE ✓ | Infrastructure + auth |
| Phase 2 | DONE ✓ | Admin upload features |
| Phase 3 | DONE ✓ | User dashboard |
| Phase 4 | DONE ✓ | Video processing |
| Phase 5 | DONE ✓ | Polish + admin dashboard |

---

## Key Milestones

- [x] MVP: Admin uploads prompt, user sees + copies it → Phase 3 ✓
- [x] Beta: Full loop admin → user upload → download → Phase 4 ✓
- [x] Launch: All phases complete + mobile tested → Phase 5 ✓
