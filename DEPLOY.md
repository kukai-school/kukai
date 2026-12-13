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

## Step 2: Set Secrets & Env Vars (Never Put Secrets in Files)

Generate two random tokens (a `GUARDIAN_TOKEN` / `PARENT_TOKEN` for guide/admin access, and a `LEARNER_TOKEN` for the learner's devices):

```bash
GUARDIAN_TOKEN=$(openssl rand -hex 24)
LEARNER_TOKEN=$(openssl rand -hex 24)

boxd env set GUARDIAN_TOKEN --secret --scope private <<< "$GUARDIAN_TOKEN"
boxd env set LEARNER_TOKEN --secret --scope private <<< "$LEARNER_TOKEN"
boxd env set GEMINI_API_KEY --secret --scope private <<< "<YOUR_GEMINI_API_KEY>"
boxd env set KUKAI_SHARE_URL "https://share.${VM}.boxd.sh" --scope private
```

*(Save `GUARDIAN_TOKEN` and `LEARNER_TOKEN` in your password manager!)*

---

## Step 3: Clone Kukai & Create `~/agent-state/config.json`

```bash
boxd machine exec "$VM" -- bash -lc '
  git clone https://github.com/<owner>/kukai.git ~/kukai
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

## Step 5: Open on Any Device (Laptop, iPad, iPhone, Android)

1. Open `https://api.<VM>.boxd.sh` in Safari/Chrome.
2. Paste `LEARNER_TOKEN` on the learner's device (or `GUARDIAN_TOKEN` on the guide's device).
3. On iOS/iPadOS/Android: tap **Share → Add to Home Screen** to install Kukai as a full-screen PWA.
4. Click **Guide** in the top bar (when logged in with `GUARDIAN_TOKEN`) to choose a **Learning Philosophy Preset** and drop your first **Nudge Seeds**.

---

## Updating Later

From your laptop:
```bash
DEPLOY_VM=kukai-maya ./agent/deploy
```
Because all personal state lives in `~/agent-state/` and `~/public/`, updates are always a clean `git pull --ff-only && reload` with automatic rollback if `/health` fails.

---

## Migrating an Existing `timabot-1` Instance to Kukai

`kukai` is 100% backwards-compatible with `timabot-1`'s existing env vars (`TIMABOT_*`, `GEORGE_TOKEN`, `TIM_TOKEN`) and `~/agent-state/`. Once you push this repo to GitHub:
1. On `timabot-1`: `cd ~/timabot && git remote set-url origin <kukai-repo-url> && git fetch origin && git reset --hard origin/main` (or clone into `~/kukai` and run `KUKAI_SERVICE=timabot ~/kukai/agent/setup.sh`).
2. Run `reload --now` and verify `/health`.
