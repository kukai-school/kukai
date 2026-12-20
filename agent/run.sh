#!/usr/bin/env bash
# Starts the Kūkai server (agent/server.ts). Run by systemd.
source /etc/profile.d/boxd-env.sh 2>/dev/null || true
STATE="${KUKAI_STATE_DIR:-$HOME/agent-state}"
if [ -f "$STATE/.env" ]; then
	set -a
	source "$STATE/.env"
	set +a
fi
export PATH="$STATE/tools:$(npm prefix -g 2>/dev/null)/bin:$HOME/.local/bin:$HOME/.bun/bin:/usr/local/bin:$PATH"
REPO="${KUKAI_REPO:-$HOME/kukai}"
cd "$REPO"
exec bun "$REPO/agent/server.ts"
