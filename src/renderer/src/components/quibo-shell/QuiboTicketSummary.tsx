import type React from 'react'
import { Globe } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboTicketSteps } from '../../../../shared/quibo/ticket-steps'
import { QuiboLinkedTickets } from './QuiboLinkedTickets'
import { PipelineGap } from './QuiboPipelineCells'
import { checksLabel } from './QuiboPipelinePullRequestMenu'
import {
  ciCell,
  mergedCell,
  reviewCell,
  StatusText,
  type QuiboPipelineRowActions
} from './QuiboPipelineRow'
import { QuiboTicketAgents, type QuiboStandingAgents } from './QuiboTicketAgents'
import type { QuiboNotionCard } from './QuiboTicketDescription'
import { QuiboTicketCard, QuiboTicketPill, QuiboTicketSection } from './QuiboTicketSection'
import { QuiboTicketStage } from './QuiboTicketStage'
import type { QuiboSourcedTicket } from './quibo-work-items'
import type { QuiboDrawerTicket } from './use-quibo-drawer-ticket'

const GITHUB_REPO = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/\d+$/

function PullRequests({
  detail: { row },
  onOpenUrl
}: { detail: QuiboDrawerTicket } & Pick<QuiboPipelineRowActions, 'onOpenUrl'>): React.JSX.Element {
  const t = useTranslate()
  const pr = row?.card.pr
  const previewUrl = row?.previewUrl
  const repo = GITHUB_REPO.exec(row?.prUrl ?? '')?.[1]
  const link = (url: string | null, content: React.ReactNode): React.ReactNode =>
    url ? (
      <Button variant="link" size="inlineText" onClick={() => onOpenUrl(url)}>
        {content}
      </Button>
    ) : (
      content
    )
  const ci = row ? ciCell(row.card.ci, t) : null
  const review = row ? reviewCell(row.card.review, t) : null
  return (
    <QuiboTicketSection
      id="pull-requests"
      title={t('quibo.shell.drawer.pullRequests', 'Pull requests')}
    >
      {row && pr ? (
        <QuiboTicketCard>
          <div className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono font-medium">{link(row.prUrl, pr.label)}</span>
            {repo ? <span className="truncate text-muted-foreground">{repo}</span> : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <QuiboTicketPill>
              {row.prState ? (
                <StatusText cell={mergedCell(row.prState, t)} />
              ) : (
                <span className="text-muted-foreground">
                  {t('quibo.shell.factory.prStateUnknown', 'State not known')}
                </span>
              )}
            </QuiboTicketPill>
            <QuiboTicketPill>
              <span className="text-muted-foreground">
                {t('quibo.shell.factory.columnCi', 'CI')}
              </span>
              {link(
                row.checksUrl,
                ci ? (
                  <StatusText cell={{ ...ci, label: checksLabel(row, t) ?? ci.label }} />
                ) : (
                  <PipelineGap gap={row.gaps.ci} />
                )
              )}
            </QuiboTicketPill>
            <QuiboTicketPill>
              <span className="text-muted-foreground">
                {t('quibo.shell.factory.columnReview', 'Review')}
              </span>
              {review ? <StatusText cell={review} /> : <PipelineGap gap={row.gaps.review} />}
            </QuiboTicketPill>
            {previewUrl ? (
              <Button variant="outline" size="xs" onClick={() => onOpenUrl(previewUrl)}>
                <Globe />
                {t('quibo.shell.factory.openPreview', 'Preview')}
              </Button>
            ) : null}
          </div>
        </QuiboTicketCard>
      ) : (
        <PipelineGap gap={row?.gaps.pr ?? null} />
      )}
    </QuiboTicketSection>
  )
}

/** What the drawer shows before it is expanded. */
export function QuiboTicketSummary({
  detail,
  steps,
  messages,
  cloudSessions,
  spec,
  card,
  agents,
  onOpenTicket,
  onOpenWorkflow,
  ...actions
}: {
  detail: QuiboDrawerTicket
  steps: QuiboTicketSteps | null
  messages: React.ReactNode
  cloudSessions: React.ReactNode
  spec: React.ReactNode
  card: QuiboNotionCard | null
  agents: QuiboStandingAgents
  onOpenTicket: (ticket: QuiboSourcedTicket) => void
  onOpenWorkflow: (ticket: QuiboSourcedTicket) => void
} & QuiboPipelineRowActions): React.JSX.Element {
  return (
    <>
      {spec}
      <QuiboTicketStage
        detail={detail}
        steps={steps}
        onOpenWorkflow={onOpenWorkflow}
        notionTask={card ? (card.result?.ok ? card.result.task : card.task) : null}
      />
      {detail.ticket ? (
        <>
          {messages}
          <PullRequests detail={detail} onOpenUrl={actions.onOpenUrl} />
          <QuiboLinkedTickets
            linked={detail.linked}
            onOpenTicket={onOpenTicket}
            onOpenUrl={actions.onOpenUrl}
          />
          <QuiboTicketAgents detail={detail} agents={agents} {...actions} />
          {cloudSessions}
        </>
      ) : null}
    </>
  )
}
