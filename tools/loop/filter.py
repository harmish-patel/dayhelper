#!/usr/bin/env -S python3 -I
"""Turns `claude -p --output-format stream-json --verbose` into readable lines for the loop.

Reads JSON lines on stdin; prints one line per assistant message part (text, or which tool it
called) and, at the end, the final result text and cost. The last line of the final result is
where loop.sh looks for its `LOOP:` marker.
"""
import json, sys, time

def say(s):
    print(f"{time.strftime('%H:%M:%S')}  {s}", flush=True)

for line in sys.stdin:
    try:
        o = json.loads(line)
    except ValueError:
        say("RAW " + line.rstrip()[:200]); continue
    t = o.get("type")
    # Subagent (qa etc.) messages carry parent_tool_use_id; their detail belongs in the
    # subagent log pane, so this pane shows only the main agent.
    if o.get("parent_tool_use_id"):
        continue
    if t == "assistant":
        for b in o.get("message", {}).get("content", []):
            if b.get("type") == "text" and b["text"].strip():
                say("says: " + " ".join(b["text"].split())[:300])
            elif b.get("type") == "tool_use":
                i = b.get("input", {})
                what = i.get("description") or i.get("command") or i.get("file_path") or i.get("prompt") or ""
                say(f"{b.get('name')}: " + " ".join(str(what).split())[:200])
    elif t == "result":
        say(f"finished ({o.get('subtype')}, ${o.get('total_cost_usd', 0):.2f}, {o.get('duration_ms', 0) // 60000} min)")
        print(o.get("result", ""), flush=True)
    elif t == "system" and o.get("subtype") == "task_notification":
        say("subagent finished")
    elif t == "system" and o.get("subtype") not in ("init", None, "task_started", "task_progress"):
        say("system: " + str(o.get("subtype")))
