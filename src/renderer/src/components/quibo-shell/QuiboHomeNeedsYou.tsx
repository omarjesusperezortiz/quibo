import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboOrgSnapshot } from '../../../../shared/quibo/control-room-types'
import { relativeAge } from './quibo-relative-age'
import { botQuestionTitle, type QuiboBotQuestion } from './quibo-bot-questions'
import type { QuiboSourcedApproval, QuiboWorkItems } from './quibo-work-items'
import { QuiboHomeCard, QuiboHomeCardNote, QuiboHomeRow } from './QuiboHomeCard'
import { QuiboSourceActionButton } from './QuiboSourceActionButton'
import { formatComputerName } from './QuiboTopBar'

const PREVIEW_COUNT = 5

export function QuiboHomeNeedsYou({
  workItems: { approvals, gateTickets, needsHumanTickets },
  questions,
  count,
  read,
  snapshot,
  showComputer,
  busyActionId,
  onApprove,
  onOpen
}: {
  workItems: QuiboWorkItems
  questions: readonly QuiboBotQuestion[]
  count: number
  /** False when the organisation's items are not known, so nothing is called clear. */
  read: boolean
  snapshot: QuiboOrgSnapshot | null
  showComputer: boolean
  busyActionId: string | null
  onApprove: (approval: QuiboSourcedApproval) => void
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const shownQuestions = questions.slice(0, PREVIEW_COUNT)
  const shownApprovals = approvals.slice(0, PREVIEW_COUNT - shownQuestions.length)
  const shownTickets = gateTickets.slice(
    0,
    PREVIEW_COUNT - shownQuestions.length - shownApprovals.length
  )
  const hidden =
    questions.length +
    approvals.length +
    gateTickets.length -
    shownQuestions.length -
    shownApprovals.length -
    shownTickets.length
  const title = (cardId: string, text: string): React.ReactNode => (
    <>
      <span className="font-mono text-xs text-muted-foreground">{cardId}</span>{' '}
      <span className="font-medium">{text}</span>
    </>
  )
  const detail = (
    text: string,
    at: string,
    source: QuiboSourcedApproval['source']
  ): React.ReactNode =>
    [
      text,
      relativeAge(t, at),
      showComputer && source ? formatComputerName(source.computerName) : null
    ]
      .filter(Boolean)
      .join(' · ')
  return (
    <QuiboHomeCard
      title={t('quibo.shell.nav.needsYou', 'Needs you')}
      count={
        <span className="text-status-warning-text tabular-nums">
          {read || count > 0 ? count : '–'}
        </span>
      }
      link={t('quibo.shell.home.seeAll', 'See all')}
      onOpen={onOpen}
    >
      {questions.length === 0 && approvals.length === 0 && needsHumanTickets.length === 0 ? (
        <QuiboHomeCardNote>
          {read
            ? t(
                'quibo.shell.home.allClear',
                'All clear — nothing is waiting for your approval right now.'
              )
            : snapshot === null
              ? t('quibo.shell.home.attentionLoading', 'Reading what is waiting for you…')
              : t('quibo.shell.home.attentionUnread', 'Could not read what is waiting for you.')}
        </QuiboHomeCardNote>
      ) : (
        <ul className="divide-y divide-border">
          {shownQuestions.map(({ key, bot, item }) => (
            <QuiboHomeRow
              key={key}
              title={<span className="font-medium">{botQuestionTitle(item)}</span>}
              detail={[bot.name, item.title].join(' · ')}
              onOpen={onOpen}
            />
          ))}
          {shownApprovals.map((item) => (
            <QuiboHomeRow
              key={item.key}
              title={title(item.cardId, item.ticketTitle)}
              detail={detail(item.summary, item.createdAt, item.source)}
              onOpen={onOpen}
            >
              {item.canDecide ? (
                <QuiboSourceActionButton
                  source={item.source}
                  disabled={busyActionId === item.key}
                  onClick={() => onApprove(item)}
                  className="relative rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {busyActionId === item.key
                    ? t('quibo.shell.saving', 'Saving…')
                    : t('quibo.shell.approve', 'Approve')}
                </QuiboSourceActionButton>
              ) : null}
            </QuiboHomeRow>
          ))}
          {shownTickets.map((ticket) => (
            <QuiboHomeRow
              key={ticket.key}
              title={title(ticket.cardId, ticket.title)}
              detail={detail(ticket.reason || ticket.status, ticket.updatedAt, ticket.source)}
              onOpen={onOpen}
            />
          ))}
        </ul>
      )}
      {hidden > 0 ? (
        <p className="px-1.5 pt-2 text-xs text-muted-foreground">
          {t('quibo.shell.home.more', 'and {{number}} more', { number: hidden })}
        </p>
      ) : null}
    </QuiboHomeCard>
  )
}
