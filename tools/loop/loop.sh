#!/usr/bin/env bash
# Works through approved stories, one fresh Claude Code session per story.
#
# Usage:  tools/loop/loop.sh [max_stories]     (default 1)
# Env:    BUDGET_USD   most a single story may cost       (default 40)
#         MODEL        model for the main session         (default: your CLI default)
#         PERMISSION   claude --permission-mode           (default: auto)
# Stop after the current story:  touch tools/loop/PAUSE
#
# Everything a session needs is on GitHub and in docs/WORKFLOW.md, so each story starts with a clean
# context. The session's last line must be one of:
#   LOOP: DONE #<n>       merged and closed; carry on
#   LOOP: NONE            nothing approved can start; stop
#   LOOP: STOP <reason>   the owner is needed; stop
# No such line (a crash, the budget) counts as STOP.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/tools/loop"
LOGS="$ROOT/.agent-logs/loop"
MAX="${1:-1}"
BUDGET_USD="${BUDGET_USD:-40}"
PERMISSION="${PERMISSION:-auto}"
[[ "$MAX" =~ ^[1-9][0-9]*$ ]] || { echo "usage: $0 [max_stories]" >&2; exit 2; }
mkdir -p "$LOGS"
cd "$ROOT" || exit 2

read -r -d '' PROMPT <<'P'
You are the main session for DayHelper. You start with no memory of earlier sessions.
1. Read docs/WORKFLOW.md and follow it exactly.
2. Find where things stand on GitHub. First, a story already in-progress or in-review: resume it. Otherwise
   the best story labelled state/ready whose "Depends on" issues are all closed, by priority, then by
   lowest number. If none can start, end with LOOP: NONE. Never start a proposed, needs-user or blocked
   story, and never take signing, uploads or store submission: those are done with the owner.
3. Take that ONE story from its current step to merged: QA plan, build, review, QA, merge, then
   tools/set-state.sh <n> closed, and update the local main. Never start a second story.
4. Run every role agent in the FOREGROUND and wait for its result: this session ends when you give
   your final answer. Decide each step from the markers on GitHub, not from an agent's summary.
5. If you reach anything under "When to stop and ask the owner", post the question on the issue, run
   tools/set-state.sh <n> needs-user, and end with LOOP: STOP and a one-line reason.
6. Your last line is exactly one of: LOOP: DONE #<n>   LOOP: NONE   LOOP: STOP <reason>
P

preflight() {
  local ok=0
  for tool in claude gh jq maestro xcrun; do
    PATH="$PATH:$HOME/.maestro/bin" command -v "$tool" >/dev/null || { echo "preflight: $tool not found"; ok=1; }
  done
  gh project view 2 --owner harmish-patel >/dev/null 2>&1 ||
    { echo "preflight: gh can't open the board (signed out, or no 'project' permission)"; ok=1; }
  [ -d node_modules ] || { echo "preflight: run npm install"; ok=1; }
  [ "$(git config core.hooksPath)" = .githooks ] || { echo "preflight: the pre-push hook is off, run npm install"; ok=1; }
  [ -z "$(git status --porcelain)" ] || { echo "preflight: there are uncommitted changes"; ok=1; }
  return $ok
}

for ((i = 1; i <= MAX; i++)); do
  if [ -e "$HERE/PAUSE" ]; then echo "PAUSE is set, stopping before story $i."; exit 0; fi
  preflight || { echo "Fix the above, then run again."; exit 2; }
  log="$LOGS/$(date +%Y%m%d-%H%M%S).log"
  echo "=== story $i of $MAX, log: $log"
  # The readable lines go to the pane and $log; the full stream is kept next to it.
  claude -p "$PROMPT" --output-format stream-json --verbose \
    --permission-mode "$PERMISSION" --max-budget-usd "$BUDGET_USD" \
    ${MODEL:+--model "$MODEL"} </dev/null 2>&1 |
    tee "$log.jsonl" | python3 -I "$HERE/filter.py" | tee "$log"

  last="$(grep -E '^LOOP: ' "$log" | tail -n 1)"
  echo "--- result: ${last:-<none>}"
  case "$last" in
    "LOOP: DONE #"*) ;;
    "LOOP: NONE") echo "Nothing approved can start."; exit 0 ;;
    *) echo "Stopping: this needs you (see $log)."; exit 1 ;;
  esac
done
echo "Finished: $MAX story limit reached."
