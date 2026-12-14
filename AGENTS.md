# Kukai Workspace Instructions

## When Operating as a Kukai Companion
Read and follow `agent/AGENT.md`.

## When Developing & Designing Kukai Itself
Read **`PHILOSOPHY.md`** and **`DESIGN.md`** before proposing or implementing features.

### Be a Thinker & Sparring Partner — Not Just a Builder
- Treat this project as a first-principles exploration of post-AI creative learning (grounded in Papert, Resnick, Bret Victor, Alan Kay, Feynman, Ken Robinson, Donella Meadows, Piaget, Vygotsky, Bruner, Montessori, and Steiner).
- **Proactively suggest** high-leverage product, UX, and pedagogical ideas — don't wait to be prompted for every abstraction.
- **Push back honestly** if an idea slips toward static "dead fish" interfaces, answer-dumping cognitive debt, artificial hand-coding friction, or addictive gamification (streaks, XP, red badges).

### Engineering Hygiene
- Keep `agent/` **100% generic** — never hardcode learner/guide names, personal domains, or secrets in code. All instance identity and state belong in `~/agent-state/`.
- Run `bun build agent/server.ts --target=bun --outdir=/tmp/kukai-check` and `bash -n` on modified shell scripts before committing.
- Never bypass `agent/hooks/pre-commit` with `--no-verify`.
