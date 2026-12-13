# Product Requirements Document (PRD): Kukai — AI Learning Partner & Creative Studio

> **Name:** **Kukai** (*KOO-kai* — `kukai.school` — named after the 9th-century polymath, artist, engineer, and educator who founded Japan's first school open to everyone)
> **Status:** v1.1 — Finalized Plan (All-Ages Unified Learner + Guide Model & Learning Streams)
> **Distribution & License:** Source-available for **personal, family & friends use** (non-commercial license, e.g. PolyForm Noncommercial 1.0.0 or Fair-Source/FSL) + **Hosted Kukai Cloud** (BYOK & All-In tiers). Opinionated **`boxd` + `agy`** v1 stack, **agent-deployable**.

---

## 1. Vision & Product Thesis

Every curious learner — whether a **10-year-old building space games** or a **40-year-old exploring jazz theory and physics** — deserves a patient, imaginative **learning partner and co-builder** — not an answer-dumping chatbot, not a rigid drill machine, and not an engagement-maximizing dopamine app.

With frontier multimodal/coding models (such as Gemini 4 Neon), the raw intelligence to explain concepts warmly, speak naturally, and generate interactive simulations on the fly already exists. What is missing is a **lightweight, open-source scaffolding harness** that lets a learner — or their parent/mentor —:
1. **Deploy a private learning companion in minutes** (either via a 1-command script or by pointing their own AI coding agent at the repo).
2. **Shape its learning philosophy and guardrails** (Socratic, Constructionist, Waldorf/calm rhythm, structured mastery, or a blend).
3. **Optionally loop in a human Guide / Mentor** (a parent, a music/math tutor, or yourself) via a lightweight messaging channel (Telegram / email digest + `/guide` Web Studio).
4. **Follow curiosity across Learning Streams** through **Voice + Live Generative UI Canvas + Co-Building**, growing a persistent **Living Knowledge Graph** over months — and sharing & remixing creations with peers.

### Unified Role Model: `Learner` + Optional `Guide(s)`
Instead of splitting the product into rigid "kids mode" vs. "adult mode," Kukai uses **one clean, unified role model**:
- **Learner (any age):** Talks to Kukai, follows Learning Streams, builds Learning Artifacts, and owns their Living Knowledge Graph.
- **Guide(s) (0, 1, or more — optional):**
  - **`self` (Self-Guided / Solo):** The learner is their own admin — tunes their own `philosophy.yaml`, drops their own Nudge Seeds (*"I want to master Fourier transforms this month"*), receives their own weekly reflection digest, and can even self-enforce time/rhythm caps.
  - **`guardian` (Parent / Family):** Holds admin & guardrail authority (kid-safe boundaries, hard daily time/bedtime caps, sharing approvals, Peer Handshakes) plus Dinner-Table Digests and Nudge Seeds.
  - **`mentor` (Human Teacher / Coach — for kids *or* adults):** Scoped access to view Learning Streams & Knowledge Graph, receive progress digests, and drop Nudge Seeds between weekly human lessons (without touching billing or personal admin settings).

**Go-To-Market Wedge vs. Platform:**
- **Platform:** Built cleanly for **learners of all ages** (`learner` + optional `guides[]`).
- **Primary GTM Wedge (v1):** **Curious kids (ages 7–12) & AI-native/technical parents** — an urgent, deeply underserved, high-willingness-to-pay wedge, with natural expansion as parents spin up Solo Kukai instances for themselves (or invite human mentors).

---

## 2. High-Level User Epics & User Stories

### Persona 1: The Parent (Governor, Co-Pilot, Curious Observer)

#### Epic P1: Effortless Setup & Agent-Friendly Deployment
- **P1.1 (Agent-Driven Deploy):** As a parent with an AI coding agent, I can point my agent at the repo's `DEPLOY.md` / `SKILL.md` and say *"set this up for my 10-year-old who speaks Russian and Dutch"*, and my agent provisions the VM/container, configures secrets, runs health checks, and hands me a ready link for my kid's tablet and my Telegram bot.
- **P1.2 (Guided Philosophy Onboarding):** As a parent, I go through a 3-minute setup (via CLI, web wizard, or Telegram chat) to define my child's age, languages, interests, and pick a starting **Pedagogy Preset** (*Constructionist Co-Builder*, *Socratic Explorer*, *Calm Waldorf Rhythm*, *Homeschool Mastery*) with simple dials I can tweak later.
- **P1.3 (Zero Lock-In & Privacy):** As a parent, all my child's conversations, memory, and creations live on *my* machine/VM with *my* API keys — never sold, never used to train ads/models, and trivially exportable as plain Markdown & HTML.

#### Epic P2: Philosophy, Guardrails & Gentle Nudging
- **P2.1 (Server-Authoritative Guardrails):** As a parent, I set hard limits that the AI *cannot* talk its way around: daily session budget, bedtime quiet hours, monthly token/cost cap, and **no escape hatch** to unguarded general chat.
- **P2.2 (Pedagogy Dials):** As a parent, I can tune:
  - *Socratic Strictness* (withhold direct answers vs. conversational exploration)
  - *Co-Builder Bias* (prefer building interactive simulations/games over explaining)
  - *Rhythm & Offline Nudges* (frequency of screen wind-downs and real-world observation missions)
  - *Imagination-First* (let the child describe/draw before generating images)
- **P2.3 (Parent "Nudge Seeds"):** As a parent, I can text the Telegram bot or drop a note in the Parent UI like *"She's learning fractions at school this month — weave it in naturally if a game or baking idea comes up"* or *"Nudge him to try a little bit of Dutch this week"*. The companion treats these as soft opportunities, never forced lectures.

#### Epic P3: Staying in the Loop (Messaging-First + Parent Web Studio)
- **P3.1 (Dinner-Table Digest):** As a parent, I receive a crisp daily or weekly digest (via Telegram or email): *what my child got excited about, what they built (with playable links), concepts that clicked or felt tricky, and 2–3 great dinner-table questions I can ask them.*
- **P3.2 (Direct Messaging with the Companion):** As a parent, I can message the companion directly from Telegram (`from="parent"`) to ask *"What has Tim been working on?"*, add a nudge seed, or adjust today's session limit — without touching a server or dashboard.
- **P3.3 (Memory & Audit Transparency):** As a parent, I can open a lightweight **Parent Web View** (protected by parent auth) to inspect/edit `MEMORY.md` and `learning_map.md`, view full transcripts if needed, and approve/revoke shared links or friend connections.
- **P3.4 (Safety Alerts):** As a parent, if my child asks something outside configured boundaries or hits a safety guardrail repeatedly, I get a calm, non-alarmist private note on Telegram so I can talk to them myself.

---

### Persona 2: The Child (Explorer, Maker, Storyteller)

#### Epic C1: Natural Voice + Live Visual Canvas
- **C1.1 (Talk, Don't Type):** As a child, I tap one big button (or hold-to-talk) on my tablet/laptop and talk in my native language(s). My companion replies in a warm, concise voice — never patronizing, never reading walls of markdown aloud.
- **C1.2 (Live Generative UI):** As a child, when I ask *"Why do planets orbit instead of falling into the sun?"*, my companion doesn't lecture me — it immediately puts an interactive gravity playground on my canvas so I can launch planets and change their speed while we talk about what happens.
- **C1.3 (Bruner's Representation Ladder):** As a child, if an abstract math or coding idea confuses me, my companion automatically drops down to an interactive toy or diagram I can poke and slide before bringing back the numbers/code.

#### Epic C2: Autonomous Co-Building & Ownership
- **C2.1 (Make Real Things):** As a child, I can say *"Let's build a space dodger game where the ship leaves rainbow trails"* and co-design it turn-by-turn — choosing rules, drawing or generating sprites, testing it live on my canvas, and iterating until it feels *mine*.
- **C2.2 (Productive Agency, Not Spectator Mode):** As a child, my companion asks *me* to make design choices, predict what will happen when we change a variable, and debug weird behavior together — so I feel like the creator, not someone watching AI do magic.
- **C2.3 (Project Shelf):** As a child, I have a visual gallery ("My Workshop") of all the games, simulations, stories, and drawings I've built, so I can jump back into any of them anytime.

#### Epic C3: Continuity, Spiraling & Healthy Rhythm
- **C3.1 (Persistent Companion):** As a child, my companion remembers my favorite topics, ongoing games, and inside jokes across weeks — and naturally connects new questions back to things we built before.
- **C3.2 (Calm Rhythm & Offline Missions):** As a child, there are no addictive streaks, countdown guilt, or loot boxes. When a session reaches a natural stopping point, my companion gently wraps up — sometimes suggesting a fun offline mission (*"Try dropping a heavy ball and a crumpled piece of paper at the same time and tell me tomorrow what happened!"*).

#### Epic C4: Sharing Pride
- **C4.1 (One-Click Shareable Creation):** As a child, when I finish a game or interactive story, I can tap "Share" (subject to parent policy: auto-allowed or parent-approved) to get a clean, private-data-free link to send to family or friends.

---

### Persona 3: The Child's Friend *Without* Their Own Tutor

*(Crucial for MIT Lifelong Kindergarten's **Peers** pillar — and the most organic growth loop for an open-source project!)*

#### Epic F1: Zero-Friction Play & Peer Pride
- **F1.1 (Instant Playable Link):** As a friend who receives a link (e.g., `share.timabot.example/space-dodger/`), I can immediately play the game, run the simulation, or read the interactive story in any browser — **no login, no account, no app install**.
- **F1.2 (Safe Lightweight Reaction / Guestbook — Optional):** As a friend, I can leave a safe, parent-moderated preset reaction (e.g., *"So cool!"*, *"Level 3 got me!"*, or a high score) so the creator feels real peer excitement without opening an unmoderated chat room.
- **F1.3 (Respectful Parent Discovery):** At the bottom of a shared creation, a subtle, non-spammy footer (*"Built by Tim with Kukai — open-source AI learning studio for kids"*) lets the friend's curious parent learn how to spin one up for their own kid.

---

### Persona 4: The Child's Friend *With* Their Own Tutor

*(Federated Peer Learning — each family owns their own private instance, yet kids can still create and learn together!)*

#### Epic P2P1: Parent-Approved Peer Links & Remixing
- **P2P1.1 (Parent-to-Parent Handshake):** As two parents who know each other in real life, we can exchange a one-time **Peer Invite Code** so our kids' instances can safely see each other's shared Workshop creations (zero public directory, zero strangers).
- **P2P1.2 (Scratch-Style Remixing with Your Own Tutor):** As a child whose friend also has a tutor, I can open my friend's shared game and tap **"Remix with my tutor"** — my companion imports the static HTML/JS project into my sandbox and helps me add my own twist (e.g., *"Let's add a boss level to Tim's space dodger!"*), while automatically crediting the original creator.
- **P2P1.3 (Async Creative Challenges):** As two friends with tutors, we can exchange lightweight creative prompts or mini-challenges (*"Build a bridge that holds 10 trucks"*), then play each other's solutions — turning solitary screen time into collaborative play.

---

### Persona 5: The Developer / AI Agent / Open-Source Contributor

#### Epic D1: Opinionated `boxd` + `agy` DX & Clean Extension Seams
- **D1.1 (Agent-Ready `boxd` Deploy):** As a developer or AI agent, the repo ships a single, rock-solid **`boxd` + `agy`** setup script and `DEPLOY.md` / `SKILL.md` so an AI coding agent can spin up a fresh `boxd` VM, configure isolated `api` + `share` HTTPS proxies, verify `/health`, and hand back the Child QR code in ~2 minutes.
- **D1.2 (Opinionated v1, Thin Runner Seam):** v1 officially builds and tests **only** `boxd` + `agy` (zero Docker/Fly/multi-SDK maintenance drag). Internally, the `agy` subprocess wrapper lives behind a single clean `runner.ts` module and all state is plain files — so future contributors can PR alternative runners/hosts cleanly.
- **D1.3 (Pedagogy Packs & Guardrail Plugins):** As a contributor or educator, I can author and share declarative **Pedagogy Packs** (e.g., `montessori-math.yaml`, `waldorf-7-10.yaml`, `socratic-science.yaml`) or reusable **Canvas Templates** via PR.
- **D1.4 (Safe Upgrades via `boxd` Checkpoints & Forks):** As a developer-parent, I can `boxd machine checkpoint save` or `boxd machine fork` before risky upgrades, and the companion can safely self-patch with automated syntax/build validation and automatic rollback if `/health` fails.

---

## 3. Learning Philosophy: Presets + Full Parent Configurability

Parents shouldn't have to write a 500-line system prompt from scratch — *and* they shouldn't be trapped in someone else's rigid ideology.

The system uses a **two-layer configuration** stored in plain `philosophy.yaml`:
1. **Pick a Starting Preset (1 click during onboarding):**
   - **Constructionist Studio *(Default — MIT Lifelong Kindergarten / Papert)***: High co-building bias, projects & play first, peers/sharing encouraged, moderate Socratic scaffolding.
   - **Socratic Explorer *(Khanmigo / Classical Inquiry)***: Strict "Ask, Don't Tell" withholding on problems, concise probing questions, conceptual depth over quick answers.
   - **Calm Waldorf Rhythm *(Steiner-inspired)***: Slow pacing, strong session wind-downs, frequent offline/real-world observation missions, imagination-first (voice & mental imagery before auto-generating visuals), zero gamification.
   - **Homeschool Mastery *(Structured Spiral)***: Tighter alignment with parent-defined subject goals, systematic Bruner spiraling, regular gentle check-ins and concept reviews.
2. **Customize Freely (Dials + Free-Text Parent Principles):**
   Every preset simply pre-fills a transparent set of dials and rules that the parent can override at any time via `/parent` Web Studio or Telegram:
   - **Dials (0–10):** `socratic_strictness`, `co_build_bias`, `curiosity_vs_nudges`, `offline_mission_frequency`, `imagination_first` (hold back visuals until child describes/sketches).
   - **Hard Guardrails (Server-Enforced):** Daily minutes, bedtime quiet hours, monthly API budget, sharing policy (`auto`, `parent_approve`, `private_only`), content boundaries.
   - **Free-Text Parent Principles:** Plain-English notes injected directly into the companion's core instructions (e.g., *"Always encourage him to speak Dutch when talking about everyday life, Russian for stories, English for coding. Never praise him for being 'smart' — praise curiosity and persistence."*).

---

## 4. Learning Artifacts (First-Class Objects)

Chat transcripts are ephemeral; **Learning Artifacts** are tangible, durable things the child creates, revisits, evolves, and shares. Every artifact lives in a clean folder with metadata (`artifact.json`) and shows up in the child's **"Workshop"** gallery and on their **Knowledge Graph**:

| Artifact Type | What It Is | Pedagogical Value |
| :--- | :--- | :--- |
| **Interactive Simulations & Playgrounds** | Sliders, physics sandboxes, circuit builders, ecosystem models generated live on `canvas`. | **Bruner's Enactive/Iconic layer** — turns abstract rules into pokeable intuition. |
| **Co-Built Games & Toys** | Arcade games, RPGs, musical instruments, generative art toys built turn-by-turn with the child making design decisions. | **Constructionism (4 P's)** — deep agency, debugging, math/logic disguised as play, high peer-sharing pride. |
| **Illustrated Stories & Interactive Fiction** | Branching stories, comics, or audio-narrated tales where the child directs plot, characters, and choices. | **Imagination, literacy, bilingual fluency** — especially strong when paired with "imagination-first" pacing. |
| **Concept Cards & Visual Explainers** | Crisp, interactive 1-screen visual summaries created *after* a breakthrough (diagrams, analogies, "how I figured it out"). | **Metacognition & Spaced Retrieval** — a personal illustrated encyclopedia built from the child's own questions. |
| **Reverse Quizzes & Challenges** | Puzzles, trivia, or "beat my level" challenges **authored by the child** to stump their parent or friend. | **Feynman Technique** — teaching or quizzing someone else is the strongest proof of mastery. |
| **Offline Field Notes & Mission Logs** | Voice notes or photos logged after a real-world mission (e.g., measuring shadows, kitchen chemistry, nature sketch). | **Steiner / Embodied Learning** — bridges screen curiosity back into the physical world. |

---

## 5. Learning Streams & The Living Knowledge Graph ("Curiosity Atlas")

Instead of a static curriculum tree (which feels like school), a blank chat box (blank-page paralysis), or a giant unorganized graph (overwhelming), Kukai pairs **Learning Streams** (the inviting daily entry point) with one underlying **Living Knowledge Graph** (`knowledge_graph.json`).

### A. Learning Streams, Living Plans & Preloaded Onboarding
When a learner opens Kukai for the very first time (whether 10 or 40), they never face a blank page:
1. **Preloaded First-Time Onboarding:** During setup, the guide (parent, mentor, or self) picks a **Philosophy Preset**, sets initial **How They Learn Best** hints (`learner_profile.md` — entry-point preference, pacing, metaphor anchors), and chooses **2–3 Starter Learning Streams**. Kukai immediately pre-seeds those streams with tailored Living Plans and 2–3 inviting greyed-out Frontier Sprouts so Day 1 feels alive and made just for them.
2. **"Ask anything..." (Voice + Input Omnibar):** Pure spontaneous curiosity. Ask any random question — Kukai answers, builds a visual/simulation if helpful, and either links it to an existing stream or offers *"Start a new Learning Stream for this?"*.
3. **Active Learning Streams & Per-Stream Living Plans (3–5 living cards):** Each Stream (e.g., *Space Games*, *How Rockets Work*, *Dutch Stories* — or *Physics*, *Jazz Theory*, *Japanese*) is a **named, active constellation/subgraph** inside the Living Knowledge Graph paired with a compact **Living Plan** (shaped by `philosophy.yaml` + `learner_profile.md`):
   - **Tailored Entry Hook:** Never defaults to generic "textbook Chapter 1" — picks the entry doorway that clicks for *this* learner (e.g., for a tinkerer starting *Jazz Theory*: *"Open a 4-chord looper and swap one note to hear tension & release first"*).
   - **Loose Pedagogical Arc & Metaphor Bridges:** 3–5 evolving milestones bridging from passions/mental models the learner already has, continuously revised by Kukai and the async reflection pass as the learner explores.
   - **Continue + 2–3 Greyed-Out Frontier Sprouts:** One tap to resume or unlock the next inviting branch.
   - **Living Learner Profile (`learner_profile.md`):** Starts with onboarding hunches and continuously self-discovers how the learner learns best from real session evidence.

### B. The Living Knowledge Graph (Underlying Structure & Constellation View)
1. **Lit Nodes (Explored Territory):** Every topic deeply explored or **Learning Artifact** built becomes a glowing node in the learner's map, grouped visually by its Learning Stream. Tapping any lit node opens the artifact or lets the learner jump right back in ("Continue from here").
2. **Greyed-Out Frontier Sprouts (Dynamic Fog-of-War):** Whenever a learner finishes exploring a topic or building an artifact, the companion dynamically spawns **2–4 greyed-out / softly silhouetted follow-up nodes** branching off it — framed as intriguing questions or mini-project hooks, not syllabus chapters:
   - *Example (Kid — Space Games stream):* After building **Space Dodger**, 3 greyed-out sprouts appear:
     - 🔒 *"What if planets had real gravity that bends your ship?"* (Physics / Orbits)
     - 🔒 *"How do real rockets steer with no air to push against?"* (Newton's 3rd Law)
     - 🔒 *"Add a boss wave with a pattern you invent"* (Game Design / State Machines)
3. **Cross-Stream "Bridge" Sprouts (Visualizing Bruner's Spiral):** Because the underlying data structure is a **graph** (not isolated folders or a strict tree), the async reflection agent periodically sprouts a glowing **Bridge Node** connecting *two* different Learning Streams explored weeks apart (e.g., *Jazz Theory* + *Physics* → 🔒 *"Standing Waves & Why Octaves Sound Consonant"*, or *Space Dodger* + *Music Beat Maker* → 🔒 *"Orbital Resonance"*).
4. **Stealthy Guide / Self Nudge Integration:** When generating the 2–4 frontier sprouts, the agent blends **~70% pure learner-curiosity extensions** with **~30% Guide/Self Nudge Seeds** — preserving 100% intrinsic motivation.
5. **Anti-Clutter & Calm Design (No Todo-List Guilt):**
   - Unexplored frontier sprouts never turn red, never expire with penalties, and softly cycle/prune if ignored for weeks (keeping ~2–3 active sprouts per recent leaf).
   - Guides (parents, mentors, or self) can view the same graph in the Web Studio with an optional ZPD depth overlay (*Touched → Explored → Built With → Can Explain*).

---

## 6. Parent Interface Strategy: Messaging + Lightweight Web Studio

Should the parent get a Telegram bot, an email digest, or their own app?

**Recommendation: Don't build a heavy separate Parent Mobile App. Combine two lightweight surfaces:**

1. **Primary Daily Surface: Messaging Bot (Telegram first, pluggable for WhatsApp/Signal/Email)**
   - *Why:* Zero friction. Parents already live in messaging apps.
   - *What it handles:*
     - Receiving the **Weekly / Daily Dinner-Table Digest** (short, joyful, actionable).
     - Sending **Nudge Seeds** in 5 seconds (*"Seed: he's curious about volcanoes right now"*).
     - Quick **status & controls** (*"/pause"*, *"/extend 15m"*, *"/what did he build today?"*).
     - One-tap **approvals** (e.g., approving a shareable link or a new Peer Friend handshake).
     - **Email Digest** as an optional fallback for parents who prefer a Sunday morning summary over chat pings.

2. **Secondary Config Surface: Parent Web Studio (`/parent` route on the same server)**
   - *Why:* Editing YAML/Markdown or reviewing a full visual learning map in Telegram is clunky.
   - *What it handles:*
     - Initial onboarding wizard & Pedagogy Preset / Dial tuning (`philosophy.yaml`).
     - Reading & editing `MEMORY.md`, `learning_map.md`, and `journal.md`.
     - Full transcript search / audit log & token/cost meter.
     - Managing Peer Links and shared creations (`~/public/`).

---

## 7. Core Technical & Pedagogical Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                        CHILD SURFACE (PWA / Tablet)                  │
│   [ Push-to-Talk Voice ]  +  [ Live GenUI Canvas ]  +  [ Workshop ]  │
└───────────────────────────────────┬──────────────────────────────────┘
                                    │ HTTPS / SSE / WebSocket
┌───────────────────────────────────▼──────────────────────────────────┐
│              SERVER-AUTHORITATIVE CORE (Bun / TypeScript)            │
│  • Auth (Child Token vs Parent Token)  • Hard Time/Rhythm/Cost Caps  │
│  • Safety & Content Gate               • Canvas Event Bus            │
│  • Public Share Server (/slug/)        • Peer Remix Importer         │
└──────────┬───────────────────────────────────────────────┬───────────┘
           │                                               │
┌──────────▼───────────────────────┐     ┌─────────────────▼───────────┐
│   AGENT RUNNER (`runner.ts`)     │     │   PARENT LOOP               │
│   v1: Antigravity (`agy`) on     │     │   • Telegram Bot            │
│       persistent `boxd` VM       │     │   • Email Digest            │
│   (thin seam for future runners) │     │   • /parent Web Studio      │
│                                  │     │                             │
│   State (Plain Files):           │     │   Writes:                   │
│   • philosophy.yaml (pedagogy)   │     │   • philosophy.yaml         │
│   • nudge_seeds.md (parent)      │     │   • nudge_seeds.md          │
│   • MEMORY.md (child profile)    │     │   • approvals / limits      │
│   • learning_map.md (ZPD/spiral) │     └─────────────────────────────┘
│   • knowledge_graph.json (atlas) │
│   • journal.md (dated log)       │
└──────────────────────────────────┘
```

### Key Architectural Principles
1. **Opinionated `boxd` + `agy` Foundation:** `boxd` provides two isolated automatic-HTTPS domains (`api` + `share`), persistent Linux disk, domain-scoped secrets, checkpoints/forks, and `auto-hibernate`. `agy` provides Gemini 4 Neon, built-in Nano Banana image gen, and full coding/filesystem tools. No Docker/TLS/multi-SDK sprawl in v1.
2. **Server-Authoritative Rules, Agent-Driven Creativity:** The LLM handles warmth, Socratic dialogue, and building HTML/JS artifacts — *never* real-world authority (time limits, quiet hours, share permissions, spending caps live in server code).
3. **Plain-Text State:** `philosophy.yaml`, `MEMORY.md`, `learning_map.md`, `knowledge_graph.json`, `journal.md`, and `nudge_seeds.md` are human-readable files. Parents and agents can inspect, version-control, and edit them effortlessly.
4. **Two-Speed Execution:** Fast spoken acknowledgment + live `canvas status` updates while heavier GenUI builds run, plus an **async between-session reflection job** that updates `knowledge_graph.json` and drafts the parent digest without slowing down live turns.
5. **Zero-Leak Public Sandbox:** Everything in `~/public/<slug>/` is strictly static, self-contained HTML/CSS/JS/images served on its own origin (`share.<vm>.boxd.sh`), with zero access to `~/agent-state/` or APIs.

### How `boxd` Forking & Snapshots Fit In
*(Note: `boxd` forks and snapshots are fenced to a single org — they do not cross accounts.)*
- **Open-source self-hosters (other orgs):** Boot a fresh `boxd` VM (~2s) + run the Kukai setup script (~60–90s).
- **Multi-kid households (same org):** Set up once → `boxd snapshots save kukai-base` → spin up a sibling's isolated VM in ~2s.
- **Dev & safe upgrades:** `boxd machine checkpoint save` or `boxd machine fork` to test changes against a live clone without risking the child's active companion.
- **Optional Future Hosted Kukai (SaaS):** Run one `kukai-cloud` org with a golden snapshot (`kukai-v1`); every new family gets `boxd machine new <id> --from-snapshot kukai-v1 --isolated` with `auto-hibernate` in ~2s. *(See [hosted-economics.md](./hosted-economics.md) for full unit economics.)*

---

## 8. Licensing, Business Model & Pricing Tiers

### Source-Available License (Personal, Family & Friends)
- **Code is public on GitHub** and free to inspect, self-host, modify, and share for **personal, family, and friends use** (non-commercial).
- **Recommended License:** **PolyForm Noncommercial 1.0.0** (clean, short, explicitly allows personal/family/educational non-commercial use while reserving commercial hosting rights) or **Functional Source License (FSL)** (Fair Source — converts to Apache 2.0 after 2 years while protecting against immediate SaaS clones).
- **Why this works:** Technical parents and homeschoolers get full freedom, privacy, and zero lock-in; we prevent third-party commercial SaaS wrappers from cloning and reselling Hosted Kukai.

### Pricing Tiers (Self-Hosted + Hosted Kukai Cloud)

| Tier | Price | Who It's For | What's Included | Est. COGS / Gross Margin |
| :--- | :---: | :--- | :--- | :--- |
| **Self-Hosted (Personal / Family & Friends)** | **Free** | Technical & AI-native parents | Full source code, 1-command & agent-deployable `boxd` + `agy` setup, your own API keys/subscriptions, full privacy. | $0 (user's own `boxd` ~$1–2/mo + own AI keys) |
| **Hosted BYOK** | **$9 / mo** *(per child)* | Parents who have a Gemini API key but want zero infra ops | Managed isolated `boxd` VM (`auto-hibernate`), automatic HTTPS app + share URLs, backups, 1-click upgrades, Telegram/email parent loop. You plug in your own API key. | COGS ~$1.10/mo → **~88% margin** |
| **Hosted Standard** *(All-In)* | **$35 / mo** *(per child)* | Non-technical parents who want 1-click magic | Everything in Hosted BYOK **plus all AI included** (Voice + Live GenUI Canvas + Image Gen + Living Knowledge Graph + Parent Digest). Includes a healthy **~30–45 min/day** rhythm allowance. | COGS ~$16–$22/mo *(routed + cached)* → **~37–54% margin** |
| **Hosted Maker** *(Power Builder)* | **$49 / mo** *(per child)* | Kids who co-build games & simulations heavily (~60 min/day) | Higher daily building & image-gen budget, priority Gemini 4 Neon routing for complex projects. | COGS ~$30–$38/mo *(with cap)* → **~25–39% margin** |
| **Family Pack** *(Add-on)* | **+$25 / mo** *(per extra sibling, or +$6/mo on BYOK)* | Multi-kid households | Dedicated isolated VM + Knowledge Graph per sibling, unified parent Telegram digest, automatic sibling Peer Remixing. | Improves margin via shared parent control plane |

*(Detailed token, voice, image, and `boxd` compute math lives in [hosted-economics.md](./hosted-economics.md).)*

---

## 9. Phased Roadmap (From Timabot → Kukai)

| Phase | Scope | Definition of Done |
| :--- | :--- | :--- |
| **Phase 0 (Now — Timabot)** | Voice + GenUI Canvas + `agy` + `~/public/` + Memory rollover for Tim. | Live and battle-tested with Tim daily. |
| **Phase 1: Pedagogy & Parent Loop** | Add `philosophy.yaml` (4 presets + dials), `learning_map.md`, `knowledge_graph.json` (Fog-of-War Frontier Sprouts), `nudge_seeds.md`, server-side rhythm/time guardrails, Telegram Parent Bot, and Weekly Dinner-Table Digest. | George uses Telegram to follow Tim's curiosity and drop nudge seeds; Tim experiences noticeably better Socratic/Constructionist balance and explores his Living Knowledge Graph. |
| **Phase 2: Public Self-Hosted Release** | Extract Tim-specific config out of code; add `/parent` onboarding & memory editor; ship 1-command `boxd` + `agy` setup script, `DEPLOY.md` / `SKILL.md`, and Noncommercial/Fair-Source license. | A technical friend (or their AI agent) deploys a fresh Kukai VM on `boxd` for their own kid in <5 minutes. |
| **Phase 3: Workshop, Peers & Remixing** | "My Workshop" artifact gallery, Living Knowledge Graph interactive UI, safe share links with optional preset reactions, parent-approved Peer Handshake, and "Remix with my tutor" across instances. | Two kids on separate family instances play and remix each other's creations safely. |
| **Phase 4: Hosted Kukai Cloud** | Launch `kukai.school` (BYOK $9/mo + Standard $35/mo + Maker $49/mo) backed by `boxd` golden snapshots (`--from-snapshot --isolated`), `auto-hibernate`, smart model routing (Hydrogen/Flash + Neon), and Stripe billing. | Non-technical parents sign up and hand an iPad/laptop QR code to their kid in under 2 minutes with healthy unit economics. |

---

## 10. Open Risks & Design Tensions

- **Prompt Drift vs. Over-Rigidity:** Too little scaffolding and the AI becomes a compliant answer-bot; too much and it feels like a nagging schoolteacher. Solution: keep scaffolding lightweight, test against the "Withholding Test," and let parents dial it.
- **Voice Latency vs. Deep Co-Building:** Real-time conversational feel matters hugely for kids; long coding turns need engaging `canvas status` feedback or a fast conversational front-end paired with an async builder.
- **Emotional Attachment / Parasocial Risk:** Following Waldorf & child-psychology best practices, the companion should clearly be an *AI workshop partner / tutor*, never claim to be a human friend, and actively encourage real-world play, family conversation, and peer sharing.

---

## 11. Naming Decision: **Kukai**

### Why **Kukai** (*KOO-kai*)
- **Historical & Pedagogical Lineage:** Named after **Kūkai** (空海, 774–835) — polymath, calligrapher, civil engineer, and educator who founded **Shugei Shuchi-in**, Japan's first school open to *every* child regardless of class or wealth, uniting arts, sciences, and practical craft.
- **Product Alignment:**
  - *Open to every child* → open-source, self-hostable ethos.
  - *Polymath artist + engineer* → Voice + Live Generative UI + Co-Building studio.
  - *Pronunciation & Feel:* Crisp, warm, 2 syllables (*KOO-kai*), easy to say for kids and parents across English, Dutch, Russian, and global languages — never babyish, never corporate.
  - **Domain:** `kukai.school` (registered)
  - **Tagline:** **Kukai** — *An open-source AI learning partner & creative studio for curious kids, guided by parents.*

### Runner-Up Candidates (Kept for Reference)
- **Mythological / Historical:** *Anansi* (West African spider-keeper of stories & webs), *Griot* (West African oral storyteller-teacher), *Taliesin* (Celtic bard of *awen*), *Gargi* (Vedic Socratic sage), *Khidr* ("The Green One" wandering guide), *Oannes* (Mesopotamian daily-rhythm sage).
- **Metaphorical:** *Trellis* (Vygotskian scaffolding), *Banyan* (connected graph-tree), *Kindling*.
- **Eliminated (taken in AI/EdTech):** *Chiron* (YC S25 AI math tutor), *Enki* (coding app), *Hypatia* (math AI), *Seshat* (Socratic AI), *Mimir* (study AI), *Awen*, *Comenius* (NL EdTech network).
