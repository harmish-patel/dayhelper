#!/usr/bin/env -S python3 -I
"""Live view of the agent event log, one line per event, for a tmux pane.

Usage: watch-log.py [issue] [--from-start]
  issue         only show agents started for "#<issue>" (and what they do)
  --from-start  replay the log so far before following it (default: only new events)

Reads .agent-logs/events.jsonl (written by .claude/hooks/log-event.sh). Ctrl-C to stop.
"""
import datetime, json, os, sys, textwrap, time

ROOT = os.environ.get("CLAUDE_PROJECT_DIR") or os.path.abspath(
    os.path.join(os.path.dirname(os.path.realpath(__file__)), "..", ".."))
LOG = os.path.join(ROOT, ".agent-logs", "events.jsonl")

args = [a for a in sys.argv[1:] if not a.startswith("--")]
issue = int(args[0]) if args else None
from_start = "--from-start" in sys.argv

COLORS = {"product-owner": 35, "mobile-dev": 34, "reviewer": 33, "qa": 32, "main": 37}
tty = sys.stdout.isatty()
ids = set()          # agent ids started for the chosen issue


def paint(text, code):
    return f"\033[{code}m{text}\033[0m" if tty else text


def local_time(ts):
    """The log stores UTC ("...Z"); show the machine's local time."""
    try:
        return datetime.datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone().strftime("%H:%M:%S")
    except ValueError:
        return ts[11:19]


def show(e):
    if issue is not None:
        if e.get("issue") == issue and e.get("agent_id"):
            ids.add(e["agent_id"])
        if e.get("agent_id") not in ids:
            return
    agent = e.get("agent", "?")
    event = e.get("event", "")
    what = (e.get("did") or "").replace("\n", " ")
    if event == "GuardDenied":
        what = f"✗ refused: {what}"
    elif event == "PostToolUseFailure":
        what = f"✗ failed: {what} ({e.get('error', '')})"
    elif event == "SubagentStart":
        what = "── started"
    elif event == "SubagentStop":
        what = "── stopped"
    elif event == "PostToolUse" and e.get("tool") == "Agent":
        what = f"started {e.get('role')} for #{e.get('issue')}: {what}"
    head = f"{local_time(e.get('ts', ''))}  {agent[:16]:<16}  {(e.get('tool') or event)[:16]:<16}  "
    width = os.get_terminal_size().columns if tty else 200
    code = 31 if event in ("GuardDenied", "PostToolUseFailure") else COLORS.get(agent, 37)
    # Long lines wrap under the "what" column instead of being cut at the pane width.
    body = textwrap.wrap(what, max(width - len(head), 20), break_long_words=True) or [""]
    print(paint(head + body[0], code), flush=True)
    for more in body[1:]:
        print(paint(" " * len(head) + more, code), flush=True)


print(f"Watching {LOG}" + (f" for #{issue}" if issue else "") + " (Ctrl-C to stop)", flush=True)
while not os.path.exists(LOG):
    time.sleep(1)
with open(LOG) as f:
    if not from_start:
        f.seek(0, os.SEEK_END)
    try:
        while True:
            line = f.readline()
            if not line:
                time.sleep(0.5)
                continue
            try:
                show(json.loads(line))
            except ValueError:
                pass
    except KeyboardInterrupt:
        pass
