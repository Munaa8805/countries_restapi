# Node Production Architecture & Verification Guide — Verification Checklist

- [ ] Executed `node .agents/skills/node/scripts/preflight.mjs --json` and inspected the JSON diagnostic summary.
- [ ] Applied all high-priority recommendations from `activeRules` for `node`.
- [ ] Re-verified workspace state with `node .agents/skills/node/scripts/preflight.mjs --json` (`"status": "ok"`).
