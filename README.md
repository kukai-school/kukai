<p align="center">
  <img src="docs/assets/kukai-logo-512.png" width="88" height="88" alt="Kūkai logo" />
</p>

<h1 align="center">Kūkai</h1>

<p align="center">
  <strong>Poke the universe.</strong> · <a href="https://kukai.school">kukai.school</a>
</p>

---

Most learning experiences today are built to maximize skill or knowledge acquisition. In a post-AI world, that is a meaningless goal. Kūkai is an open-source, self-hostable curiosity engine for the post-AI world — built around a different objective: maximizing [the pleasure of finding things out](https://archive.org/details/ThePleasureOfFindingThingsOut_201809), with a companion that adapts to what you are interested in and how you learn best.

## Principles

1. **Optimize for the pleasure of finding things out.** Answers are cheap now; curiosity is not. Keep the spark alive longer than the explanation. *(Richard Feynman)*
2. **Don't draw dead fish.** If an idea can be poked, dragged, broken, and rebuilt as a live model, don't trap it in a wall of text. *(Bret Victor · Seymour Papert)*
3. **A new perspective is worth 80 IQ points.** Treat the computer as a dynamic medium, not paper under glass — build instruments that let you see a system from a new angle. *(Alan Kay)*
4. **Creativity is as important as literacy.** Math and physics are only half the universe. Jazz harmony, sketching, poetry, and story belong on the same workbench. *(Ken Robinson)*
5. **Instruction is often the obstacle.** Follow the spark, prepare the environment, keep the floor low and the ceiling high. Never force Chapter 1 of a generic textbook. *(Maria Montessori · Mitchel Resnick)*
6. **Look for the system, not just the fact.** Real understanding lives in feedback loops, leverage points, and bridges between worlds — like how guitar strings explain wave physics. *(Donella Meadows)*
7. **No gates, no caste, no single craft.** Named after [**Kūkai**](https://en.wikipedia.org/wiki/K%C5%ABkai) (空海, 774–835) — polymath, calligrapher, engineer, and founder of *Shugei Shuchi-in*, Japan's first school open to everyone regardless of background.
8. **No dogma — rewrite the rules.** Start from 6 editable presets (*Constructionist*, *Montessori*, *Waldorf*, *Socratic*, *Feynman*, *Mastery*) or write your own `philosophy.yaml`. One learner, optional Guides (parent, mentor, or self).

---

## How Kūkai Works

- **Voice + Live Pokeable Canvas:** Talk naturally in any language while Kūkai builds interactive simulations, math manipulatives, visualizers, playable games, or curated distraction-free video embeds right on your screen. When you move a slider or crash an orbit, the canvas reports its live state back to Kūkai so it sees what you just tried.
- **Learning Streams & Curiosity Atlas:** Open Kūkai to an *"Ask anything..."* bar alongside 3–5 active **Learning Streams** (e.g. *Orbital Physics*, *Jazz Harmony*, *Spanish*). Every explored topic lights up and dynamically sprouts **2–3 Fog-of-War Frontier Nodes** — plus occasional **Cross-Stream Bridges** connecting separate worlds. Each stream keeps its own living plan and notebook folder.
- **Configurable Philosophy & Living Learner Profile:** Start from 6 presets (*Constructionist Studio*, *Montessori Prepared Studio*, *Calm Waldorf Rhythm*, *Socratic Explorer*, *Feynman First-Principles*, *Structured Spiral & Mastery*) or write your own `philosophy.yaml`. Over time, Kūkai updates `learner_profile.md` with how *this* person learns best.
- **The Workshop & Remixing:** Every game, simulation, or interactive story gets a clean, private-data-free share URL on an isolated origin (`~/public/<slug>/`) — and 1-click **Remix** to fork and evolve it further.
- **Calm-Tech Defaults:** Zero streaks, XP bars, loot boxes, or red notification badges. Plain SQLite, Markdown, and JSON on your own machine.

---

## Roles

Every Kūkai instance has one **Learner** and zero or more optional **Guides**:

- **Learner:** Talks, pokes, builds, explores the Atlas, and shares creations from the Workshop.
- **Guide (`guardian`):** Parents configure `philosophy.yaml`, quiet hours, and gentle **Nudge Seeds** (*"Weave in fractions if a game or recipe comes up"*), and read calm **Guide Digests** (what clicked + dinner-table questions) — without hovering or surveillance.
- **Guide (`self`):** Independent learners tune their own philosophy, streams, and weekly reflection digests.
- **Guide (`mentor`):** Invite a human teacher or coach (music, math, language) to follow active streams and drop Nudge Seeds between lessons.

---

## Quickstart (`boxd` + `agy`)

For now, Kūkai is intentionally opinionated around [**boxd**](https://boxd.sh) (persistent Linux microVMs with automatic HTTPS, isolated `api` + `share` origins, and `auto-hibernate`) and **Antigravity (`agy`)**.

### Option A — Tell Your AI Coding Agent *(Even If You're New to `boxd`)*
Point Antigravity, Claude Code, Codex, or Cursor at this repo (or copy the prompt from [kukai.school](https://kukai.school)) and say:
> *"Follow `DEPLOY.md` to set up a private Kūkai instance on `boxd` — check my prerequisites first and interview me about who it's for."*

It checks your `boxd` account/org, Antigravity integration, and `GEMINI_API_KEY` (walking you through anything missing without pasting secrets into chat), interviews you briefly about who is learning (yourself or a child/student), provisions the VM, and hands you ready-to-open Studio links.

### Option B — One-Command Provisioning (~2 minutes)
```bash
curl -fsSL https://raw.githubusercontent.com/kukai-school/kukai/main/agent/provision | bash -s -- kukai-alex --solo
```
*(Omit `--solo` for a parent/guardian + learner setup.)* It creates the `boxd` VM, configures isolated `api` + `share` HTTPS origins, generates per-instance tokens, runs setup, and prints your ready-to-open Studio link(s) and `omarchy-webapp-install` command. See [**DEPLOY.md**](./DEPLOY.md) for manual steps, model benchmarking (`./agent/bench`), and device install instructions.

---

## Architecture & Updates

Everything personal lives outside the git repo, so updating Kūkai is one command:

```bash
kukai update
```

`kukai update` pulls upstream (`git pull --ff-only`), validates the build, waits for any active turn to finish, reloads the service, and **automatically rolls back** to `last-good-commit` if `/health` fails.

```
~/kukai/                  # Generic Kūkai codebase
├── DESIGN.md             # Bauhaus Workshop design system (Light + Dark)
├── PHILOSOPHY.md         # Pedagogical & co-design compass
├── DEPLOY.md             # Human + AI-agent deployment guide
├── presets/              # 6 editable Learning Philosophy presets (YAML)
├── docs/                 # PRD, landscape research, hosted unit economics
└── agent/
    ├── server.ts         # Bun HTTP + SSE server (API + isolated Share server)
    ├── db.ts             # SQLite + FTS5 conversation & activity store
    ├── runner.ts         # Thin Antigravity (agy) subprocess runner
    ├── prompt.ts         # Dynamic session context compiler
    ├── config.ts         # Learner, Guides, voice & guardrails loader
    ├── philosophy.ts     # Loads philosophy.yaml, learner_profile.md, nudge_seeds.md
    ├── graph.ts          # Learning Streams, Living Plans & Curiosity Atlas
    ├── reflect.ts        # Async post-session reflection & Guide Digest generator
    ├── ui.html           # Bauhaus Studio PWA (Canvas, Atlas, Workshop, Guide Drawer)
    └── kukai, canvas, say, imagine, media, builder, shot, stream, recall, reload, setup.sh

~/agent-state/            # Private instance state (never committed to git)
├── config.json           # Learner, guides, companion name, voice, languages
├── philosophy.yaml       # Active learning philosophy & dials
├── learner_profile.md    # Living "how I learn best" profile
├── nudge_seeds.md        # Gentle curiosity seeds from guides or self
├── knowledge_graph.json  # Learning Streams, Living Plans & Curiosity Atlas
├── kukai.db              # SQLite + FTS5 searchable conversation log
├── streams/<id>/         # Per-stream notebooks (vocab, formulas, sketches)
└── memory/               # MEMORY.md & journal.md

~/public/<slug>/          # Static shareable creations (served on isolated share origin)
```

---

## License

Source-available under the [**PolyForm Noncommercial License 1.0.0**](./LICENSE) — free to use, self-host, modify, and share for **personal, family, and friends use**. Commercial hosting is reserved for **Kūkai Cloud** (`kukai.school`).
