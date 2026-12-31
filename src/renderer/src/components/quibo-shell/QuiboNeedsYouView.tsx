import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { formatComputerName } from './QuiboTopBar'
import { QuiboBotQuestionRow } from './QuiboBotQuestionRow'
import { QuiboAnsweredList } from './QuiboAnsweredList'
import { QuiboNeedsYouTabs, type QuiboNeedsYouTab } from './QuiboNeedsYouTabs'
import { QuiboNeedsYouAnswer } from './QuiboNeedsYouAnswer'
import { QuiboRejectNote } from './QuiboRejectNote'
import { QuiboSourceActionButton } from './QuiboSourceActionButton'
import { checkedHttpsUrl, openCheckedUrl } from './quibo-https-url'
import type { QuiboBotQuestion } from './quibo-bot-questions'
import type { QuiboSourcedApproval, QuiboSourcedTicket, QuiboWorkItems } from './quibo-work-items'
import type { QuiboShellState } from './use-quibo-shell-state'
import type { Bot } from '../../../../shared/bot-types'
import type { QuiboOrgSnapshot, QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'

/** An item to show; a new object asks again, also for the same item. */
export type QuiboNeedsYouRequest = {
  key: string
  /** A bot's item, which may no longer wait. */
  question?: { bot: Bot; uid: string }
}

const NO_QUESTIONS: readonly QuiboBotQuestion[] = []

type QuiboNeedsYouViewProps = {
  request?: QuiboNeedsYouRequest | null
  activeOrg: QuiboOrgSummary | null
  snapshot: QuiboOrgSnapshot | null
  workItems: QuiboWorkItems
  /** What the organisation's bots ask. */
  questions?: readonly QuiboBotQuestion[]
  /** The computers whose engines are shown; null for this one. */
  environmentIds: readonly (string | null)[]
  showComputer: boolean
  busyActionId: string | null
  actionNotice: string | null
  onDecide: (
    approval: QuiboSourcedApproval,
    decision: 'approved' | 'rejected',
    note?: string
  ) => void
  onLaunchTicket: (ticket: QuiboSourcedTicket) => void
  onAnswerTicket: QuiboShellState['answerTicket']
  onRefresh: () => void
}

export function QuiboNeedsYouView({
  request = null,
  activeOrg,
  snapshot,
  workItems,
  questions = NO_QUESTIONS,
  environmentIds,
  showComputer,
  busyActionId,
  actionNotice,
  onDecide,
  onLaunchTicket,
  onAnswerTicket,
  onRefresh
}: QuiboNeedsYouViewProps): React.JSX.Element {
  const t = useTranslate()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [answeringId, setAnsweringId] = useState<string | null>(null)
  const { approvals, gateTickets, answered } = workItems
  const [tab, setTab] = useState<QuiboNeedsYouTab>('waiting')
  const [shownRequest, setShownRequest] = useState<QuiboNeedsYouRequest | null>(null)
  if (request !== shownRequest) {
    setShownRequest(request)
    setExpandedId(request?.key ?? null)
    setTab('waiting')
  }
  const requestedRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    requestedRef.current?.scrollIntoView({ block: 'nearest' })
    requestedRef.current?.focus({ preventScroll: true })
  }, [request])
  // One opened from a chat shows even when it is answered or another organisation's.
  const asked = shownRequest?.question
  const extra =
    asked && !questions.some(({ key }) => key === shownRequest.key)
      ? { key: shownRequest.key, bot: asked.bot, uid: asked.uid, item: null }
      : null
  const rows = [
    ...(extra && expandedId === extra.key ? [extra] : []),
    ...questions.map((question) => ({ ...question, uid: question.item.uid }))
  ]
  const answers = ({ status, source, heldBy }: QuiboSourcedTicket): boolean =>
    status === 'needs-owner' && source !== null && !heldBy && snapshot?.actorRole !== 'viewer'
  const rowProps = (key: string): React.ComponentProps<'div'> => {
    const requested = request?.key === key
    return {
      ref: requested ? requestedRef : undefined,
      tabIndex: requested ? -1 : undefined,
      'aria-current': requested || undefined,
      className: `flex shrink-0 flex-col gap-2.5 rounded-[10px] border bg-[#131316] p-4 outline-none ${
        requested ? 'border-ring' : 'border-[#232327]'
      }`
    }
  }

  return (
    <div
      data-testid="quibo-needs-you-view"
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scrollbar-sleek bg-[#0b0b0c] p-5 text-[#ececef]"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.02em]">
            {t('quibo.shell.nav.needsYou', 'Needs you')}
          </h1>
          <p className="mt-0.5 text-[12.5px] text-(--quibo-faint)">
            {activeOrg
              ? t(
                  'quibo.shell.needsYou.subtitle',
                  'Approvals, spec reviews, and agent questions for {{organisation}}',
                  { organisation: activeOrg.name }
                )
              : t(
                  'quibo.shell.needsYou.subtitleNoOrg',
                  'Approvals, spec reviews, and agent questions for this organisation'
                )}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#232327] bg-[#131316] px-2.5 py-1.5 text-[12px] text-[#a1a1aa] hover:border-[#2f2f36] hover:text-[#ececef]"
        >
          <RefreshCw className="size-3.5" />
          {t('quibo.shell.refresh', 'Refresh')}
        </button>
      </div>

      {actionNotice ? (
        <div className="rounded-lg border border-[#2f2f36] bg-[#131316] px-3.5 py-2 text-[12px] text-[#ececef]">
          {actionNotice}
        </div>
      ) : null}

      {snapshot?.error ? (
        <div className="rounded-lg border border-[#f59e0b]/30 bg-[#f59e0b]/10 px-4 py-3 text-[12.5px] text-[#ececef]">
          {snapshot.error}
        </div>
      ) : null}

      <QuiboNeedsYouTabs
        tab={tab}
        waiting={questions.length + approvals.length + gateTickets.length}
        onChange={setTab}
      />

      {tab === 'answered' ? (
        activeOrg ? (
          <QuiboAnsweredList
            orgName={activeOrg.name}
            environmentIds={environmentIds}
            approvals={answered}
            // An item that no longer waits is when there is a new answer to read.
            revision={[...approvals, ...gateTickets].map(({ key }) => key).join(' ')}
          />
        ) : null
      ) : rows.length === 0 && approvals.length === 0 && gateTickets.length === 0 ? (
        snapshot?.error ? null : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-[10px] border border-[#232327] bg-[#131316] p-10 text-center">
            <CheckCircle2 className="size-7 text-[#34d399]" />
            <div className="text-[14px] font-medium text-[#ececef]">
              {t('quibo.shell.needsYou.empty', 'Nothing needs you right now')}
            </div>
            <div className="max-w-md text-[12.5px] text-(--quibo-faint)">
              {t(
                'quibo.shell.needsYou.emptyHint',
                'When an agent asks a question, opens a spec for approval, or waits for a merge gate, it will appear here.'
              )}
            </div>
          </div>
        )
      ) : (
        <div className="flex flex-col gap-2.5">
          {rows.map(({ key, bot, uid, item }) => (
            <QuiboBotQuestionRow
              key={key}
              bot={bot}
              uid={uid}
              item={item}
              open={expandedId === key}
              onToggle={() => setExpandedId(expandedId === key ? null : key)}
              rowProps={rowProps(key)}
            />
          ))}
          {approvals.map((item) => {
            const isExpanded = expandedId === item.key
            return (
              <div key={item.key} {...rowProps(item.key)}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#ececef]">
                      <span className="size-2 shrink-0 rounded-full bg-[#f59e0b]" />
                      <span className="font-mono text-[12px] text-(--quibo-faint)">
                        {item.cardId}
                      </span>
                      <span className="truncate">{item.ticketTitle}</span>
                      {showComputer && item.source ? (
                        <span className="shrink-0 rounded border border-[#232327] bg-[#18181c] px-1.5 py-0.5 font-mono text-[10px] text-[#a1a1aa]">
                          {formatComputerName(item.source.computerName)}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[12.5px] text-[#a1a1aa]">{item.summary}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.key)}
                      className="rounded-md border border-[#2f2f36] bg-[#1c1c20] px-2.5 py-1.5 text-[12px] font-medium text-[#ececef] hover:bg-[#222226]"
                    >
                      {isExpanded
                        ? t('quibo.shell.needsYou.hideDetails', 'Hide details')
                        : t('quibo.shell.review', 'Review')}
                    </button>
                    {item.canDecide ? (
                      <>
                        <QuiboSourceActionButton
                          source={item.source}
                          disabled={busyActionId === item.key}
                          aria-expanded={rejectingId === item.key}
                          onClick={() => setRejectingId(rejectingId === item.key ? null : item.key)}
                          className="rounded-md border border-[#2f2f36] bg-[#1c1c20] px-2.5 py-1.5 text-[12px] font-medium text-[#a1a1aa] hover:text-[#ececef] disabled:opacity-50"
                        >
                          {t('quibo.shell.needsYou.reject', 'Reject')}
                        </QuiboSourceActionButton>
                        <QuiboSourceActionButton
                          source={item.source}
                          disabled={busyActionId === item.key}
                          onClick={() => onDecide(item, 'approved')}
                          className="rounded-md bg-[#ececef] px-3 py-1.5 text-[12px] font-semibold text-[#0b0b0c] hover:opacity-90 disabled:opacity-50"
                        >
                          {busyActionId === item.key
                            ? t('quibo.shell.saving', 'Saving…')
                            : t('quibo.shell.approve', 'Approve')}
                        </QuiboSourceActionButton>
                      </>
                    ) : null}
                  </div>
                </div>
                {item.canDecide && rejectingId === item.key ? (
                  <QuiboRejectNote
                    disabled={busyActionId === item.key}
                    onReject={(note) => onDecide(item, 'rejected', note)}
                    onCancel={() => setRejectingId(null)}
                  />
                ) : null}
                {isExpanded && item.ticket?.body ? (
                  <pre className="max-h-60 overflow-y-auto scrollbar-sleek rounded-md border border-[#1c1c20] bg-[#101012] p-3 font-mono text-[11.5px] whitespace-pre-wrap text-[#a1a1aa]">
                    {item.ticket.body}
                  </pre>
                ) : null}
              </div>
            )
          })}

          {gateTickets.map((ticket) => {
            const isExpanded = expandedId === ticket.key
            const prUrl = checkedHttpsUrl(ticket.facts?.prUrl)
            return (
              <div key={ticket.key} {...rowProps(ticket.key)}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#ececef]">
                      <span className="size-2 shrink-0 rounded-full bg-[#f59e0b]" />
                      <span className="font-mono text-[12px] text-(--quibo-faint)">
                        {ticket.cardId}
                      </span>
                      <span className="truncate">{ticket.title}</span>
                      {showComputer && ticket.source ? (
                        <span className="shrink-0 rounded border border-[#232327] bg-[#18181c] px-1.5 py-0.5 font-mono text-[10px] text-[#a1a1aa]">
                          {formatComputerName(ticket.source.computerName)}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[12.5px] text-[#a1a1aa]">
                      {ticket.reason ||
                        t(
                          'quibo.shell.needsYou.waitingOnGate',
                          'Waiting on human gate ({{status}})',
                          { status: ticket.status }
                        )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : ticket.key)}
                      className="rounded-md border border-[#2f2f36] bg-[#1c1c20] px-2.5 py-1.5 text-[12px] font-medium text-[#ececef] hover:bg-[#222226]"
                    >
                      {isExpanded
                        ? t('quibo.shell.needsYou.hideSpec', 'Hide spec')
                        : t('quibo.shell.needsYou.viewSpec', 'View spec')}
                    </button>
                    {prUrl ? (
                      <Button variant="outline" size="xs" onClick={() => openCheckedUrl(prUrl)}>
                        {t('quibo.shell.needsYou.openPullRequest', 'Open pull request')}
                      </Button>
                    ) : null}
                    {answers(ticket) ? (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-expanded={answeringId === ticket.key}
                        onClick={() =>
                          setAnsweringId(answeringId === ticket.key ? null : ticket.key)
                        }
                      >
                        {t('quibo.shell.answer.open', 'Answer')}
                      </Button>
                    ) : null}
                    {ticket.status === 'needs-owner' ? (
                      <QuiboSourceActionButton
                        source={ticket.source}
                        disabled={busyActionId === ticket.key}
                        onClick={() => onLaunchTicket(ticket)}
                        className="rounded-md bg-[#ececef] px-3 py-1.5 text-[12px] font-semibold text-[#0b0b0c] hover:opacity-90 disabled:opacity-50"
                      >
                        {busyActionId === ticket.key
                          ? t('quibo.shell.needsYou.launching', 'Launching…')
                          : t('quibo.shell.needsYou.resume', 'Resume')}
                      </QuiboSourceActionButton>
                    ) : null}
                  </div>
                </div>
                {answers(ticket) && answeringId === ticket.key ? (
                  <QuiboNeedsYouAnswer
                    ticket={ticket}
                    syncedAt={snapshot?.syncedAt ?? null}
                    state={{ busyActionId, actionNotice, answerTicket: onAnswerTicket }}
                  />
                ) : null}
                {isExpanded && ticket.body ? (
                  <pre className="max-h-60 overflow-y-auto scrollbar-sleek rounded-md border border-[#1c1c20] bg-[#101012] p-3 font-mono text-[11.5px] whitespace-pre-wrap text-[#a1a1aa]">
                    {ticket.body}
                  </pre>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
