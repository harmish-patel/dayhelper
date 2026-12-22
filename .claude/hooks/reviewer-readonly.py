#!/usr/bin/env -S python3 -I
"""Keeps the reviewer agent read-only. Runs before every Bash command (see ../settings.json).

Only the `reviewer` agent is checked; everyone else passes straight through. Every command in a
chain or pipeline must be on the lists below. Redirection, command substitution and background
jobs are refused outside single quotes, so a review passed as --body '...' may contain anything.
This catches slips by a cooperative agent. It is not a sandbox.
"""
import datetime, json, os, re, sys

PLAIN = {"cd", "head", "tail", "wc", "grep", "cat", "ls", "jq", "nl", "true", "echo", "cut", "tr", "sort", "uniq"}
GH = {("issue", "view"), ("issue", "list"), ("pr", "view"), ("pr", "diff"), ("pr", "list"),
      ("pr", "checks"), ("pr", "comment")}
GIT = {"fetch", "log", "show", "diff", "status", "blame", "ls-tree", "ls-files", "rev-parse", "grep"}
ALLOWED = ("gh issue view|list, gh pr view|diff|list|checks|comment, git " + "|".join(sorted(GIT)) +
           ", and " + ", ".join(sorted(PLAIN)))


class Refused(Exception):
    pass


def split(cmd):
    """The commands in `cmd`, each as a list of words. Raises Refused on anything that could write."""
    commands, words, word, quote, i = [], [], None, "", 0
    while i < len(cmd):
        c = cmd[i]
        if quote == "'":
            if c == "'":
                quote = ""
            else:
                word += c
        elif c == "`" or cmd.startswith(("$(", "${"), i):
            raise Refused("command substitution")
        elif c == "\\" and i + 1 < len(cmd):
            i += 1
            if cmd[i] != "\n":
                word = (word or "") + cmd[i]
        elif quote == '"':
            if c == '"':
                quote = ""
            else:
                word += c
        elif c in "'\"":
            quote, word = c, word or ""
        elif c in "<>&" or (c.isdigit() and word is None):
            harmless = re.match(r"\d?>&\d(?=[\s;|&]|$)|(\d|&)?>\s*/dev/null(?=[\s;|&]|$)", cmd[i:])
            if harmless:
                i += harmless.end()
                continue
            if c.isdigit():
                word = c
            elif cmd.startswith("&&", i):
                commands.append(words + ([word] if word is not None else []))
                words, word, i = [], None, i + 1
            else:
                raise Refused("background job" if c == "&" else "redirection")
        elif c in "|;\n":
            commands.append(words + ([word] if word is not None else []))
            words, word = [], None
        elif c in "(){}":
            raise Refused("subshell or group")
        elif c.isspace():
            if word is not None:
                words.append(word)
            word = None
        else:
            word = (word or "") + c
        i += 1
    if quote:
        raise Refused("unbalanced quote")
    commands.append(words + ([word] if word is not None else []))
    return [w for w in commands if w]


def check(w):
    if w[0] in PLAIN:
        if w[0] == "sort" and any(re.match(r"-[a-zA-Z]*o|--output|--compress-program", x) for x in w[1:]):
            raise Refused("sort -o writes a file")
        if w[0] == "uniq" and len([x for x in w[1:] if not x.startswith("-")]) > 1:
            raise Refused("uniq with two files writes the second")
        return
    if w[0] == "gh" and tuple(w[1:3]) in GH:
        return
    if w[0] == "git":
        sub = w[3:] if w[1:2] == ["-C"] else w[1:]
        name, rest = (sub[0], sub[1:]) if sub else ("", [])
        if name not in GIT:
            raise Refused(f"git {name}")
        if any(x.startswith("--output") for x in rest):
            raise Refused("git --output writes a file")
        if name == "grep" and any(x.startswith(("-O", "--open-files")) for x in rest):
            raise Refused("git grep -O runs a command")
        if name == "fetch" and any(":" in x or x.startswith("--upload-pack") for x in rest):
            raise Refused("git fetch into a local branch")
        return
    raise Refused(" ".join(w[:3]))


def main():
    data = json.load(sys.stdin)
    if data.get("agent_type") != "reviewer":
        return
    cmd = data.get("tool_input", {}).get("command", "")
    try:
        for words in split(cmd):
            check(words)
    except Refused as why:
        log = os.path.join(os.environ.get("CLAUDE_PROJECT_DIR", os.getcwd()), ".agent-logs")
        os.makedirs(log, exist_ok=True)
        with open(os.path.join(log, "events.jsonl"), "a") as f:
            f.write(json.dumps({
                "ts": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "event": "GuardDenied", "agent_id": data.get("agent_id"), "agent": "reviewer",
                "tool": "Bash", "did": cmd[:300], "error": str(why)}) + "\n")
        print(json.dumps({"hookSpecificOutput": {
            "hookEventName": "PreToolUse", "permissionDecision": "deny",
            "permissionDecisionReason": f"The reviewer is read-only ({why}). Allowed: {ALLOWED}. Pass the review "
                                        "in single quotes: --body '...'. To read a saved result, use the Read tool."}}))


if __name__ == "__main__":
    main()
