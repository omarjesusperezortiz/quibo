import { ghExecFileAsync } from '../../git/command-runner/hosted-cli/gh-exec-file'
import { gitExecFileAsync } from '../../git/command-runner/git-exec-file'
import { gitOptionsForWorktree } from '../../git/command-runner/git-runtime-options'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { getLocalProjectWorktreeGitOptions } from '../../workspaces/execution-host/project-runtime-git-options'
import { parseQuiboPullRequestUrl } from '../../../shared/quibo/ticket-changes'
import { findSpecFile, type QuiboTicketSpec } from '../../../shared/quibo/ticket-spec'
import type { QuiboGetTicketSpecArgs } from '../../../shared/rpc-contract/quibo/control-room-params'
import { readTicketChangesWithPatch } from './read-ticket-changes'

const MAX_SPEC_BYTES = 2 * 1024 * 1024
const GH_TIMEOUT_MS = 30_000

const encodedPath = (path: string): string => path.split('/').map(encodeURIComponent).join('/')

async function gh(path: string, ...args: string[]): Promise<string> {
  const { stdout } = await ghExecFileAsync(['api', path, ...args], {
    encoding: 'utf-8',
    host: 'github.com',
    idempotent: true,
    timeout: GH_TIMEOUT_MS,
    maxBuffer: MAX_SPEC_BYTES
  })
  return stdout
}

async function fromGitHub(repo: string, headOid: string, path: string): Promise<QuiboTicketSpec> {
  return {
    status: 'ready',
    path,
    headOid,
    content: await gh(
      `repos/${repo}/contents/${encodedPath(path)}?ref=${encodeURIComponent(headOid)}`,
      '-H',
      'Accept: application/vnd.github.raw+json'
    ),
    url: `https://github.com/${repo}/blob/${headOid}/${encodedPath(path)}`
  }
}

async function fromWorkspace(
  runtime: OrcaRuntimeService,
  workspaceId: string,
  headOid: string,
  path: string
): Promise<QuiboTicketSpec> {
  const { worktree } = await runtime.resolveRuntimeFileTarget(`id:${workspaceId}`)
  const store = runtime.requireStore()
  const repo = worktree.repoId ? store.getRepo(worktree.repoId) : undefined
  if (!repo) {
    return { status: 'none' }
  }
  const { stdout } = await gitExecFileAsync(['show', '--no-textconv', `${headOid}:${path}`], {
    ...gitOptionsForWorktree(worktree.path, getLocalProjectWorktreeGitOptions(store, repo)),
    maxBuffer: MAX_SPEC_BYTES
  })
  return { status: 'ready', path, headOid, content: stdout, url: null }
}

async function fromBranch(
  { repo, name }: NonNullable<QuiboGetTicketSpecArgs['branch']>,
  file: string | null
): Promise<QuiboTicketSpec> {
  const base = (await gh(`repos/${repo}`, '--jq', '.default_branch')).trim()
  const [headOid, ...paths] = (
    await gh(
      `repos/${repo}/compare/${encodedPath(base)}...${encodedPath(name)}`,
      '--jq',
      '(.commits[-1].sha // .base_commit.sha), (.files[]? | select(.status == "added") | .filename)'
    )
  )
    .trim()
    .split('\n')
  // Only documents the change adds: one it edits usually describes the product, not the ticket.
  const path = file ?? findSpecFile(paths)
  return path ? fromGitHub(repo, headOid, path) : { status: 'none' }
}

/** The spec of a ticket as last committed: of its workspace, else its pull request, else its branch. */
export async function getQuiboTicketSpec(
  args: QuiboGetTicketSpecArgs,
  runtime: OrcaRuntimeService
): Promise<QuiboTicketSpec> {
  try {
    const { changes } = await readTicketChangesWithPatch(runtime, args)
    const path =
      changes.status === 'ready'
        ? (args.file ??
          findSpecFile(changes.files.flatMap(({ path, isNew }) => (isNew ? path : []))))
        : null
    if (changes.status === 'ready' && path) {
      if (changes.source === 'workspace' && args.workspaceId) {
        return await fromWorkspace(runtime, args.workspaceId, changes.headOid, path)
      }
      const pull = parseQuiboPullRequestUrl(args.prUrl)
      if (pull) {
        return await fromGitHub(`${pull.owner}/${pull.repo}`, changes.headOid, path)
      }
    }
    if (args.branch) {
      return await fromBranch(args.branch, args.file)
    }
    return changes.status === 'unavailable' ? changes : { status: 'none' }
  } catch (error) {
    return { status: 'unavailable', error: error instanceof Error ? error.message : String(error) }
  }
}
