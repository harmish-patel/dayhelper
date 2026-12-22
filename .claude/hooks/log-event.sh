#!/bin/bash
# Appends one JSON line per agent-team event to $CLAUDE_PROJECT_DIR/.agent-logs/events.jsonl.
# Wired in ../settings.json for SubagentStart, SubagentStop, PostToolUse and PostToolUseFailure.
# Logs only the four role agents and the main session's Agent calls that start one; everything else
# exits without writing. Records what was done (a role's final handback in full, up to 6000 characters), never tool output, so secrets in output stay out.
set -euo pipefail
dir="${CLAUDE_PROJECT_DIR:-$(pwd)}/.agent-logs"
mkdir -p "$dir"
jq -c '
  def role: IN("product-owner", "mobile-dev", "reviewer", "qa");
  def cut(n): if type == "string" then .[0:n] else . end;
  def spawn: .tool_name == "Agent" and ((.tool_input.subagent_type // "") | role);
  select(((.agent_type // "") | role) or spawn)
  | {
      ts: (now | todate),
      event: .hook_event_name,
      agent_id: (.agent_id // (if spawn then .tool_response.agentId else null end)),
      agent: (.agent_type // "main"),
      tool: .tool_name,
      issue: (if spawn then ((.tool_input.prompt // "") | capture("#(?<n>[0-9]+)").n? // null | tonumber? ) else null end),
      role: (if spawn then .tool_input.subagent_type else null end),
      did: (
        if .tool_name == null then null
        elif .tool_name == "SubagentHandback" then (.tool_input.message // (.tool_input | tostring)) | cut(6000)
        elif .tool_name == "Bash" then .tool_input.command | cut(300)
        elif (.tool_input.file_path? // null) != null then .tool_input.file_path
        elif .tool_name == "Agent" then .tool_input.prompt | cut(200)
        else (.tool_input | tostring | cut(200)) end),
      error: (if .hook_event_name == "PostToolUseFailure" then ((.error // .tool_response // "failed") | tostring | cut(200)) else null end),
      ms: .duration_ms,
      transcript: .agent_transcript_path
    }
  | with_entries(select(.value != null))
' >> "$dir/events.jsonl"
