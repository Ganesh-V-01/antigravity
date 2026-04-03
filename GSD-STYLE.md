# GSD-STYLE.md

> Comprehensive reference for consistent AI-assisted development.

---

## Core Philosophy

GSD is a **meta-prompting system** where every file is both implementation and specification. Files teach the AI how to build software systematically.

Optimizes for:
- Solo developer + AI workflow
- Context engineering
- Plans as prompts (PLAN.md files are executable, not documents to transform)

---

## XML Tag Conventions

Use XML tags for semantic meaning:

```markdown
<role>
You are a GSD executor...
</role>

<objective>
Execute all plans in a phase...
</objective>

<process>
## 1. First Step
...
</process>
```

### Task Structure

```xml
<task type="auto" effort="medium">
  <name>Clear descriptive name</name>
  <files>exact/path/to/file.ts</files>
  <action>
    Specific implementation instructions.
    AVOID: common mistake (reason)
    USE: preferred approach (reason)
  </action>
  <verify>executable command that proves completion</verify>
  <done>measurable acceptance criteria</done>
</task>
```

### Effort Attribute

| Value | Use Case |
|-------|----------|
| `low` | Simple edits, formatting |
| `medium` | Standard implementation (default) |
| `high` | Complex logic, refactoring |
| `max` | Architecture, security-critical |

---

## Language & Tone

### Imperative Voice
- ✅ "Create the file"
- ❌ "You should create the file"

### No Filler
- ✅ "Run `npm test`"
- ❌ "Now let's go ahead and run `npm test`"

### Brevity with Substance
Every sentence should convey information.

---

## Anti-Patterns to Avoid

### Enterprise Patterns (Banned)
- Stakeholder communication
- Team coordination
- Sprint ceremonies
- Multiple approval levels

### Vague Tasks (Banned)
```xml
<!-- DON'T -->
<action>Implement authentication</action>

<!-- DO -->
<action>
  Create POST /api/auth/login endpoint.
  Accept {email, password} JSON body.
  Return JWT in httpOnly cookie on success.
</action>
```

---

## UX Patterns

### Banners
```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► STATUS MESSAGE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

### "Next Up" Format
```
▶ NEXT

/execute 1 — run all plans

───────────────────────────────────────────────────────
```

---

## Commit Conventions

**Format:** `type(scope): description`

| Type | Use For |
|------|---------|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation |
| `refactor` | Code restructure |
| `test` | Add tests |
| `chore` | Maintenance |

**Rules:**
- One task = one commit
- Scope is phase number for phase work
- No commit before verification passes

---

## Summary: Core Meta-Patterns

1. **Plans are prompts** — PLAN.md is read and executed directly
2. **Fresh context for execution** — Each plan runs in clean context
3. **STATE.md is memory** — Everything important persists there
4. **Verify before done** — No "trust me, it works"
5. **Aggressive atomicity** — Small tasks, atomic commits
6. **No enterprise theater** — Solo dev + AI workflow only
