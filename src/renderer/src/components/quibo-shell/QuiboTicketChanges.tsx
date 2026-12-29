import type React from 'react'
import { useState } from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { parseQuiboPullRequestUrl } from '../../../../shared/quibo/ticket-changes'
import { TicketChangesView } from '../quibo-tickets/TicketChangesView'
import { useTicketChanges, type TicketChangesQuestion } from '../quibo-tickets/use-ticket-changes'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { rowPullRequests } from './quibo-row-pull-requests'
import { mergedCell } from './QuiboPipelineRow'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { changesToPick } from './quibo-ticket-change-choices'

function Changes({
  question,
  onOpenUrl
}: {
  question: TicketChangesQuestion
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  return (
    <TicketChangesView
      state={useTicketChanges(question)}
      prUrl={question.prUrl}
      onOpenUrl={onOpenUrl}
    />
  )
}

/** The ticket's diff and diagrams, read while shown; one pull request at a time. */
export function QuiboTicketChanges({
  question,
  row,
  onOpenUrl
}: {
  question: TicketChangesQuestion
  row: QuiboPipelineRow | null
  onOpenUrl: (url: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [pickedUrl, setPickedUrl] = useState<string | null>(null)
  const pulls = row ? rowPullRequests(row) : []
  const choices = changesToPick(question, pulls)
  const shown = choices.find(({ prUrl }) => prUrl === pickedUrl) ?? question
  return (
    <>
      {choices.length > 1 ? (
        <div className="px-4 pt-4">
          <Select value={shown.prUrl ?? ''} onValueChange={setPickedUrl}>
            <SelectTrigger
              size="sm"
              className="max-w-full"
              aria-label={t('quibo.ticket.changes.pullRequest', 'Pull request')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
              {choices.map(({ prUrl }) => {
                const pull = parseQuiboPullRequestUrl(prUrl)
                const state = pulls.find(({ url }) => url === prUrl)?.state ?? null
                const stateLabel = mergedCell(state, t)?.label
                return prUrl && pull ? (
                  <SelectItem key={prUrl} value={prUrl}>
                    {pull.repo} #{pull.number}
                    {stateLabel ? (
                      <span className="text-muted-foreground">{stateLabel}</span>
                    ) : null}
                  </SelectItem>
                ) : null
              })}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <Changes
        key={JSON.stringify([shown.environmentId, shown.workspaceId, shown.prUrl])}
        question={shown}
        onOpenUrl={onOpenUrl}
      />
    </>
  )
}
