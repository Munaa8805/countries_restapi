---
name: node
description: "Production engineering guide, configuration verification rules, and strict runtime patterns for node."
version: 3.1.0
license: MIT
metadata:
  author: total-ts-guild
  Action-Required: Run `node .agents/skills/node/scripts/preflight.mjs --json` before writing or modifying project files
---

# Node Production Architecture & Verification Guide

Production engineering guide, configuration verification rules, and strict runtime patterns for node.

## When to Use

- Setting up, refactoring, or reviewing `node` architecture and workspace configuration in production repositories.
- Diagnosing version mismatches, runtime boundary violations, or environment issues related to `node`.
- Generating deterministic, project-specific code changes aligned with detected `node` dependencies.

## Quickstart (Mandatory First Step)

Before proposing code edits or generating implementation files, inspect the active workspace environment and load project-specific rules by running the bundled diagnostic resolver:

```bash
node .agents/skills/node/scripts/preflight.mjs --json
```

> If installed under `.claude/skills` or `.cursor/skills`, run:
> `node .claude/skills/node/scripts/preflight.mjs --json || node .cursor/skills/node/scripts/preflight.mjs --json || node .agents/skills/node/scripts/preflight.mjs --json`

## Diagnostic Workflow

1. **Execute Workspace Probe**: Run `node .agents/skills/node/scripts/preflight.mjs --json` in the project root and parse the returned JSON payload (`status`, `detectedPackages`, `activeRules`, `diagnostics`).
2. **Apply Version-Matched Rules**: Follow the `activeRules` and `recommendedPatterns` emitted by `scripts/preflight.mjs` together with `references/architecture-rules.md`.
3. **Verify Before Completion**: Re-run `node .agents/skills/node/scripts/preflight.mjs --json` after applying changes and confirm zero unresolved boundary warnings in `references/verification-checklist.md`.
