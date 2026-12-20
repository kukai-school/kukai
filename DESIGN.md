# Kūkai Design System (`DESIGN.md`) — Bauhaus Workshop (Light & Dark)

> **Aesthetic North Star:** *Tactile, playful, geometric craft* — **MIT Lifelong Kindergarten** meets **Swiss / Bauhaus & Teenage Engineering**.
> Calm enough for deep study, joyful enough for a 10-year-old building games, and crisp enough for an adult exploring jazz harmony or physics.

---

## 1. Brand Mark (`agent/logo.svg`)
A modular geometric **"K"** formed from 3 interlocking Bauhaus shapes + a coral spark dot:
- **Vertical stem:** Deep Charcoal (`#18181B` in Light / `#F4F4F0` in Dark)
- **Upper diagonal arm:** Cobalt Blue (`#2563EB` / `#3B82F6`)
- **Lower wedge / block:** Marigold Yellow (`#EAB308` / `#FACC15`)
- **Curiosity spark dot:** Coral Red (`#EF4444` / `#F87171`)

Works cleanly from `16px` favicon up to `512px` PWA icon.

---

## 2. Color Tokens (Light & Dark)

Kūkai defaults to the device's `prefers-color-scheme` and provides a 1-click **☀ / ☾** toggle persisted in `localStorage`.

| Token | Light Mode (Day Workbench) | Dark Mode (Night Workbench) | Role |
| :--- | :---: | :---: | :--- |
| `--bg` | `#F6F6F3` | `#111114` | Primary studio background (warm paper / matte graphite) |
| `--surface` | `#FFFFFF` | `#19191E` | Cards, headers, drawers, composer |
| `--surface-2` | `#EFEFE9` | `#222229` | Secondary controls, inputs, subtle fills |
| `--stage-bg` | `#ECECE5` | `#0B0B0E` | Left stage backdrop behind Canvas / Atlas / Workshop |
| `--border` | `#DCDCD3` | `#2E2E38` | Crisp `1px` hairline structural dividers |
| `--text` | `#18181B` | `#F4F4F0` | Primary ink / warm chalk text |
| `--muted` | `#63636B` | `#9494A3` | Metadata, hints, frontier teasers |
| `--accent` | `#2563EB` | `#3B82F6` | Primary CTA, active tab, Voice Orb |
| `--accent-ink` | `#FFFFFF` | `#FFFFFF` | Text/icons on `--accent` |
| `--accent-soft` | `rgba(37, 99, 235, 0.10)` | `rgba(59, 130, 246, 0.16)` | Lit node chips, active highlights |
| `--stream-cobalt` | `#2563EB` | `#3B82F6` | Stream Track 1 |
| `--stream-mint` | `#10B981` | `#34D399` | Stream Track 2 / Ready status |
| `--stream-marigold` | `#EAB308` | `#FACC15` | Stream Track 3 / Discovery highlight |
| `--stream-coral` | `#EF4444` | `#F87171` | Cross-Stream Bridges, Stop/Recording state |
| `--stream-violet` | `#8B5CF6` | `#A78BFA` | Stream Track 4 |
| `--frontier-bg` | `#FAFAF7` | `#15151A` | Greyed-out Fog-of-War Frontier Sprouts |
| `--frontier-border` | `#BDBDB2` | `#3D3D4A` | Dashed border for unexplored sprouts |

---

## 3. Typography & Geometry

- **Primary Sans:** `"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`
- **Monospace (Code / Math / Metrics):** `"JetBrains Mono", ui-monospace, monospace`
- **Border Radius:** `10px` for cards & inputs, `8px` for buttons, `999px` for pills & Voice Orb.
- **Borders & Shadows:** Prefer crisp `1px solid var(--border)` hairlines over heavy drop shadows.
- **Touch Targets:** Minimum `40–44px` height for primary mobile/iPad controls (Mic / Voice Orb, Send, tabs).

---

## 4. Voice & Interaction States

| State | Visual Cue |
| :--- | :--- |
| **Ready / Idle** | Mint dot pill (`Ready`), solid Cobalt Voice Orb |
| **Listening** | Coral Voice Orb with calm radial breathing pulse (`Listening...`) |
| **Thinking / Building** | Cobalt status pill with live step / `canvas status` text + mid-turn `say` narration |
| **Speaking** | Warm Marigold/Cobalt pill (`Speaking...`) |

---

## 5. Learning Streams & Atlas Visual Language

- **Stream Cards:** Crisp surface cards with a bold `3px` top accent bar in their Bauhaus track color (Cobalt, Mint, Marigold, Violet).
- **Lit Nodes:** Soft tinted pills (`✦ Title`) — clickable to revisit or launch the attached artifact.
- **Fog-of-War Frontier Sprouts:** Dashed border (`1px dashed var(--frontier-border)`), muted ink (`🔒 Question / Idea`) — inviting, zero urgency, turns solid on hover.
- **Cross-Stream Bridges:** Rendered in **Coral** (`--stream-coral`) connecting nodes across two different Learning Streams.

---

## 6. GenUI Canvas Widget Guidelines (For Kūkai's Own Output)

Whenever Kūkai generates an interactive HTML widget, diagram, simulation, or Concept Card for the Canvas:
- Match the **Bauhaus Workshop** ethos: clean geometric layout, generous whitespace, high-contrast typography, crisp `1px` borders, and tactile sliders/buttons.
- Prefer **responsive layouts** that work on both iPad and desktop without horizontal scroll.
- Use the Bauhaus accent palette (`#2563EB`, `#10B981`, `#EAB308`, `#EF4444`) sparingly and purposefully to encode meaning (forces, variables, chord tones, states).
- Support `prefers-color-scheme` (or clean high-contrast dark canvas for space/physics simulations).
- **Live Canvas State Bridge (`kukai:state`):** Interactive simulations, toys, and games should report their current state to the Studio parent window whenever parameters or game state change so Kūkai sees what the learner just tried:
  ```js
  window.parent.postMessage({ type: "kukai:state", state: { gravity: 9.8, speed: 0.4, status: "crashed" } }, "*");
  ```

---

## 7. Calm-Tech Anti-Patterns (Never Build These)

- **No addictive streaks, XP counters, loot boxes, or countdown timers.**
- **No red notification badges** or guilt-inducing "unfinished" counters on Frontier Sprouts.
- **No walls of text** in the voice/chat column — put rich visual detail on the Canvas.
