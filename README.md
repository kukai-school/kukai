<p align="center">
  <img src="docs/assets/kukai-logo-512.png" width="88" height="88" alt="Kukai logo" />
</p>

<h1 align="center">Kukai</h1>

<p align="center">
  <strong>Poke the universe.</strong><br/>
  A curiosity engine for the post-AI world · <a href="https://kukai.school">kukai.school</a>
</p>

> *"Study hard what interests you the most in the most undisciplined, irreverent and original manner possible."* — Richard Feynman

---

## Why Kukai Exists

AI gave us instant answers. Most educational AI today falls into one of two traps:
1. **Answer machines** that hand over polished solutions on demand — robbing learners of what Feynman called ***the pleasure of finding things out***.
2. **Digital worksheets** that drill a rigid syllabus through streaks, points, and multiple-choice boxes — turning curiosity into compliance.

In his landmark paper [*All I Really Need to Know (About Creative Thinking) I Learned (By Studying How Children Learn) in Kindergarten*](https://web.media.mit.edu/~mres/papers/kindergarten-learning-approach.pdf), MIT's **Mitchel Resnick** argued that the best learning at *every* age looks like a great kindergarten workshop: learners **imagine** something they care about, **create** a real artifact, **play** with it by poking and testing ideas, **share** it with others, and **reflect** on what happened — spiraling back to imagine something even richer.

That idea stands on the shoulders of **Seymour Papert's Constructionism**: people don't learn deeply by passively absorbing explanations. We build internal mental models by building external **"objects to think with"** — simulations, games, stories, diagrams, and experiments that we can touch, break, debug, and fall in love with.

**Kukai** brings Papert and Resnick's studio into the era of multimodal, agentic AI. Named after **Kūkai** (空海, 774–835) — the polymath calligrapher, engineer, and educator who founded *Shugei Shuchi-in*, Japan's first school open to everyone regardless of class — Kukai is a private, self-hosted learning partner for a **10-year-old building orbital physics games** *or* a **40-year-old exploring jazz harmony**.

---

## The Creative Learning Spiral in Kukai

Kukai is designed around Resnick's **4 P's** (*Projects, Passion, Peers, Play*) and **Low Floor, High Ceiling, Wide Walls**:

| Principle | How Kukai Brings It to Life |
| :--- | :--- |
| **Objects to Think With** *(Projects)* | **Dual-Channel Voice + Live Generative UI Canvas.** Talk naturally in any language while Kukai builds interactive simulations, math manipulatives, concept cards, games, or curated distraction-free video explanations right on your screen. |
| **Follow the Spark** *(Passion)* | **Learning Streams & Living Knowledge Graph (Atlas).** Open Kukai to an *"Ask anything..."* bar alongside 3–5 active **Learning Streams** (e.g. *Space Games*, *How Rockets Work*, *Jazz Harmony*). Every explored topic lights up and dynamically sprouts **2–3 greyed-out Fog-of-War Frontier Nodes** — and occasional **Cross-Stream Bridges** connecting two separate worlds (like *Jazz* + *Physics* → *Harmonic Overtones*). |
| **Hard Fun & Tinkering** *(Play)* | **Co-Builder, Never Ghostwriter.** Kukai keeps the learner in the driver's seat — asking them to make design choices, predict what happens when a variable changes, and step down from abstract symbols to interactive toys whenever an idea feels stuck (Bruner's *Enactive → Iconic → Symbolic* ladder). |
| **Making for Real People** *(Peers)* | **The Workshop (`~/public/<slug>/`).** Every game, simulation, or interactive story gets a clean, private-data-free share link on an isolated origin so learners can share their creations with friends and family. |
| **Reflect & Adapt** *(Continuity)* | **Living Learner Profile & Philosophy.** Start from 6 configurable presets (*Constructionist Studio*, *Montessori Prepared Studio*, *Calm Waldorf Rhythm*, *Socratic Explorer*, *Feynman First-Principles*, *Structured Spiral & Mastery*) in `philosophy.yaml`. Over time, Kukai refines `learner_profile.md` (how *this* person learns best) and adapts each Learning Stream's **Living Plan** — never defaulting to a generic textbook Chapter 1. |

---

## One Model for All Ages: `Learner` + Optional `Guide(s)`

Kukai doesn't split into a dumbed-down "kids mode" and a separate "adult mode." Every instance has one **Learner** and zero or more optional **Guides**:

- **Parent-Guided (`guardian`):** Parents configure `philosophy.yaml`, set kid-safe boundaries, drop gentle **Nudge Seeds** (*"Weave in fractions if a game or recipe comes up"*), and receive calm **Guide Digests** (what clicked + dinner-table questions) — without hovering or surveillance.
- **Self-Guided (`self`):** Adults run their own Kukai instance, tune their own philosophy and Learning Streams, and get weekly reflection digests.
- **Mentor-Assisted (`mentor`):** Invite a human teacher or coach (music, math, language) to see active streams and drop Nudge Seeds between lessons.

---

## Quickstart (`boxd` + `agy`)

Kukai is intentionally opinionated around [**boxd**](https://boxd.sh) (persistent Linux microVMs with automatic HTTPS, isolated `api` + `share` origins, and `auto-hibernate`) and **Antigravity (`agy`)**.

### Option A — Tell Your AI Coding Agent
Point Antigravity, Claude Code, Codex, or Cursor at this repo and say:
> *"Follow `DEPLOY.md` to deploy a fresh Kukai instance on a new `boxd` VM for my 10-year-old."*

### Option B — Manual Setup (~3 minutes)
See [**DEPLOY.md**](./DEPLOY.md) for the complete step-by-step setup, HTTPS proxy binding, and installing Kukai as a standalone app on **iPad / iPhone / Android** (PWA), **Omarchy / Linux** (`omarchy-webapp-install`), or **macOS** (Dock / Menu Bar).

---

## Architecture: Clean Code vs. Private State

Everything personal lives outside the git repo, so updating Kukai is always a conflict-free `git pull --ff-only && reload` with automatic rollback if `/health` fails.

```
~/kukai/                  # Generic Kukai codebase
├── DESIGN.md             # Bauhaus Workshop design system (Light + Dark)
├── DEPLOY.md             # Human + AI-agent deployment guide
├── presets/              # 4 Learning Philosophy presets (YAML)
├── docs/                 # PRD, landscape research, hosted unit economics
└── agent/
    ├── server.ts         # Bun HTTP + SSE server (API + isolated Share server)
    ├── runner.ts         # Thin Antigravity (agy) subprocess runner
    ├── prompt.ts         # Dynamic session context compiler
    ├── config.ts         # Unified Learner + Guides config loader
    ├── philosophy.ts     # Loads philosophy.yaml, learner_profile.md, nudge_seeds.md
    ├── graph.ts          # Learning Streams & Living Knowledge Graph store
    ├── reflect.ts        # Async post-session reflection & Guide Digest generator
    ├── ui.html           # Bauhaus Studio PWA (Canvas, Atlas, Workshop, Guide Drawer)
    └── canvas, say, imagine, builder, shot, stream, recall, reload, setup.sh

~/agent-state/            # Private instance state (never committed to git)
├── config.json           # Learner, guides, companion name, voice, languages
├── philosophy.yaml       # Active learning philosophy & dials
├── learner_profile.md    # Living "how I learn best" profile
├── nudge_seeds.md        # Gentle curiosity seeds from guides or self
├── knowledge_graph.json  # Learning Streams, Living Plans & Curiosity Atlas
└── memory/               # MEMORY.md & journal.md

~/public/<slug>/          # Static shareable creations (served on isolated share origin)
```

---

## Calm-Tech Commitments

- **No addictive loops:** Zero streaks, XP bars, loot boxes, or red notification badges.
- **No escape hatch:** Learners stay inside their studio rather than bouncing into an unguarded answer-bot.
- **Private by design:** Plain Markdown and JSON files on your own VM — exportable anytime, never sold or used for ads.

---

## License

Source-available under the [**PolyForm Noncommercial License 1.0.0**](./LICENSE) — free to use, self-host, modify, and share for **personal, family, and friends use**. Commercial hosting is reserved for **Kukai Cloud** (`kukai.school`).
