import { z } from 'zod'
import type {
  QuiboMergeMethod,
  QuiboMergeResult,
  QuiboMergeState
} from '../../shared/quibo/pull-request-merge'
import { parseQuiboPullRequestUrl } from '../../shared/quibo/ticket-changes'
import type {
  QuiboGetMergeStateArgs,
  QuiboMergePullRequestArgs
} from '../../shared/rpc-contract/quibo/merge-params'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { ghExecFileAsync } from '../git/command-runner/hosted-cli/gh-exec-file'

const GH_TIMEOUT_MS = 30_000

const STATE_QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    viewerPermission viewerDefaultMergeMethod
    mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed autoMergeAllowed
    pullRequest(number: $number) {
      id number title state isDraft baseRefName headRefOid mergeable mergeStateStatus reviewDecision
      autoMergeRequest { enabledAt }
      commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
    }
  }
}`

const ReplySchema = lazyZodSchema(() =>
  z.object({
    data: z.object({
      repository: z.object({
        viewerPermission: z.string().nullable(),
        viewerDefaultMergeMethod: z.string(),
        mergeCommitAllowed: z.boolean(),
        squashMergeAllowed: z.boolean(),
        rebaseMergeAllowed: z.boolean(),
        autoMergeAllowed: z.boolean(),
        pullRequest: z.object({
          id: z.string(),
          number: z.number(),
          title: z.string(),
          state: z.string(),
          isDraft: z.boolean(),
          baseRefName: z.string(),
          headRefOid: z.string(),
          mergeable: z.string(),
          mergeStateStatus: z.string(),
          reviewDecision: z.string().nullable(),
          autoMergeRequest: z.object({ enabledAt: z.string().nullable() }).nullable(),
          commits: z.object({
            nodes: z.array(
              z.object({
                commit: z.object({ statusCheckRollup: z.object({ state: z.string() }).nullable() })
              })
            )
          })
        })
      })
    })
  })
)
type Repository = z.infer<typeof ReplySchema>['data']['repository']
type Ready = Extract<QuiboMergeState, { status: 'ready' }>

const gh = async (args: string[], idempotent: boolean): Promise<string> =>
  (
    await ghExecFileAsync(args, {
      encoding: 'utf-8',
      host: 'github.com',
      idempotent,
      timeout: GH_TIMEOUT_MS
    })
  ).stdout

const REVIEWS: Record<string, Ready['review']> = {
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'changes',
  REVIEW_REQUIRED: 'required'
}

function checksOf({ commits }: Repository['pullRequest']): Ready['checks'] {
  const state = commits.nodes.at(-1)?.commit.statusCheckRollup?.state
  if (!state) {
    return null
  }
  return state === 'SUCCESS'
    ? 'passing'
    : state === 'FAILURE' || state === 'ERROR'
      ? 'failing'
      : 'pending'
}

function methodsOf(repository: Repository): QuiboMergeMethod[] {
  const allowed: [QuiboMergeMethod, boolean][] = [
    ['merge', repository.mergeCommitAllowed],
    ['squash', repository.squashMergeAllowed],
    ['rebase', repository.rebaseMergeAllowed]
  ]
  const usual = repository.viewerDefaultMergeMethod.toLowerCase()
  return allowed
    .flatMap(([method, on]) => (on ? [method] : []))
    .sort((a, b) => Number(b === usual) - Number(a === usual))
}

export function mergeStateOf(repository: Repository): Ready {
  const { pullRequest: pull, viewerPermission } = repository
  const open = pull.state === 'OPEN'
  const status = open && !pull.isDraft ? pull.mergeStateStatus : ''
  return {
    status: 'ready',
    title: pull.title,
    base: pull.baseRefName,
    headOid: pull.headRefOid,
    state: pull.state === 'MERGED' ? 'merged' : !open ? 'closed' : pull.isDraft ? 'draft' : 'open',
    now: ['CLEAN', 'HAS_HOOKS'].includes(status) ? 'yes' : status === 'UNSTABLE' ? 'warns' : 'no',
    conflicts: pull.mergeable === 'CONFLICTING',
    checks: checksOf(pull),
    review: REVIEWS[pull.reviewDecision ?? ''] ?? null,
    methods: methodsOf(repository),
    whenReady: open && pull.autoMergeRequest !== null,
    // GitHub takes the wish only while a rule of the branch holds the pull request.
    canWait: repository.autoMergeAllowed && ['BLOCKED', 'BEHIND'].includes(status),
    mayMerge: ['ADMIN', 'MAINTAIN', 'WRITE'].includes(viewerPermission ?? '')
  }
}

async function readRepository(prUrl: string): Promise<{ repository: Repository; slug: string }> {
  const ref = parseQuiboPullRequestUrl(prUrl)
  if (!ref) {
    throw new Error('This is not a pull request on GitHub.')
  }
  const { owner, repo, number } = ref
  const variables = ['-f', `owner=${owner}`, '-f', `name=${repo}`, '-F', `number=${number}`]
  const stdout = await gh(['api', 'graphql', '-f', `query=${STATE_QUERY}`, ...variables], true)
  const { repository } = ReplySchema.parse(JSON.parse(stdout)).data
  return { repository, slug: `${owner}/${repo}` }
}

const errorText = (error: unknown): string => {
  const text = error instanceof Error ? error.message : String(error)
  return (
    text
      .replace(/^Command failed:[^\n]*\n/, '')
      .trim()
      .slice(0, 600) || 'GitHub did not answer.'
  )
}

export async function getQuiboMergeState({
  prUrl
}: QuiboGetMergeStateArgs): Promise<QuiboMergeState> {
  try {
    return mergeStateOf((await readRepository(prUrl)).repository)
  } catch (error) {
    return { status: 'unavailable', error: errorText(error) }
  }
}

/** With this computer's own GitHub login. GitHub applies the branch's rules, and none is skipped. */
export async function mergeQuiboPullRequest({
  prUrl,
  headOid,
  method,
  when
}: QuiboMergePullRequestArgs): Promise<QuiboMergeResult> {
  try {
    const { repository, slug } = await readRepository(prUrl)
    const { id } = repository.pullRequest
    const { now, headOid: head } = mergeStateOf(repository)
    if (when !== 'ask' && head !== headOid) {
      return { ok: false, error: 'The pull request has a newer commit. Look at it again first.' }
    }
    if (when === 'now') {
      if (now === 'no') {
        return { ok: false, error: 'GitHub does not let this pull request be merged now.' }
      }
      const { number } = repository.pullRequest
      const path = `repos/${slug}/pulls/${number}/merge`
      const merge = [
        'api',
        '-X',
        'PUT',
        path,
        '-f',
        `sha=${headOid}`,
        '-f',
        `merge_method=${method}`
      ]
      await gh(merge, false)
      return { ok: true }
    }
    // Not `gh pr merge --auto`: that merges at once when no rule holds the pull request.
    const wish =
      when === 'ready'
        ? 'mutation($id: ID!, $method: PullRequestMergeMethod!, $head: GitObjectID!) { enablePullRequestAutoMerge(input: {pullRequestId: $id, mergeMethod: $method, expectedHeadOid: $head}) { clientMutationId } }'
        : 'mutation($id: ID!) { disablePullRequestAutoMerge(input: {pullRequestId: $id}) { clientMutationId } }'
    const more =
      when === 'ready' ? ['-f', `method=${method.toUpperCase()}`, '-f', `head=${headOid}`] : []
    await gh(['api', 'graphql', '-f', `query=${wish}`, '-f', `id=${id}`, ...more], false)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorText(error) }
  }
}
