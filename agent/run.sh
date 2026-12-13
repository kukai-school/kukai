#!/usr/bin/env bash
# Starts the Kukai server (agent/server.ts). Run by systemd.
source /etc/profile.d/boxd-env.sh 2>/dev/null || true
export PATH="$(npm prefix -g 2>/dev/null)/bin:$HOME/.local/bin:$HOME/.bun/bin:/usr/local/bin:$PATH"
REPO="${KUKAI_REPO:-$HOME/kukai}"
[ -d "$REPO" ] || REPO="$HOME/timabot"
cd "$REPO"
exec bun "$REPO/agent/server.ts"
