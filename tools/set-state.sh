#!/usr/bin/env bash
# Sets a story's state/* label and moves its card to the matching board lane, in one step.
# The board's lanes are a field on the card, not labels, so changing only one leaves them out of step.
#
# Usage: tools/set-state.sh <issue> <state>
# States: proposed ready in-progress in-review needs-user blocked closed
# `closed` expects the issue to be closed already (merging does that); it only tidies up.
#
# Needs gh, signed in with the `project` permission. Safe to run again.
set -euo pipefail

REPO="harmish-patel/dayhelper"
OWNER="harmish-patel"
BOARD=2

usage() {
  echo "usage: $0 <issue> <proposed|ready|in-progress|in-review|needs-user|blocked|closed>" >&2
  exit 2
}

[ $# -eq 2 ] || usage
issue="$1"
state="$2"
[[ "$issue" =~ ^[0-9]+$ ]] || usage

case "$state" in
  proposed) lane="Proposed" ;;
  ready | in-progress | in-review | needs-user) lane="Open" ;;
  blocked) lane="Blocked" ;;
  closed) lane="Closed" ;;
  *) usage ;;
esac

info="$(gh issue view "$issue" -R "$REPO" --json state,url,labels \
  --jq '[.state, .url, ([.labels[].name | select(startswith("state/"))] | join(","))] | join("|")')"
IFS='|' read -r is url current <<<"$info"

if [ "$state" = closed ] && [ "$is" != CLOSED ]; then
  echo "#$issue is still open. Merge its pull request or close it first." >&2
  exit 1
fi
if [ "$state" != closed ] && [ "$is" = CLOSED ]; then
  echo "#$issue is closed. Reopen it first." >&2
  exit 1
fi

# Board first: if this fails, the label still shows the old state and the script can be run again.
project="$(gh project view "$BOARD" --owner "$OWNER" --format json --jq .id)"
ids="$(gh project field-list "$BOARD" --owner "$OWNER" --format json \
  --jq ".fields[] | select(.name == \"Status\") | .id + \"|\" + (.options[] | select(.name == \"$lane\") | .id)")"
[ -n "$ids" ] || { echo "The board has no lane called $lane." >&2; exit 1; }
item="$(gh project item-add "$BOARD" --owner "$OWNER" --url "$url" --format json --jq .id)"
gh project item-edit --project-id "$project" --id "$item" \
  --field-id "${ids%%|*}" --single-select-option-id "${ids##*|}" >/dev/null

args=()
[ "$state" = closed ] || args+=(--add-label "state/$state")
IFS=',' read -ra old <<<"$current"
for label in ${old[@]+"${old[@]}"}; do
  [ "$label" = "state/$state" ] || args+=(--remove-label "$label")
done
if [ ${#args[@]} -gt 0 ]; then
  gh issue edit "$issue" -R "$REPO" "${args[@]}" >/dev/null
fi

echo "#$issue: $state (lane: $lane)"
