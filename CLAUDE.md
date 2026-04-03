# Antigravity — GSD-Powered Project

This project follows the **GSD (Get Shit Done)** methodology.

> See [PROJECT_RULES.md](PROJECT_RULES.md) for canonical rules.
> See [GSD-STYLE.md](GSD-STYLE.md) for coding conventions.

---

## Quick Start

1. `/plan 1` — Create execution plans for Phase 1
2. `/execute 1` — Run the plans (wave-based, atomic commits)
3. `/verify 1` — Confirm it works with empirical proof
4. Repeat for next phase

---

## Project Structure

| File/Dir | Purpose |
|----------|---------|
| `PROJECT_RULES.md` | GSD canonical rules — single source of truth |
| `GSD-STYLE.md` | Coding style and conventions |
| `.gsd/SPEC.md` | Project requirements (must be FINALIZED before coding) |
| `.gsd/ROADMAP.md` | Phases and milestones |
| `.gsd/STATE.md` | Session memory and current position |
| `.gsd/phases/` | Phase-specific plans and research |
| `.agent/workflows/` | Workflow definitions for GSD commands |
| `.claude/CLAUDE.md` | Claude-specific enhancements |

---

## Core Protocol

```
SPEC → PLAN → EXECUTE → VERIFY → COMMIT
```

- **SPEC.md FINALIZED** before any code is written
- **STATE.md updated** after every session
- **Proof required** for every verification — no "it should work"
- **Atomic commits** — one task, one commit

---

## Key GSD Commands

| Command | Description |
|---------|-------------|
| `/plan [N]` | Create execution plans for phase N |
| `/execute [N]` | Run plans with wave-based execution |
| `/verify [N]` | Validate phase with empirical evidence |
| `/discuss-phase N` | Clarify scope before planning |
| `/help` | Show all available commands |

---

## Current Status

See [`.gsd/STATE.md`](.gsd/STATE.md) for current position and blockers.
See [`.gsd/ROADMAP.md`](.gsd/ROADMAP.md) for phase progress.
