# Deploying Kūkai (`boxd` + `agy`)

This guide is written so either a **human** or an **AI coding agent** (Antigravity, Claude Code, Codex, Cursor) can spin up a fresh, private Kūkai instance in ~3 minutes.

---

## Quick Path: One-Command Provisioning (`agent/provision`)

Once `boxd` is logged in, Antigravity is connected (`boxd manage integrations connect antigravity`), and `GEMINI_API_KEY` is set in `boxd env`, spin up a complete instance from your laptop in one command:

```bash
./agent/provision kukai-maya
```

It creates the VM, binds isolated `api` (`8787`) and `share` (`8788`) HTTPS proxies, writes per-instance tokens into `chmod 600 ~/agent-state/.env`, runs `setup.sh`, checks `/health`, and prints:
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

## Manual Step-by-Step Setup (~3 minutes)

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
