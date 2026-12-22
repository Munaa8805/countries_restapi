# Node Production Architecture & Verification Guide — Architecture & Runtime Rules

1. **Workspace Context Resolution**: Always run `node .agents/skills/node/scripts/preflight.mjs --json` first to resolve installed package versions, compiler flags, and active runtime boundaries before modifying source files.
2. **Strict Boundary Isolation**: Respect the module boundaries and version constraints reported in the `activeRules` field of the JSON diagnostic output.
3. **Deterministic Configuration**: Never hardcode fallback paths or deprecated options when `scripts/preflight.mjs` reports a newer major version in the workspace manifest.
