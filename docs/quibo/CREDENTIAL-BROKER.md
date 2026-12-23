# Credential broker (design, not built)

Goal: agents never hold tokens. They get the result of an operation that needs one.

## Flow

1. An agent calls an MCP tool or the small `gh` wrapper, for example "open a PR".
2. The engine checks the session is real and live, and takes its organisation, app, repository and
   branch from its own record. They are never parameters. Ambiguous means refuse.
3. The engine asks the Quibo app, over their existing authenticated connection. Only the app opens
   values sealed by the OS (`secret-sealing.ts`). It takes the app's own secret, else the organisation's.
4. The app runs one fixed operation in a child process and returns the redacted result.
5. Both write an audit line: who, operation, repository, outcome. Never arguments or values.

No RPC returns a value. If the app is closed, the secret is missing or the server cannot seal, the
call fails and says where to add the secret. It never falls back to another credential.

The engine's own delivery is different: with the app closed, a finished run waits and is retried
until the app is back. It is never lost and never marked as failed for this. The ticket says why it
waits.

### Which session is calling

Each session gets a random token at launch. The engine stores only its hash, bound to that one live
session, and it stops working when the session ends. The agent can see it, but it opens nothing
beyond that session's own scope. It is on the keep-list below. Redaction removes it from stored
output, so it has its own prefix that the redaction rules know.

## Operations (GitHub first; one table row per service)

| Allowed                                 | Refused                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------- |
| Push the session's own branch           | Any other branch, force, tags, other repositories, changes to `.github/workflows` |
| PR: create, view, edit, comment, checks | Merge, approve, close                                                             |
| Issue: read                             | Admin, secrets, `gh auth`, `alias`, `extension`, free `gh api`                    |

A push that changes a workflow file is refused before it is sent: "This branch changes a workflow
file. A person has to push it."

The child gets a fixed environment, its own empty config, hooks off, and a checked `github.com` URL.
The token goes in by the child's environment or a credential helper on a pipe, never in arguments or
a file. `GH_DEBUG`, `GIT_TRACE*` and `GIT_CURL_VERBOSE` are dropped. The engine's own GitHub calls
(`deliver-branch.ts`, `git-workspace.ts`, `reconciler/*`) use the same path.

## Taking the credentials away

- Holding back is the default, by name: `*_TOKEN`, `*_KEY`, `*_SECRET`, `*PASSWORD*` and
  `GITHUB_*TOKEN`. Secrets with such a name are not bound to terminals. Copies already delivered are
  withdrawn, sealed originals stay. Nobody has to mark them; Settings > Secrets only shows which
  ones are held back.
- The scrub removes every variable that matches the same patterns, except one exact keep-list. It
  runs after shell start-up, because login shells read their profile again, and in the agent's own
  Bash tool too.
- Keep-list, exact names with a reason each: `ORCA_AGENT_HOOK_TOKEN` (agent status), `ORCA_PANE_KEY`
  (which pane it is), `CLAUDE_CODE_MESSAGING_TOKEN` (messages between Claude sessions), and the
  broker's session token.
- Sessions get an empty `GH_CONFIG_DIR` and no ssh agent for GitHub. A GitHub MCP plugin that reads
  `GITHUB_PERSONAL_ACCESS_TOKEN` stops working; the broker's tools replace it.
- One switch per organisation, off until its secret is saved and a test call works. While it is off,
  that organisation keeps today's behaviour: secrets are bound to terminals, nothing is scrubbed, and
  agents use the computer's own logins. Health and Settings > Secrets say so.

## Threats

| Threat                                                  | Answer                                                           |
| ------------------------------------------------------- | ---------------------------------------------------------------- |
| Agent prints its environment                            | The credential is not in it                                      |
| Prompt injection asks for another repository or a merge | Scope comes from the session; no such operation                  |
| Hostile repository: git hooks, config, remote URL       | Hooks off, own config, checked URL                               |
| Token echoed in an error or a debug trace               | Debug variables dropped, output redacted                         |
| Another local process calls the engine                  | Needs a live session's token, and gets only that session's scope |

## Limits

- Not a sandbox. The same user can still read `gh` login and ssh key files, or another process's
  memory. A separate OS user or container would be needed for that.
- An agent can still do harm inside its scope: push bad code to its own branch, write a bad comment.
- Nothing works while the app is closed; deliveries wait. Headless servers cannot seal, so they refuse.

## If it needs an Orca edit

No hook ships with this. If the scrub cannot be done from Quibo's side, that part is left out, and
the smallest generic hook (file, lines, why) is written up and reported.
