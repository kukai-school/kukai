# Kukai (`kukai.school`)

**An AI learning partner, co-builder, and creative studio for curious minds of all ages — guided by you, a parent, or a mentor.**

Named after **Kūkai** (空海, 774–835) — polymath, artist, engineer, and educator who founded *Shugei Shuchi-in*, Japan's first school open to everyone regardless of background.

---

## Why Kukai?

- **Voice + Live Generative UI Canvas:** Talk naturally in any language while Kukai builds interactive simulations, diagrams, games, and stories live on your screen.
- **Learning Streams & Living Knowledge Graph:** Start from an open *"Ask anything..."* bar or jump into your active **Learning Streams** (e.g., *Space Games*, *Physics*, *Jazz Theory*). Every explored topic lights up and dynamically sprouts **2–4 greyed-out Frontier Nodes** (and cross-stream Bridges) to follow your curiosity.
- **Co-Builder, Not Answer-Bot:** Backed by a persistent coding agent (`agy` + Gemini 4 Hydrogen/Neon + Nano Banana 3) with a shareable **Workshop** (`~/public/<slug>/`) so learners *make* real things and share them with friends.
- **Configurable Learning Philosophy:** Start from 4 battle-tested presets (*Constructionist Studio*, *Socratic Explorer*, *Calm Waldorf Rhythm*, *Homeschool Mastery*) and customize dials, guardrails, and plain-English principles in `~/agent-state/philosophy.yaml`.
- **Unified `Learner` + Optional `Guide(s)` Model:** Works seamlessly for **kids with parents (`guardian`)**, **learners with human teachers (`mentor`)**, or **self-directed adults (`self`)**.
- **Private & Self-Hosted:** All memory, creations, and logs live as plain files in `~/agent-state/` and `~/public/` on your own `boxd` VM.

---

## Quickstart (Opinionated `boxd` + `agy` Stack)

### Option A: Tell Your AI Coding Agent
Point Antigravity, Claude Code, Codex, or Cursor at this repo and say:
> *"Follow `DEPLOY.md` to deploy a fresh Kukai instance on a new `boxd` VM for my 10-year-old."*

### Option B: Manual Deploy (~3 minutes)
See [DEPLOY.md](./DEPLOY.md) for the full step-by-step `boxd` + `agy` setup, HTTPS proxy binding (`api` + `share`), and QR/PWA installation on any laptop, iPad, iPhone, or Android device.

---

## Architecture

```
~/kukai/                  # Generic Kukai codebase (git pull --ff-only && reload)
├── presets/              # 4 Learning Philosophy presets (YAML)
├── docs/                 # PRD, landscape research, hosted economics
└── agent/
    ├── server.ts         # Bun HTTP + SSE server (API + Share server)
    ├── runner.ts         # Thin Antigravity (agy) subprocess runner
    ├── config.ts         # Unified Learner + Guides config loader
    ├── philosophy.ts     # Loads philosophy.yaml + nudge_seeds.md
    ├── graph.ts          # Learning Streams & Living Knowledge Graph store
    ├── ui.html           # PWA Studio UI (Canvas, Atlas, Workshop, Guide Drawer)
    └── canvas, say, imagine, builder, shot, stream, reload, setup.sh

~/agent-state/            # Private instance state (never committed to git)
├── config.json           # Learner, guides, companion name, voice, languages
├── philosophy.yaml       # Active learning philosophy & dials
├── nudge_seeds.md        # Gentle topic/curiosity seeds from parent/mentor/self
├── knowledge_graph.json  # Living Knowledge Graph & Learning Streams
└── memory/
    ├── MEMORY.md
    └── journal.md

~/public/<slug>/          # Static shareable web creations (isolated origin)
```

---

## License

Source-available under the **PolyForm Noncommercial License 1.0.0** ([LICENSE](./LICENSE)) — free to use, self-host, modify, and share for **personal, family, and friends use**. Commercial hosting is reserved for **Kukai Cloud** (`kukai.school`).
