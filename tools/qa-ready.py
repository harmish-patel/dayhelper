#!/usr/bin/env -S python3 -I
"""Is the iPhone simulator ready for QA? Run it before checking a story.

Usage: tools/qa-ready.py [--fix] [--restart-metro]
  --fix            start or restart what isn't working, then check again
  --restart-metro  restart Metro first; use it after switching branches, because Metro can keep
                   serving the old code while looking healthy

Checks, in order:
  1. the QA simulator exists and is running (created and started if needed)
  2. the development build is installed on it
  3. no other app on it answers the same links, or iOS stops to ask which one to open
  4. Metro runs from THIS checkout and its bundle builds
  5. the Maestro driver answers
  6. Claude Code's Maestro connection (the MCP server in .mcp.json) is approved and starts

Run it before the first use of the Maestro connection, never in between: check 5 uses the `maestro`
command, which cuts off a connection that is already talking to the simulator.

The last line is `READY (<simulator>, iOS <version>, <UDID>)`, or `NOT READY: <what failed>`. Pass the
UDID to Maestro as the device id. Exits 0 when ready, 1 otherwise.

App ID, link scheme and port are read from the Expo config and package.json, so a rename needs no
change here. A Metro started from another folder is never stopped, only reported.
"""
import json, os, plistlib, re, signal, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.realpath(__file__)), ".."))
SIM_NAME = "DayHelper QA iPhone"
NEWEST_IOS = 27   # the newest iOS the app has been checked on; raise it after checking a newer one
FIX, RESTART = "--fix" in sys.argv, "--restart-metro" in sys.argv
os.environ["PATH"] += os.pathsep + os.path.expanduser("~/.maestro/bin")
failed = []


def run(cmd, timeout, env=None):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, cwd=ROOT, env=env)
        return r.returncode, r.stdout.strip(), r.stderr.strip()
    except subprocess.TimeoutExpired:
        return 124, "", f"no answer in {timeout}s"
    except FileNotFoundError:
        return 127, "", f"{cmd[0]} not found"


def report(name, ok, detail=""):
    print(f"{'ok  ' if ok else 'FAIL'}  {name}{': ' + detail if detail else ''}", flush=True)
    if not ok:
        failed.append(name)
    return ok


def finish(where=""):
    print(f"NOT READY: {'; '.join(failed)}" if failed else f"READY ({where})")
    sys.exit(1 if failed else 0)


def last_line(*texts):
    lines = [l for t in texts for l in t.splitlines() if l.strip()]
    return lines[-1][:160] if lines else "no output"


# --- what the app is called today -------------------------------------------------------------

scripts = json.load(open(os.path.join(ROOT, "package.json")))["scripts"]
flavored = "start:local" in scripts            # until the connected flavor is removed
start_script = "start:local" if flavored else "start"
build_script = "ios:local" if flavored else "ios"
port_match = re.search(r"--port (\d+)", scripts[start_script])
PORT = int(port_match.group(1)) if port_match else 8081
ENV = dict(os.environ, APP_VARIANT="dev", **({"APP_FLAVOR": "local"} if flavored else {}))


def app_config():
    rc, out, err = run(["npx", "--no-install", "expo", "config", "--json"], 60, ENV)
    try:
        c = json.loads(out)
        schemes = c.get("scheme") or []
        return c["ios"]["bundleIdentifier"], {schemes} if isinstance(schemes, str) else set(schemes)
    except (ValueError, KeyError):
        report("Expo config can be read", False, last_line(out, err) + " (has `npm install` been run?)")
        finish()


# --- simulator --------------------------------------------------------------------------------

def simctl(what):
    rc, out, err = run(["xcrun", "simctl", "list", "-j", what], 30)
    if rc != 0:
        report("Xcode's simulator tools answer", False, last_line(err))
        finish()
    return json.loads(out)[what]


def simulator():
    devices = simctl("devices")
    found = [dict(d, ios=rt.rsplit("iOS-", 1)[-1].replace("-", ".")) for rt, items in devices.items()
             for d in items if d["name"] == SIM_NAME and d.get("isAvailable")]
    if found:
        sim = found[0]
    else:
        def version(r):
            return [int(x) for x in r["version"].split(".")]
        runtimes = [r for r in simctl("runtimes") if r.get("isAvailable") and r["name"].startswith("iOS")
                    and version(r)[0] <= NEWEST_IOS]
        if not runtimes:
            report("an iOS simulator runtime is installed", False, "Xcode > Settings > Components")
            finish()
        rt = max(runtimes, key=version)
        phones = [t for t in rt.get("supportedDeviceTypes", []) if t.get("productFamily") == "iPhone"]
        kind = ([t for t in phones if t["name"] == "iPhone 17"] or phones)[0]
        print(f"creating {SIM_NAME!r} ({kind['name']}, {rt['name']})", flush=True)
        rc, out, err = run(["xcrun", "simctl", "create", SIM_NAME, kind["identifier"], rt["identifier"]], 60)
        if rc != 0:
            report(f"simulator {SIM_NAME!r} created", False, last_line(err))
            finish()
        sim = {"udid": out.splitlines()[-1], "ios": rt["version"], "state": "Shutdown"}
    if sim["state"] != "Booted":
        print(f"starting {SIM_NAME!r}", flush=True)
        run(["xcrun", "simctl", "boot", sim["udid"]], 120)
        run(["open", "-a", "Simulator"], 15)
    rc, out, err = run(["xcrun", "simctl", "bootstatus", sim["udid"], "-b"], 300)
    if not report(f"simulator {SIM_NAME} (iOS {sim['ios']}) is running", rc == 0, "" if rc == 0 else last_line(out, err)):
        finish()
    return sim


def installed(udid):
    """User apps on the simulator: {app id: link schemes}."""
    r = subprocess.run(["xcrun", "simctl", "listapps", udid], capture_output=True, timeout=60)
    apps = plistlib.loads(subprocess.run(["plutil", "-convert", "xml1", "-o", "-", "-"], input=r.stdout,
                                         capture_output=True, timeout=30).stdout)
    found = {}
    for app_id, a in apps.items():
        if a.get("ApplicationType") != "User":
            continue
        try:
            with open(os.path.join(a["Path"], "Info.plist"), "rb") as f:
                types = plistlib.load(f).get("CFBundleURLTypes", [])
        except (OSError, KeyError):
            types = []
        found[app_id] = {s for t in types for s in t.get("CFBundleURLSchemes", [])}
    return found


# --- Metro ------------------------------------------------------------------------------------

def get(url, timeout, headers=None):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers or {}), timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except Exception as e:
        return 0, str(e).encode()


def listeners():
    """Processes listening on Metro's port, as {pid: folder it was started from}."""
    pids = run(["lsof", "-nP", f"-tiTCP:{PORT}", "-sTCP:LISTEN"], 15)[1].split()
    folders = {}
    for pid in pids:
        out = run(["lsof", "-a", "-p", pid, "-d", "cwd", "-Fn"], 15)[1]
        folders[pid] = next((l[1:] for l in out.splitlines() if l.startswith("n")), "?")
    return folders


def foreign():
    return {p: d for p, d in listeners().items() if os.path.realpath(d) != ROOT}


def restart_metro():
    if foreign():
        return   # someone else's: metro() reports it
    for pid in listeners():
        os.kill(int(pid), signal.SIGTERM)
    for _ in range(20):
        if not listeners():
            break
        time.sleep(0.5)
    os.makedirs(os.path.join(ROOT, ".agent-logs"), exist_ok=True)
    with open(os.path.join(ROOT, ".agent-logs", "metro.log"), "w") as log:
        subprocess.Popen(["npx", "--no-install", "expo", "start", "--dev-client", "--clear", "--port", str(PORT)],
                         cwd=ROOT, env=ENV, stdout=log, stderr=log, stdin=subprocess.DEVNULL, start_new_session=True)
    for _ in range(60):
        if b"running" in get(f"http://localhost:{PORT}/status", 2)[1]:
            return
        time.sleep(1)


def metro():
    """None when Metro serves a bundle that builds, else what is wrong."""
    others = foreign()
    if others:
        return f"port {PORT} is used by another project ({', '.join(others.values())}); stop it there first"
    if not listeners():
        return f"not running on port {PORT}"
    code, body = get(f"http://localhost:{PORT}/", 60, {"expo-platform": "ios", "accept": "application/expo+json,application/json"})
    try:
        url = json.loads(body)["launchAsset"]["url"]
    except (ValueError, KeyError):
        return f"no app manifest (HTTP {code})"
    code, body = get(url, 300)
    if code == 200:
        return None
    try:
        return "the bundle doesn't build: " + json.loads(body)["message"].splitlines()[0][:200]
    except (ValueError, KeyError, IndexError):
        return f"the bundle doesn't build (HTTP {code}); see .agent-logs/metro.log"


def connection():
    """What is wrong with Claude Code's Maestro connection, or None. Without it QA is many times slower."""
    rc, out, err = run(["claude", "mcp", "get", "maestro"], 45)
    status = re.search(r"Status:\s*(.+)", out)
    if rc == 0 and status and re.fullmatch(r"\W*connected\W*", status.group(1), re.I):
        return None
    return status.group(1).strip() if status else last_line(out, err)


# --- the check --------------------------------------------------------------------------------

def main():
    if {"-h", "--help"} & set(sys.argv):
        sys.exit(print(__doc__))
    app_id, schemes = app_config()
    if RESTART:
        print("restarting Metro", flush=True)
        restart_metro()
    sim = simulator()
    udid = sim["udid"]

    apps = installed(udid)
    report(f"{app_id} is installed", app_id in apps,
           "" if app_id in apps else f"run `npm run {build_script} -- --device {udid}`")
    clash = [a for a, s in apps.items() if a != app_id and s & schemes]
    report("no other app answers its links", not clash,
           f"{', '.join(clash)} also answers {', '.join(sorted(schemes))}://; remove it from this simulator" if clash else "")

    def driver():
        rc, out, err = run(["maestro", "--device", udid, "hierarchy"], 120)
        return None if rc == 0 and "{" in out else last_line(out, err)

    # The slow checks don't depend on each other.
    with ThreadPoolExecutor() as pool:
        bundle, maestro, mcp = pool.submit(metro), pool.submit(driver), pool.submit(connection)
        bundle, maestro, mcp = bundle.result(), maestro.result(), mcp.result()

    if bundle and FIX and not foreign():
        print(f"fixing: restarting Metro ({bundle})", flush=True)
        restart_metro()
        bundle = metro()
    branch = run(["git", "rev-parse", "--abbrev-ref", "HEAD"], 10)[1]
    commit = run(["git", "rev-parse", "--short", "HEAD"], 10)[1]
    changed = " plus uncommitted changes" if run(["git", "status", "--porcelain"], 15)[1] else ""
    report("Metro serves this checkout", not bundle, bundle or f"{branch} at {commit}{changed}")

    if maestro and FIX:
        print("fixing: restarting the Maestro driver", flush=True)
        run(["xcrun", "simctl", "terminate", udid, "dev.mobile.maestro-driver-iosUITests.xctrunner"], 15)
        time.sleep(2)
        maestro = driver()
    report("Maestro answers", not maestro, maestro or "")
    report("Claude Code's Maestro connection works", not mcp, mcp or "")
    finish(f"{SIM_NAME}, iOS {sim['ios']}, {udid}")


if __name__ == "__main__":
    main()
