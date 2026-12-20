# Deploying Kūkai (`boxd` + `agy`)

This guide is written so either a **human** or an **AI coding agent** (Antigravity, Claude Code, Codex, Cursor) can set up a fresh, private Kūkai instance — for a child **or** an adult self-learner — even if the user has never used `boxd` before.

---

## Agent-Guided Setup Playbook (What to Do When Asked to Deploy Kūkai)

If you are an AI agent following a deploy prompt from `kukai.school` or the user, follow these three phases in order. Keep it warm, concise, and beginner-friendly — never dump raw walls of commands when a single guided step will do.

### Phase 1: Pre-Flight Environment Checks (Run First, Fix Anything Missing)

Run these checks silently first and summarize clearly what is ready vs. what needs a quick setup step:

1. **`boxd` CLI & Account (`https://boxd.sh`):**
   - Run `command -v boxd`. If missing, briefly explain that `boxd` hosts your private cloud Linux VM (automatic HTTPS + cold hibernation when idle so you only pay while it's used), then install it:
     ```bash
     curl -fsSL https://boxd.sh/downloads/install.sh | sh
     ```
   - Run `boxd auth`. If not logged in, walk them through `boxd auth login` (which creates a new `boxd` account or signs in via browser).
2. **Active `boxd` Org:**
   - Read the active org from `boxd auth`.
   - If the user belongs to **multiple orgs**, confirm **which org** should host and bill this Kūkai VM (and switch with `boxd auth switch <org>` if they pick a different one).
3. **Antigravity (`agy`) Integration:**
   - Run `boxd manage integrations`.
   - Verify `antigravity` is **`connected`** in the active org. Explain briefly that Kūkai's reasoning, Socratic dialogue, and co-building run on `agy` using their Google / Antigravity login (no separate LLM API billing needed).
   - If it is not connected, walk them through:
     ```bash
     boxd manage integrations connect antigravity
     ```
4. **`GEMINI_API_KEY` for Voice & Images *(Never Paste Secrets Into Chat!)*:**
   - Run `boxd env list --json` and verify `GEMINI_API_KEY` exists with scope **`private`** or **`all`** (in a named/team org, `shared` does **NOT** reach private VMs!).
   - Explain that `GEMINI_API_KEY` is only used for Voice STT/TTS and Nano Banana 3 image generation (grab one at `https://aistudio.google.com/apikey`).
   - **Never ask the user to paste the API key into chat.** Give them the exact command to run in their own terminal (it prompts securely without echoing):
     - In a named/team org:
       ```bash
       boxd env set GEMINI_API_KEY --secret --scope private --domains generativelanguage.googleapis.com
       ```
     - In a personal-only account:
       ```bash
       boxd env set GEMINI_API_KEY --secret --domains generativelanguage.googleapis.com
       ```
   - If it already exists only under `shared`, tell them to run:
     ```bash
     boxd env scope GEMINI_API_KEY private --from shared
     ```
   - Wait for them to confirm (or opt to skip voice/images for now), then re-check `boxd env list --json`.

### Phase 2: Warm, Short Setup Interview (2–3 Conversational Beats — Not a Giant Form)

Ask naturally across 2–3 short turns so it feels effortless for both **adult self-learners** and **parents/mentors setting up for a kid**:

1. **Who is this Kūkai for?**
   - Yourself (independent adult learner, `role: "self"`) or a child/student (`guardian` or `mentor`)?
   - Name, age *(optional)*, spoken languages, and timezone *(suggest their local timezone and confirm)*.
2. **Curiosity & how they learn best:**
   - What 2–3 subjects, crafts, or projects do they want to explore intentionally right now?
   - How do they learn best (interactive tinkering/simulations, first-principles systems, creative projects, calm storytelling) and what existing passions/metaphors click for them?
3. **Style, rhythm & devices:**
   - Recommend 1–2 fitting philosophy presets based on their answers (e.g. *Feynman First-Principles* or *Constructionist Studio* for builders and adult self-learners; *Montessori*, *Waldorf*, *Socratic*, or *Mastery*).
   - Confirm companion name & voice (default: **`Kūkai` / `Puck`**), optional daily rhythm / quiet hours (adults can leave `daily_minutes` unset/0 or set a focus rhythm), default `boxd.sh` URLs vs. custom domains, and primary devices (macOS, iPad/iPhone, Android, Omarchy/Linux).

### Phase 3: Provision, Personalize, Verify & Hand Off

1. **Provision the VM:**
   - Clone this repo locally (if not already present) and run `./agent/provision <vm-name>` (e.g. `kukai-maya` or `kukai-me`), or follow the manual commands below.
2. **Personalize (Two Options — Ask Which They Prefer):**
   - **Option A — Agent-preloaded (ready on first click):** Write `~/agent-state/config.json` (with `"onboarded": true`, `timezone`, `guardrails`, `guides`), copy/tailor `philosophy.yaml`, write `learner_profile.md` & `MEMORY.md`, and seed `knowledge_graph.json` with 2–3 tailored **Learning Streams** (each with a Living Plan and 2–3 Fog-of-War Frontier Sprouts). Then run `sudo systemctl restart kukai` on the VM so it picks up `config.json`.
   - **Option B — In-Browser Onboarding Wizard:** Leave `~/agent-state/config.json` absent so opening the Guide URL auto-launches the 3-step setup wizard (great if they want to audition TTS voices live).
3. **Verify `/health`:**
   - Confirm `curl -fsS https://api.<vm>.boxd.sh/health` returns `"ok": true`.
4. **Hand Off Clearly:**
   - Print the **Guide Studio URL** (`https://api.<vm>.boxd.sh/?token=<GUARDIAN_TOKEN>`).
   - Print the **Learner Setup URL** (`https://api.<vm>.boxd.sh/?token=<LEARNER_TOKEN>` — saves the token automatically and strips it from the address bar).
   - Give the **device install instruction** matching their device (Safari → Add to Dock / Home Screen, or `omarchy-webapp-install`).
   - Remind them to save both tokens in their password manager.

---

## Quick Path: One-Command Provisioning (`agent/provision`)

Once `boxd` is logged in, Antigravity is connected (`boxd manage integrations connect antigravity`), and `GEMINI_API_KEY` is set in `boxd env` (`--scope private` in named/team orgs), spin up a complete instance from your laptop in one command:

```bash
./agent/provision kukai-maya
```

It runs pre-flight checks (auth, active org, Antigravity integration, `GEMINI_API_KEY` presence & scope), creates the VM, writes per-instance tokens into `chmod 600 ~/agent-state/.env`, runs `setup.sh` (auto-installing `bun` if needed), binds isolated `api` (`8787`) and `share` (`8788`) HTTPS proxies, checks `/health`, and prints:
- The **Guide Onboarding URL** (`https://api.<vm>.boxd.sh/?token=<GUARDIAN_TOKEN>`) — opens the built-in 3-step setup wizard (learner, timezone/quiet hours, philosophy, voice test, and Day-1 starter Learning Streams).
- The **Learner Setup URL** (`https://api.<vm>.boxd.sh/?token=<LEARNER_TOKEN>`) — open once on the learner's device; it saves the token automatically and strips it from the URL.
- The ready-to-run **`omarchy-webapp-install`** command for Linux / Omarchy notebooks.

### Testing Models (`agent/bench`)

Compare speed, token usage, and quality across `agy` models and effort levels (for example Gemini 4 Hydrogen vs. Gemini Helium) without touching `~/agent-state/`:

```bash
./agent/bench gemini-4-hydrogen-low gemini-helium:low gemini-helium:medium
```

You can also switch the live **Main Model / Effort** and **Builder Model / Effort** anytime inside **Guide Studio**.

---

## Manual Step-by-Step Reference (~3 minutes)

### Prerequisites
1. [`boxd`](https://boxd.sh) CLI installed and logged in (`boxd auth login`).
2. Antigravity connected in your `boxd` org (`boxd manage integrations connect antigravity`).
3. A **Gemini API key** (used only for Voice STT/TTS and Nano Banana 3 image generation; `agy` stays on your Antigravity subscription).

---

## Step 1: Create the VM & Expose Isolated HTTPS Origins

Pick a machine name (e.g. `kukai-maya` or `kukai-me`):

```bash
VM=kukai-maya
boxd machine new "$VM" --vcpu 2 --memory 8G --auto-hibernate-timeout=900
boxd machine proxy add api --vm "$VM" --port 8787
boxd machine proxy add share --vm "$VM" --port 8788
```

This gives you two isolated automatic-HTTPS origins:
- **App & API:** `https://api.<VM>.boxd.sh`
- **Public Share (for creations):** `https://share.<VM>.boxd.sh`

---

## Step 2: Set Secrets & Per-Instance Env Vars

`boxd env` is shared across all VMs in your account — ideal for `GEMINI_API_KEY`, while per-instance tokens and share URL belong in a `chmod 600 ~/agent-state/.env` file on each VM so multiple family instances never collide.

1. Set `GEMINI_API_KEY` once for your `boxd` account (skip if already set):
```bash
boxd env set GEMINI_API_KEY --secret --scope private --domains generativelanguage.googleapis.com
# (prompts securely for the key; in a team/named org, --scope private is required
#  because the default scope is `shared`, which private VMs do not receive.
#  Omit --scope private if using a personal-only account.)
```

2. Generate per-instance tokens and write `~/agent-state/.env` (`chmod 600`) on `$VM`:
```bash
GUARDIAN_TOKEN=$(openssl rand -hex 24)
LEARNER_TOKEN=$(openssl rand -hex 24)
SHARE_URL="https://share.${VM}.boxd.sh"   # or https://play.yourdomain.dev if using custom domains

boxd machine exec "$VM" -- bash -lc "
  mkdir -p ~/agent-state
  umask 077
  cat > ~/agent-state/.env <<EOF
GUARDIAN_TOKEN=${GUARDIAN_TOKEN}
LEARNER_TOKEN=${LEARNER_TOKEN}
KUKAI_SHARE_URL=${SHARE_URL}
EOF
"
```

*(Save `GUARDIAN_TOKEN` and `LEARNER_TOKEN` in your password manager!)*

---

## Step 3: Clone Kūkai & Create `~/agent-state/config.json`

```bash
boxd machine exec "$VM" -- bash -lc '
  git clone https://github.com/kukai-school/kukai.git ~/kukai
  mkdir -p ~/agent-state/memory ~/public
'
```

*(Optional)* Upload your family or solo config (edit `agent/config.example.json` first). Skip uploading `config.json` if you want the 3-step In-Browser Onboarding Wizard (Step 5) to auto-open on first visit. Only upload `config.json` here if you (or your AI agent) are pre-configuring everything ahead of time:
```bash
boxd machine cp ./my-config.json "$VM:agent-state/config.json"
```

---

## Step 4: Run Setup & Verify `/health`

```bash
boxd machine exec "$VM" -- bash -lc '~/kukai/agent/setup.sh'
```

Verify from your laptop:
```bash
curl -s "https://api.${VM}.boxd.sh/health" | jq .
```

---

## Step 5: Complete the In-Browser Onboarding Wizard

Open the Guide Onboarding link (`https://api.<VM>.boxd.sh/?token=<GUARDIAN_TOKEN>`):
1. Set companion name, learner name/age/languages, timezone, daily minutes, and quiet hours.
2. Pick one of the 6 philosophy presets (`constructionist`, `montessori`, `waldorf`, `socratic`, `feynman`, `mastery`) and test/choose a voice.
3. Select 2–3 starter **Learning Streams** (plus optional custom streams and a first Nudge Seed) so Day 1 opens to an inviting Atlas with Living Plans and Frontier Sprouts.

*(If `config.json` was already preloaded in Step 3, you can still open or re-run the wizard anytime via **Guide → Onboarding Wizard**.)*

---

## Step 6: Optional Custom Domains (e.g. `kukai.yourdomain.dev` + `play.yourdomain.dev`)

Keep the Studio app and public shareable creations on **two separate origins** so learner-built JS can never touch Studio tokens:
- Bind custom domains after setting DNS records:
  - `boxd machine domain add kukai.yourdomain.dev --vm "$VM" --confirm`
  - `boxd machine domain add play.yourdomain.dev --vm "$VM" --confirm`
  - Route traffic through the machine's proxy setup (`boxd machine proxy set-port` / subdomain proxies for `8787` and `8788`).
- Set `KUKAI_SHARE_URL=https://play.yourdomain.dev` (and in `~/agent-state/config.json`).

---

## Step 7: Open on Any Device (Laptop, iPad, iPhone, Android, Omarchy)

1. Open the Learner Setup URL (`https://api.<VM>.boxd.sh/?token=<LEARNER_TOKEN>`) once on the device — it saves the token automatically and strips it from the address bar.
2. Install as a standalone app:
   - **iOS / iPadOS / Android:** Share → *Add to Home Screen*
   - **Omarchy / Linux:** `omarchy-webapp-install "Kūkai" "https://<your-studio-url>/?token=<LEARNER_TOKEN>" "https://<your-studio-url>/logo.svg"`
   - **macOS:** Safari → *File → Add to Dock* (or pin in your Menu Bar with MenubarX)
3. Press **Space** (or click the **Voice Orb**) to talk anytime — tapping **⤢** expands the Canvas fullscreen with a floating mini Voice Orb.
4. Click **Guide** in the top bar (when logged in with `GUARDIAN_TOKEN`) to tune voice, model/effort, guardrails, philosophy, learner profile, and Nudge Seeds.

---

## Updating Later

On the VM (or via `boxd machine exec "$VM" -- bash -lc 'kukai update'`):
```bash
kukai update
```
Or from a local checkout on your laptop:
```bash
DEPLOY_VM=kukai-maya ./agent/deploy
```
Because all personal state lives in `~/agent-state/` and `~/public/`, updates are always a clean `git pull --ff-only && reload` with automatic rollback if `/health` fails.
