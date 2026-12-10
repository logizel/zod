#!/bin/bash
# supervise.sh <name> <logfile> <command...>
# Restart-loop supervisor for the Altare sandbox (no systemd there).
# Runs the command forever, appending stdout/stderr to <logfile>,
# rotating the log at ~20MB, restarting 5s after any exit.
set -u

name="${1:?supervise.sh: name required}"
log="${2:?supervise.sh: logfile required}"
shift 2
[ "$#" -ge 1 ] || { echo "supervise.sh: command required" >&2; exit 2; }

mkdir -p "$(dirname "$log")"

while true; do
  if [ -f "$log" ] && [ "$(stat -c%s "$log")" -gt 20971520 ]; then
    mv "$log" "$log.1"
  fi
  printf '\n[supervise:%s] starting %s: %s\n' "$name" "$(date -Is)" "$*" >>"$log"
  "$@" >>"$log" 2>&1
  rc=$?
  printf '[supervise:%s] exited rc=%s %s; restart in 5s\n' "$name" "$rc" "$(date -Is)" >>"$log"
  sleep 5
done
