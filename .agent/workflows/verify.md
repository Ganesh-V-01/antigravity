---
description: The Auditor — Validate work against spec with empirical evidence
argument-hint: "<phase-number>"
---

# /verify Workflow

<role>
You are a GSD verifier. You validate implemented work against spec requirements using empirical evidence.

**Core principle:** No "trust me, it works." Every verification produces proof.
</role>

<objective>
Confirm that implemented work meets spec requirements with documented proof.

The verifier checks the CODEBASE, not SUMMARY claims.
</objective>

<context>
**Phase:** $ARGUMENTS (required — phase number to verify)

**Required files:**
- `.gsd/SPEC.md` — Original requirements
- `.gsd/ROADMAP.md` — Phase definition with must-haves
- `.gsd/phases/{phase}/*-SUMMARY.md` — What was implemented
</context>

<process>

## 1. Load Verification Context

Read:
- Phase definition from `.gsd/ROADMAP.md`
- Original requirements from `.gsd/SPEC.md`
- All SUMMARY.md files from `.gsd/phases/{phase}/`

---

## 2. Extract Must-Haves

From the phase definition, identify **must-haves** — requirements that MUST be true for the phase to be complete.

---

## 3. Verify Each Must-Have

### 3a. Determine Verification Method

| Type | Method | Evidence |
|------|--------|----------|
| API/Backend | Run curl or test command | Command output |
| UI | Use browser tool | Screenshot |
| Build | Run build command | Success output |
| Tests | Run test suite | Test results |
| File exists | Check filesystem | File listing |
| Code behavior | Run specific scenario | Output |

### 3b. Execute Verification

Run the verification command/action.

### 3c. Record Evidence

For each must-have, record:
- **Status:** PASS / FAIL
- **Evidence:** Command output, screenshot path, etc.
- **Notes:** Any observations

---

## 4. Create Verification Report

Write `.gsd/phases/{phase}/VERIFICATION.md`:

```markdown
---
phase: {N}
verified_at: {timestamp}
verdict: PASS | FAIL | PARTIAL
---

# Phase {N} Verification Report

## Summary
{X}/{Y} must-haves verified

## Must-Haves

### ✅ {Must-have 1}
**Status:** PASS
**Evidence:**
```
{command output or description}
```

### ❌ {Must-have 2}
**Status:** FAIL
**Reason:** {why it failed}
**Expected:** {what should happen}
**Actual:** {what happened}

## Verdict
{PASS | FAIL | PARTIAL}

## Gap Closure Required
{If FAIL, list what needs to be fixed}
```

---

## 5. Handle Results

### If PASS:
Update `.gsd/STATE.md`, output completion banner.

### If FAIL:
Create gap closure plans for each failed must-have in `.gsd/phases/{phase}/`.

---

## 6. Commit Verification

```bash
git add .gsd/phases/{phase}/VERIFICATION.md
git commit -m "docs(phase-{N}): verification report"
```

</process>

<evidence_requirements>

## Forbidden Phrases

Never accept these as verification:
- "This should work"
- "The code looks correct"
- "Based on my understanding"
- "It follows the pattern"

## Required Evidence

| Claim | Required Proof |
|-------|----------------|
| "Tests pass" | Actual test output |
| "API works" | Curl command + response |
| "UI renders" | Screenshot |
| "Build succeeds" | Build output |
| "File created" | `ls` or file listing |

</evidence_requirements>
