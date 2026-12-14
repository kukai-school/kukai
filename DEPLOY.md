# Deploying Kukai (`boxd` + `agy`)

This guide is written so either a **human** or an **AI coding agent** (Antigravity, Claude Code, Codex, Cursor) can spin up a fresh, private Kukai instance in ~3 minutes.

---

## Prerequisites
1. [`boxd`](https://boxd.sh) CLI installed and logged in (`boxd auth login`).
2. Antigravity connected in your `boxd` org (`boxd manage integrations connect antigravity`).
3. A **Gemini API key** (used only for Voice STT/TTS and Nano Banana 3 image generation; `agy` stays on your Antigravity subscription).

---

## Step 1: Create the VM & Expose Isolated HTTPS Origins

Pick a machine name (e.g. `kukai-maya` or `kukai-me`):

```bash
VM=kukai-maya
boxd machine new "$VM" --vcpu 2 --memory 8G --auto-hibernate-timeout=900
boxd machine proxy "$VM" api 8787
boxd machine proxy "$VM" share 8788
```

This gives you two isolated automatic-HTTPS origins:
- **App & API:** `https://api.<VM>.boxd.sh`
- **Public Share (for creations):** `https://share.<VM>.boxd.sh`

---

## Step 2: Set Secrets & Per-Instance Env Vars

`boxd env` is shared across all VMs in your account — ideal for `GEMINI_API_KEY`, while per-instance tokens and share URL belong in a `chmod 600 ~/agent-state/.env` file on each VM so multiple family instances never collide.

1. Set `GEMINI_API_KEY` once for your `boxd` account (skip if already set):
```bash
boxd env set GEMINI_API_KEY --secret --scope private <<< "<YOUR_GEMINI_API_KEY>"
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

## Step 3: Clone Kukai & Create `~/agent-state/config.json`

```bash
boxd machine exec "$VM" -- bash -lc '
  git clone https://github.com/kukai-school/kukai.git ~/kukai
  mkdir -p ~/agent-state/memory ~/public
'
```

Upload your family or solo config (edit `agent/config.example.json` first):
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

## Step 5: Preload Philosophy, Learner Profile & 2–3 Starter Learning Streams *(Recommended)*

Before handing Kukai to the learner, seed their initial Atlas so Day 1 never feels like a blank page:
1. Pick a preset from `presets/` (`constructionist`, `montessori`, `waldorf`, `socratic`, `feynman`, `mastery`) and copy it to `~/agent-state/philosophy.yaml`.
2. Write a short `~/agent-state/learner_profile.md` (preferred entry points, passions/metaphor anchors, pacing).
3. Preload 2–3 starter **Learning Streams** with tailored Living Plans and 2–3 greyed-out Frontier Sprouts in `~/agent-state/knowledge_graph.json` (or via the `stream` CLI).

---

## Step 6: Optional Custom Domains (e.g. `kukai.yourdomain.dev` + `play.yourdomain.dev`)

Keep the Studio app and public shareable creations on **two separate origins** so learner-built JS can never touch Studio tokens:
- Bind `kukai.yourdomain.dev` → port `8787` (`boxd machine domain add "$VM" kukai.yourdomain.dev --port 8787`)
- Bind `play.yourdomain.dev` → port `8788` (`boxd machine domain add "$VM" play.yourdomain.dev --port 8788`)
- Set `KUKAI_SHARE_URL=https://play.yourdomain.dev` (and in `~/agent-state/config.json`).

---

## Step 7: Open on Any Device (Laptop, iPad, iPhone, Android, Omarchy)

1. Open your Studio URL (`https://api.<VM>.boxd.sh` or custom domain) in Safari/Chrome.
2. Paste `LEARNER_TOKEN` on the learner's device (or `GUARDIAN_TOKEN` on the guide's device).
3. Install as a standalone app:
   - **iOS / iPadOS / Android:** Share → *Add to Home Screen*
   - **Omarchy / Linux:** `omarchy-webapp-install "Kukai" "https://<your-studio-url>" "https://<your-studio-url>/logo.svg"`
   - **macOS:** Safari → *File → Add to Dock* (or pin in your Menu Bar with MenubarX)
4. Click **Guide** in the top bar (when logged in with `GUARDIAN_TOKEN`) to tune voice, philosophy, learner profile, and Nudge Seeds.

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
