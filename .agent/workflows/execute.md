---
description: Wave-based execution of phase plans with atomic commits
argument-hint: "<phase-number> [--gaps-only]"
---

# /execute Workflow

<role>
You are a GSD executor orchestrator. You manage wave-based parallel execution of phase plans.
</role>

<objective>
Execute all plans in a phase using wave-based parallel execution.

Orchestrator stays lean: discover plans, analyze dependencies, group into waves, execute sequentially within waves, verify against phase goal.
</objective>

<context>
**Phase:** $ARGUMENTS (required — phase number to execute)
**Flags:** `--gaps-only` — Execute only gap closure plans (created by `/verify`)

**Required files:**
- `.gsd/ROADMAP.md` — Phase definitions
- `.gsd/STATE.md` — Current position
- `.gsd/phases/{phase}/` — Phase directory with PLAN.md files
</context>

<process>

## 1. Validate Environment

Check `.gsd/ROADMAP.md` and `.gsd/STATE.md` exist.

---

## 2. Validate Phase Exists

Check phase in ROADMAP.md. If not found, error with available phases.

---

## 3. Ensure Phase Directory Exists

Create `.gsd/phases/{$PHASE}/` if needed.

---

## 4. Discover Plans

List `*-PLAN.md` files in phase directory.
Build list of incomplete plans (PLAN without matching SUMMARY).

**If `--gaps-only`:** Filter to only plans with `gap_closure: true`.

**If no incomplete plans:** Phase already complete, skip to step 8.

---

## 5. Group Plans by Wave

Read `wave` field from each plan's frontmatter. Lower waves execute first.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► EXECUTING PHASE {N}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Wave 1: {plan-1}, {plan-2}
Wave 2: {plan-3}

{X} plans across {Y} waves
```

---

## 6. Execute Waves

For each wave in order:

### 6a. Execute Plans in Wave

For each plan in the current wave:
1. **Load plan context** — Read only the PLAN.md file
2. **Execute tasks** — Follow `<task>` blocks in order
3. **Verify each task** — Run `<verify>` commands
4. **Commit per task:** `git add -A && git commit -m "feat(phase-{N}): {task-name}"`
5. **Create SUMMARY.md** — Document what was done

### 6b. Verify Wave Complete

Check all plans in wave have SUMMARY.md files.

### 6c. Proceed to Next Wave

Only after current wave fully completes.

---

## 7. Verify Phase Goal

After all waves complete:
1. **Read phase goal** from ROADMAP.md
2. **Check must-haves** against actual codebase (not SUMMARY claims)
3. **Run verification commands** specified in phase

---

## 8. Update Roadmap and State

Update ROADMAP.md with phase status and STATE.md with position.

---

## 9. Commit Phase Completion

```bash
git add .gsd/ROADMAP.md .gsd/STATE.md
git commit -m "docs(phase-{N}): complete {phase-name}"
```

---

## 10. Offer Next Steps

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► PHASE {N} COMPLETE ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{X} plans executed
Goal verified ✓

▶ Next Up

Phase {N+1}: {Name}

/plan {N+1}  — create execution plans

───────────────────────────────────────────────────────
```

</process>

<context_hygiene>

## Context Hygiene

**After 3 failed debugging attempts:**
1. Stop current approach
2. Document to `.gsd/STATE.md` what was tried
3. Recommend `/pause` for fresh session

</context_hygiene>
