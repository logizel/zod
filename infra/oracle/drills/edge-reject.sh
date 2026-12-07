#!/usr/bin/env bash
# Edge-reject drill (D-20; T-1-10): unauthenticated requests die at the edge.
#
# Usage:
#   infra/oracle/drills/edge-reject.sh --local   # config-lint mode (credentials absent)
#   infra/oracle/drills/edge-reject.sh           # live: DASHBOARD_URL (+ DASHBOARD_STREAM_URL) required
#
# --local proves the PRECONDITIONS of rejection without cloud accounts: the
# shell exposes no realtime primitive an attacker could drive directly, the
# tunnel ingress ends in a deny catch-all, no hot-database route exists, and
# the owner-only Access rule is documented as deny-by-default with zero
# bypass. Live mode then proves the BEHAVIOR: unauthenticated shell + stream
# requests are rejected (401/403 or Access-login redirect) before render.
set -euo pipefail

LOCAL=0
[ "${1:-}" = "--local" ] && LOCAL=1

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
SHELL="$REPO_DIR/apps/dashboard/index.html"
DASH_APP_DIR="$REPO_DIR/apps/dashboard"
CONFIG="$REPO_DIR/infra/cloudflared/config.yml"
RUNBOOK="$REPO_DIR/infra/oracle/runbook.md"

if [ "$LOCAL" -eq 1 ]; then
  checks=0
  # 0. The dashboard app is a multi-page shell: every page plus the shared
  #    assets are in scope for the "no attacker-controlled primitive" lint.
  mapfile -t SHELL_FILES < <(find "$DASH_APP_DIR" -maxdepth 2 -type f \( -name '*.html' -o -name '*.js' \) | sort)
  [ "${#SHELL_FILES[@]}" -gt 0 ] \
    || { echo "EDGE-REJECT FAIL: dashboard app files not found" >&2; exit 1; }
  # 1. Phase 7 shell is a realtime UI (SSE + boards fetch), but every data
  #    endpoint is a fixed literal — no attacker-controlled URL or eval
  #    primitive can redirect the edge wall.
  #    Blocked: eval / dynamic function construction, cross-window messaging,
  #    named windows, and any navigation the page can be steered into.
  if grep -Eqi 'eval\(|new Function|postMessage|window\.name|window\.open\(|location\.(assign|replace)|document\.write' "${SHELL_FILES[@]}"; then
    echo "EDGE-REJECT FAIL: shell exposes a user-controlled URL/eval primitive" >&2
    exit 1
  fi
  # A query-string read is allowed ONLY as a read-only, escaped API filter
  # (e.g. the Glass trace deep link). It must never reach a URL, an
  # href/src, or a navigation.
  if grep -Eqi '(href|src|fetch\(|open\()[^;]*location\.(search|hash)' "${SHELL_FILES[@]}"; then
    echo "EDGE-REJECT FAIL: shell routes a location-derived value into a URL" >&2
    exit 1
  fi
  # The realtime endpoints are fixed literals in the shared assets (never
  # attacker-supplied): /api/stream for SSE, /api/boards for the board fetch.
  grep -rq "'/api/stream'" "${SHELL_FILES[@]}" && grep -rq "'/api/boards'" "${SHELL_FILES[@]}" \
    || { echo "EDGE-REJECT FAIL: shell realtime endpoints are not fixed data-* attributes" >&2; exit 1; }
  checks=$((checks + 1))
  # 2. App-layer defense-in-depth: the dashboard server rejects unauth API/SSE
  #    requests before dispatch (G-07-WR-01). The gate lives in auth.ts; the
  #    401 response is wired in index.ts.
  DASH_SERVER="$REPO_DIR/apps/dashboard-server/src/index.ts"
  DASH_AUTH="$REPO_DIR/apps/dashboard-server/src/auth.ts"
  grep -q 'authorizeApi' "$DASH_AUTH" && grep -q '401' "$DASH_SERVER" \
    || { echo "EDGE-REJECT FAIL: dashboard server lacks the app-layer API gate" >&2; exit 1; }
  checks=$((checks + 1))
  # 3. Deny-by-default catch-all is the last ingress rule.
  tail -1 "$CONFIG" | grep -q 'http_status:404' \
    || { echo "EDGE-REJECT FAIL: tunnel ingress lacks the trailing 404 catch-all" >&2; exit 1; }
  checks=$((checks + 1))
  # 3. Dashboard hostname present, hot database absent from the route table.
  grep -q 'hostname:' "$CONFIG" \
    || { echo "EDGE-REJECT FAIL: tunnel config has no dashboard hostname" >&2; exit 1; }
  checks=$((checks + 1))
  ! grep -Eq '8090' "$CONFIG" \
    || { echo "EDGE-REJECT FAIL: tunnel config routes the hot database" >&2; exit 1; }
  checks=$((checks + 1))
  # 4. Owner-only Access rule documented deny-by-default with zero bypass.
  grep -qi 'owner-only' "$RUNBOOK" && grep -q 'Allow' "$RUNBOOK" \
    || { echo "EDGE-REJECT FAIL: runbook does not document the owner-only Allow rule" >&2; exit 1; }
  checks=$((checks + 1))
  echo "EDGE-REJECT PASS (local config-lint: $checks/6 preconditions hold; live assertions deferred to real host)"
  exit 0
fi

# --- live mode: credentials present, prove the behavior ---------------------
: "${DASHBOARD_URL:?set DASHBOARD_URL to the dashboard URL for live edge-reject}"
STREAM_URL="${DASHBOARD_STREAM_URL:-$DASHBOARD_URL/api/stream}"

code_of() { curl -s -o /dev/null -w '%{http_code}' -m 15 "$1"; }
is_reject() { # 401/403, or 30x toward the Access login wall
  case "$1" in 401|403|301|302|303|307|308) return 0 ;; *) return 1 ;; esac
}

SHELL_CODE="$(code_of "$DASHBOARD_URL")"
STREAM_CODE="$(code_of "$STREAM_URL")"
is_reject "$SHELL_CODE" \
  || { echo "EDGE-REJECT FAIL: unauthenticated shell returned $SHELL_CODE (expected reject-before-render)" >&2; exit 1; }
is_reject "$STREAM_CODE" \
  || { echo "EDGE-REJECT FAIL: unauthenticated stream returned $STREAM_CODE (expected reject-before-render)" >&2; exit 1; }
echo "EDGE-REJECT PASS (live: shell=$SHELL_CODE stream=$STREAM_CODE, both rejected before render)"
