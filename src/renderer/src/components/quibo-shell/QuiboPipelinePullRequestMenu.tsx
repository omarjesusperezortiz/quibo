import type React from 'react'
import { ExternalLink } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { ciCell, mergedCell, reviewCell } from './QuiboPipelineRow'

const REPO = /^https:\/\/github\.com\/[\w.-]+\/([\w.-]+)\/pull\/\d+$/

/** The result of the checks, counted where it is known how many passed. */
export function checksLabel(
  { card, checks }: Pick<QuiboPipelineRow, 'card' | 'checks'>,
  t: Translate
): string | null {
  return checks && card.ci === 'passing'
    ? t('quibo.shell.pipeline.checksPassed', '{{passed}} of {{total}}', {
        passed: checks.passed,
        total: checks.of
      })
    : (ciCell(card.ci, t)?.label ?? null)
}

/** The pull requests behind a mark of the row, to open one on GitHub. */
export function QuiboPipelinePullRequestMenu({
  row,
  heading,
  checks,
  onOpenUrl,
  children
}: {
  row: QuiboPipelineRow
  heading: string
  /** Opens the checks instead of the pull request. */
  checks: boolean
  onOpenUrl: (url: string) => void
  /** The button that opens it. */
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="center"
        className="dark w-72"
        style={{ ...QUIBO_SHELL_THEME_VARS }}
      >
        <DropdownMenuLabel>
          {t('quibo.shell.pipeline.openOnGitHub', '{{heading}} · open on GitHub', { heading })}
        </DropdownMenuLabel>
        {[row, ...row.linked].map((entry) => {
          const url = (checks && entry.checksUrl) || entry.prUrl
          const repo = REPO.exec(entry.prUrl ?? '')?.[1]
          const ci = ciCell(entry.card.ci, t)
          const review = reviewCell(entry.card.review, t)
          const state = mergedCell(entry.prState, t)
          return (
            <DropdownMenuItem
              key={entry.key}
              disabled={!url}
              onSelect={() => {
                if (url) {
                  onOpenUrl(url)
                }
              }}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">
                  <span className="font-mono">{entry.card.pr?.label}</span>{' '}
                  <span className="text-muted-foreground">{repo ?? entry.card.id}</span>
                </span>
                <span className="flex min-w-0 gap-x-2 text-xs text-muted-foreground">
                  {state ? <span className={state.className}>{state.label}</span> : null}
                  {ci ? (
                    <span className={cn('truncate', ci.className)}>
                      {t('quibo.shell.pipeline.checksResult', 'Checks: {{result}}', {
                        result: checksLabel(entry, t) ?? ci.label
                      })}
                    </span>
                  ) : null}
                  {review ? <span className={review.className}>{review.label}</span> : null}
                </span>
              </span>
              <ExternalLink />
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
