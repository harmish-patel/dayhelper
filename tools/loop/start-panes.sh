#!/usr/bin/env bash
# Opens the loop in tmux: one pane for the main session, one below it for what each agent does.
#
# Usage:  tools/loop/start-panes.sh [max_stories]     (default 1), from inside tmux
set -euo pipefail

[ -n "${TMUX:-}" ] || { echo "start-panes: run this inside tmux" >&2; exit 1; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
N="${1:-1}"
[[ "$N" =~ ^[1-9][0-9]*$ ]] || { echo "usage: $0 [max_stories]" >&2; exit 2; }

# -d keeps the focus where it is; -P -F prints the new pane's id.
loop=$(tmux split-window -d -h -c "$ROOT" -P -F '#{pane_id}' \
  "tools/loop/loop.sh $N; echo; echo 'loop ended, press Enter to close'; read")
tmux split-window -d -v -t "$loop" -c "$ROOT" "python3 -I tools/loop/watch-log.py; read"
echo "loop running in pane $loop, agent log below it"
