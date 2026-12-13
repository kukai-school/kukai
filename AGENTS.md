# Kukai Workspace Instructions

Read and follow `agent/AGENT.md` when operating as a Kukai companion.

When developing Kukai itself:
- Keep `agent/` **100% generic** — never hardcode learner/parent names, personal domains, or secrets in code. All instance identity and state belong in `~/agent-state/`.
- Run `bun build agent/server.ts --target=bun --outdir=/tmp/kukai-check` and `bash -n` on modified shell scripts before committing.
- Never bypass `agent/hooks/pre-commit` with `--no-verify`.
