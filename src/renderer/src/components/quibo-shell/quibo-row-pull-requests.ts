import type { QuiboEngineTicket } from '../../../../shared/quibo/control-room-types'
import type { QuiboExternalPullRequest } from '../../../../shared/quibo/external-ticket-schema'
import type { QuiboPreview } from '../../../../shared/quibo/pull-request-previews'
import { checkedHttpsUrl } from './quibo-https-url'
import type { QuiboMergeTarget } from './QuiboMergeDialog'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'

/** One pull request of a ticket, wherever it was read. */
export type QuiboRowPullRequest = {
  key: string
  label: string
  repo: string | null
  url: string | null
  checksUrl: string | null
  state: QuiboPipelineRow['prState']
  ci: QuiboPipelineRow['card']['ci']
  checks: QuiboPipelineRow['checks']
  review: QuiboPipelineRow['card']['review']
  previews: readonly QuiboPreview[]
}

const REPO = /^https:\/\/github\.com\/[\w.-]+\/([\w.-]+)\/pull\/\d+$/

const isLive = (state: QuiboPipelineRow['prState']): boolean =>
  state === 'open' || state === 'draft'

function external(pull: QuiboExternalPullRequest): QuiboRowPullRequest {
  const url = checkedHttpsUrl(pull.url)
  return {
    key: `${pull.repo}#${pull.number}`,
    label: `#${pull.number}`,
    repo: pull.repo,
    url,
    checksUrl: url && REPO.test(url) ? `${url}/checks` : null,
    state: pull.state,
    ci: pull.ci,
    checks: null,
    review: pull.review === 'none' ? null : pull.review,
    previews: []
  }
}

/** The pull requests another tool recorded besides the one the row shows; the open ones first. */
export function otherPullRequests(
  ticket: Pick<QuiboEngineTicket, 'heldBy' | 'external'>,
  shownUrl: string | null
): QuiboRowPullRequest[] {
  return (ticket.external?.pullRequests ?? [])
    .map(external)
    .filter(({ url }) => url !== null && url !== shownUrl)
    .sort((a, b) => Number(isLive(b.state)) - Number(isLive(a.state)))
}

/** Every pull request of the ticket alone; the one its row shows comes first. */
export function rowPullRequests(row: QuiboPipelineRow): QuiboRowPullRequest[] {
  const { card, prUrl, previews, others } = row
  return card.pr
    ? [
        {
          key: row.key,
          label: card.pr.label.replace(/^PR /, ''),
          repo: REPO.exec(prUrl ?? '')?.[1] ?? null,
          url: prUrl,
          checksUrl: row.checksUrl,
          state: row.prState,
          ci: card.ci,
          checks: row.checks,
          review: card.review,
          previews
        },
        ...others
      ]
    : [...others]
}

/** Those on GitHub that somebody can still merge. */
export const mergeablePullRequests = (pulls: readonly QuiboRowPullRequest[]): QuiboMergeTarget[] =>
  pulls.flatMap(({ url, label, repo, state }) =>
    url && REPO.test(url) && isLive(state) ? [{ url, label, repo }] : []
  )

/** The pull requests that can have a preview now. */
export const previewablePullRequests = (rows: readonly QuiboPipelineRow[]): string[] =>
  rows
    .flatMap(rowPullRequests)
    .flatMap(({ url, state }) => (url && REPO.test(url) && isLive(state) ? [url] : []))

export function withPreviews(
  row: QuiboPipelineRow,
  previews: ReadonlyMap<string, readonly QuiboPreview[]>
): QuiboPipelineRow {
  const read = (row.prUrl && isLive(row.prState) && previews.get(row.prUrl)) || []
  const own = row.previewUrl
  return {
    ...row,
    previews:
      own && !read.some(({ url }) => url === own) ? [{ name: null, url: own }, ...read] : read,
    others: row.others.map((pull) => ({
      ...pull,
      previews: (pull.url && previews.get(pull.url)) || []
    })),
    linked: row.linked.map((other) => withPreviews(other, previews))
  }
}
