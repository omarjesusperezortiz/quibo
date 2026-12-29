import { z } from 'zod'
import {
  previewsInDescription,
  previewUrl,
  type QuiboPreview,
  type QuiboPullRequestPreviews
} from '../../shared/quibo/pull-request-previews'
import { parseQuiboPullRequestUrl } from '../../shared/quibo/ticket-changes'
import type { QuiboGetPullRequestPreviewsArgs } from '../../shared/rpc-contract/quibo/control-room-params'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { ghExecFileAsync } from '../git/command-runner/hosted-cli/gh-exec-file'

const GH_TIMEOUT_MS = 20_000

const FIELDS = `fragment preview on PullRequest {
  state
  body
  commits(last: 1) { nodes { commit { deployments(last: 20) {
    nodes { environment latestStatus { state environmentUrl } }
  } } } }
}`

const PullRequestSchema = lazyZodSchema(() =>
  z.object({
    state: z.string(),
    body: z.string(),
    commits: z.object({
      nodes: z.array(
        z.object({
          commit: z.object({
            deployments: z.object({
              nodes: z.array(
                z.object({
                  environment: z.string().nullish(),
                  latestStatus: z
                    .object({ state: z.string(), environmentUrl: z.string().nullish() })
                    .nullish()
                })
              )
            })
          })
        })
      )
    })
  })
)
const ReplySchema = lazyZodSchema(() =>
  z.object({
    data: z.record(
      z.string(),
      z.object({ pullRequest: PullRequestSchema.nullable().catch(null) }).nullable()
    )
  })
)

function previewsOf({ state, body, commits }: z.infer<typeof PullRequestSchema>): QuiboPreview[] {
  // The ticket may still say open, and a preview goes away with its pull request.
  if (state !== 'OPEN') {
    return []
  }
  const deployed = commits.nodes
    .flatMap(({ commit }) => commit.deployments.nodes)
    .filter(
      ({ environment, latestStatus }) =>
        latestStatus?.state === 'SUCCESS' && !/^prod/i.test(environment ?? '')
    )
    .flatMap(({ environment, latestStatus }): QuiboPreview[] => {
      const url = previewUrl(latestStatus?.environmentUrl)
      return url ? [{ name: environment ?? null, url }] : []
    })
  const all = [...previewsInDescription(body), ...deployed]
  return all.filter(({ url }, index) => all.findIndex((other) => other.url === url) === index)
}

/** `gh` fails when one of several pull requests is not found, and still prints the others. */
async function ask(query: string): Promise<string> {
  try {
    const { stdout } = await ghExecFileAsync(['api', 'graphql', '-f', `query=${query}`], {
      encoding: 'utf-8',
      host: 'github.com',
      idempotent: true,
      timeout: GH_TIMEOUT_MS
    })
    return stdout
  } catch (error) {
    if (error instanceof Error && 'stdout' in error && typeof error.stdout === 'string') {
      return error.stdout
    }
    throw error
  }
}

/** Where each pull request can be tried. One that GitHub did not answer for is left out. */
export async function getQuiboPullRequestPreviews({
  prUrls
}: QuiboGetPullRequestPreviewsArgs): Promise<QuiboPullRequestPreviews> {
  const pulls = prUrls.flatMap((url) => {
    const ref = parseQuiboPullRequestUrl(url)
    return ref ? [{ url, ...ref }] : []
  })
  if (pulls.length === 0) {
    return {}
  }
  const wanted = pulls.map(
    ({ owner, repo, number }, index) =>
      `p${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(repo)}) { pullRequest(number: ${number}) { ...preview } }`
  )
  try {
    const reply = ReplySchema.parse(
      JSON.parse(await ask(`query { ${wanted.join('\n')} }\n${FIELDS}`))
    )
    return Object.fromEntries(
      pulls.flatMap(({ url }, index) => {
        const pull = reply.data[`p${index}`]?.pullRequest
        return pull ? [[url, previewsOf(pull)]] : []
      })
    )
  } catch {
    // Signed out or offline: a preview is extra, so the rows stay as they are.
    return {}
  }
}
