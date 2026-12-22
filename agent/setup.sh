#!/usr/bin/env bash
# Idempotent setup for Kūkai on a boxd VM.
set -euo pipefail
source /etc/profile.d/boxd-env.sh 2>/dev/null || true

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO="${KUKAI_REPO:-$(cd "$SCRIPT_DIR/.." && pwd)}"
AGENT="$REPO/agent"
STATE="${KUKAI_STATE_DIR:-$HOME/agent-state}"
SERVICE="${KUKAI_SERVICE:-kukai}"

step() { printf '\n== %s\n' "$*"; }

step "tools & directories"
export PATH="$(npm prefix -g 2>/dev/null)/bin:$HOME/.local/bin:$HOME/.bun/bin:/usr/local/bin:$PATH"
if ! command -v bun >/dev/null 2>&1; then
	echo "bun not found — installing..."
	curl -fsSL https://bun.sh/install | bash
	export PATH="$HOME/.bun/bin:$PATH"
fi
missing=()
for t in bun jq agy git curl; do
	command -v "$t" >/dev/null 2>&1 || missing+=("$t")
done
if [ "${#missing[@]}" -gt 0 ]; then
	echo "ERROR: missing required tools: ${missing[*]}" >&2
	exit 1
fi
mkdir -p "$HOME/.local/bin" "$STATE/memory" "$STATE/media" "$STATE/canvas" "$STATE/streams" "$STATE/tools" "$HOME/public"
for f in canvas imagine media say shot builder stream recall reload kukai; do
	[ -f "$AGENT/$f" ] && install -m 755 "$AGENT/$f" "$HOME/.local/bin/$f"
done
install -m 755 "$AGENT/run.sh" "$HOME/.local/bin/kukai-server"

if [ -f "$AGENT/ui/package.json" ]; then
	step "building Studio UI"
	(
		set -e
		cd "$AGENT/ui"
		[ -x node_modules/.bin/vite ] && [ -x node_modules/.bin/tsc ] || rm -rf node_modules
		bun install --frozen-lockfile --network-concurrency 8 >/dev/null 2>&1 || bun install --network-concurrency 8
		bun run build
	)
fi

step "git config & pre-commit hook"
if git -C "$REPO" rev-parse --git-dir >/dev/null 2>&1; then
	git -C "$REPO" config core.hooksPath agent/hooks
fi

step "systemd service ($SERVICE)"
sudo tee "/etc/systemd/system/${SERVICE}.service" >/dev/null <<UNIT
[Unit]
Description=Kūkai AI learning partner server (API + shareable web)
After=network-online.target
Wants=network-online.target

[Service]
User=$USER
WorkingDirectory=$REPO
Environment=KUKAI_REPO=$REPO
Environment=KUKAI_SERVICE=$SERVICE
ExecStart=$HOME/.local/bin/kukai-server
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable "$SERVICE" >/dev/null 2>&1
sudo systemctl restart "$SERVICE"
sleep 2
systemctl is-active "$SERVICE"
curl -s localhost:8787/health; echo
if git -C "$REPO" rev-parse --git-dir >/dev/null 2>&1; then
	git -C "$REPO" rev-parse HEAD > "$STATE/last-good-commit"
fi
echo "Logs: journalctl -u $SERVICE -f  ·  db: $STATE/kukai.db"
