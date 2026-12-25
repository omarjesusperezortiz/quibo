import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { CloudSessionEventSchema } from './cloud-session-live'
import { CLOUD_STATUS_BRANCH, CLOUD_STATUS_SCRIPT_PATH } from './cloud-status-paths'

const HOOK_COMMAND = `[ "$CLAUDE_CODE_REMOTE" = true ] && python3 "$CLAUDE_PROJECT_DIR/${CLOUD_STATUS_SCRIPT_PATH}" || true`
const HOOK_EVENTS = [
  'SessionStart',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'PermissionRequest',
  'PermissionDenied',
  'Stop',
  'StopFailure'
]

export const cloudStatusFile = (sessionId: string): string => `sessions/${sessionId}.json`

export const CloudStatusFileSchema = lazyZodSchema(() =>
  z.object({
    /** The branch the session worked on when it last reported. */
    branch: z.string().max(255).nullish().catch(null),
    events: z.array(CloudSessionEventSchema).max(200)
  })
)

const SettingsSchema = lazyZodSchema(() =>
  z.looseObject({ hooks: z.record(z.string(), z.array(z.unknown())).optional() })
)

/** The repository's Claude settings with the reporter added. Throws when they cannot be read. */
export function withCloudStatusHooks(settings: string | null): string {
  const current = SettingsSchema.parse(settings?.trim() ? JSON.parse(settings) : {})
  const hooks = { ...current.hooks }
  for (const event of HOOK_EVENTS) {
    const others = (hooks[event] ?? []).filter(
      (entry) => !JSON.stringify(entry).includes(CLOUD_STATUS_SCRIPT_PATH)
    )
    hooks[event] = [...others, { hooks: [{ type: 'command', command: HOOK_COMMAND, timeout: 45 }] }]
  }
  return `${JSON.stringify({ ...current, hooks }, null, 2)}\n`
}

/** Python, as every cloud container has it. */
export const CLOUD_STATUS_SCRIPT = String.raw`"""Tells Quibo what this Claude cloud session is doing.

Added by Quibo. Runs only in Claude cloud sessions. It writes one small file per session to the
hook-status branch: the event, the tool's name and the start of the command, without secrets.
It never sends prompts, answers or file contents, and never fails or changes a turn.
"""
import fcntl, json, os, random, re, subprocess, sys, tempfile, time

BRANCH = "${CLOUD_STATUS_BRANCH}"
REF = "refs/quibo/cloud-status"
KEEP = 50
# The computer may sleep right after these, so they are sent before the hook ends.
LAST = ("Stop", "StopFailure")
HIDDEN = "[redacted]"
SHAPES = [
    (r"(?i)\b([a-z][a-z0-9+.-]{0,30}://)(?!git@)[^\s/?#@\"']+@", r"\1" + HIDDEN + "@"),
    (r"(?i)\b(bearer|basic|token)\s+[A-Za-z0-9._~+/=-]{8,}", r"\1 " + HIDDEN),
    (r"(?i)([\w.-]*(?:pass|pwd|secret|token|key|dsn|credential|auth)[\w-]*[\"']?\s*[=:]\s*)(\"[^\"]*\"?|'[^']*'?|\S+)", r"\1" + HIDDEN),
    (r"(?i)(--?[\w-]*(?:pass|secret|token|key|auth|user)[\w-]*\s+)(\"[^\"]*\"?|'[^']*'?|\S+)", r"\1" + HIDDEN),
    (r"(?i)(?<![A-Za-z0-9])(?:gh[pousr]_|github_pat_|glpat-|npm_|ntn_|PMAK-|qbm_|qbs_|sk-|[sr]k_(?:live|test)_|AKIA|ASIA|AIza|xox[a-z]-|eyJ)[A-Za-z0-9_.-]{8,}", HIDDEN),
    (r"(?i)(hooks\.slack\.com/services/)\S+", r"\1" + HIDDEN),
    (r"[A-Za-z0-9+/_-]*(?=[A-Za-z0-9+/_-]{40})(?=[^\s]*[a-z])(?=[^\s]*[A-Z])(?=[^\s]*\d)[A-Za-z0-9+/_-]{40,}={0,2}", HIDDEN),
]


def command_head(value):
    line = value.strip().split("\n")[0] if isinstance(value, str) else ""
    for shape, to in SHAPES:
        line = re.sub(shape, to, line)
    return line[:80]


def git(args, data=None, index=None):
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0")
    for who in ("AUTHOR", "COMMITTER"):
        env["GIT_%s_NAME" % who] = "Quibo cloud status"
        env["GIT_%s_EMAIL" % who] = "cloud-status@example.invalid"
    if index:
        env["GIT_INDEX_FILE"] = index
    root = os.environ.get("CLAUDE_PROJECT_DIR") or "."
    done = subprocess.run(["git", "-C", root] + args, input=data, capture_output=True, text=True,
                          timeout=10, env=env)
    if done.returncode:
        raise RuntimeError(args[0])
    return done.stdout.strip()


def push(path, events):
    """Plumbing only, so the session's checkout and index stay as they are."""
    index = tempfile.mktemp()
    try:
        parent = []
        try:
            git(["fetch", "-q", "--depth=1", "origin", "+refs/heads/%s:%s" % (BRANCH, REF)])
            git(["read-tree", REF], index=index)
            parent = ["-p", git(["rev-parse", REF])]
        except RuntimeError:
            pass
        if parent:
            try:
                sent = json.loads(git(["show", "%s:%s" % (REF, path)]))["events"]
                events = [e for e in sent if e not in events] + events
            except (RuntimeError, ValueError, KeyError):
                pass
        try:
            branch = git(["branch", "--show-current"]) or None
        except RuntimeError:
            branch = None
        body = json.dumps({"branch": branch, "events": events[-KEEP:]})
        blob = git(["hash-object", "-w", "--stdin"], data=body)
        git(["update-index", "--add", "--cacheinfo", "100644,%s,%s" % (blob, path)], index=index)
        tree = git(["write-tree"], index=index)
        commit = git(["commit-tree", tree] + parent + ["-m", "Cloud session status [skip ci]"])
        git(["push", "-q", "origin", "%s:refs/heads/%s" % (commit, BRANCH)])
    finally:
        if os.path.exists(index):
            os.remove(index)


def send(log, path):
    with open(log + ".lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        failed = 0
        while failed < 5:
            with open(log) as kept:
                events = [json.loads(line) for line in kept]
            try:
                with open(log + ".sent") as mark:
                    sent = int(mark.read())
            except (OSError, ValueError):
                sent = 0
            if sent >= len(events):
                return
            try:
                push(path, events[-KEEP:])
                with open(log + ".sent", "w") as mark:
                    mark.write(str(len(events)))
            except (RuntimeError, OSError, subprocess.TimeoutExpired):
                # Another session of this repository was first.
                failed += 1
                time.sleep(random.uniform(0.2, 1.0))


def main():
    session = re.sub(r"^cse_", "session_", os.environ.get("CLAUDE_CODE_REMOTE_SESSION_ID", ""))
    if os.environ.get("CLAUDE_CODE_REMOTE") != "true" or not re.match(r"^session_[A-Za-z0-9]{8,64}$", session):
        return
    log = os.path.join(tempfile.gettempdir(), "quibo-" + session)
    path = "sessions/%s.json" % session
    if sys.argv[1:] == ["send"]:
        return send(log, path)
    told = json.load(sys.stdin)
    event = {"event": str(told.get("hook_event_name"))[:40], "at": int(time.time() * 1000)}
    if told.get("tool_name"):
        event["tool"] = str(told["tool_name"])[:60]
        command = command_head((told.get("tool_input") or {}).get("command"))
        if command:
            event["command"] = command
    if event["event"] == "Stop":
        event["background"] = bool(told.get("background_tasks"))
    with open(log, "a") as kept:
        kept.write(json.dumps(event) + "\n")
    if event["event"] in LAST:
        send(log, path)
    else:
        subprocess.Popen([sys.executable, os.path.abspath(__file__), "send"], start_new_session=True,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


try:
    main()
except Exception:
    pass
`
