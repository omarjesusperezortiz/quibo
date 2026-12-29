import type React from 'react'
import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboAnsweredApproval } from '../../../../shared/quibo/control-room-types'
import type { QuiboTicketAnswer } from '../../../../shared/quibo/ticket-answers'
import { relativeAge } from './quibo-relative-age'
import { stepName } from './quibo-step-name'
import { QuiboStatePill } from './QuiboStatePill'
import { useQuiboTicketAnswers, type QuiboReadAnswers } from './use-quibo-ticket-answers'

const MAX_SHOWN = 50

type Item =
  | { kind: 'approval'; at: string | null; approval: QuiboAnsweredApproval }
  | { kind: 'answer'; at: string; answer: QuiboTicketAnswer }

function newestFirst(
  approvals: readonly QuiboAnsweredApproval[],
  answers: readonly QuiboTicketAnswer[]
): Item[] {
  const items: Item[] = [
    ...answers.map((answer) => ({ kind: 'answer' as const, at: answer.answeredAt, answer })),
    ...approvals.map((approval) => ({
      kind: 'approval' as const,
      at: approval.decidedAt,
      approval
    }))
  ]
  // Approvals without a time keep their order, after the ones that have it.
  return items.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')).slice(0, MAX_SHOWN)
}

function Row({
  cardId,
  title,
  detail,
  answer,
  pill
}: {
  cardId: string
  title: string
  detail: readonly (string | null)[]
  answer?: string
  pill: React.ReactNode
}): React.JSX.Element {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px]">
          <span className="font-mono text-xs text-muted-foreground">{cardId}</span>{' '}
          <span className="font-medium">{title}</span>
        </p>
        <p className="mt-0.5 line-clamp-3 text-xs wrap-anywhere text-muted-foreground">
          {detail.filter(Boolean).join(' · ')}
        </p>
        {answer ? <p className="mt-0.5 line-clamp-3 text-xs wrap-anywhere">{answer}</p> : null}
      </div>
      {pill}
    </li>
  )
}

function Notice({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <p
      role="status"
      className="rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground"
    >
      {children}
    </p>
  )
}

function MissingAnswers({
  missing
}: {
  missing: NonNullable<QuiboReadAnswers['missing']>
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Notice>
      {missing === 'needs-update'
        ? t(
            'quibo.shell.needsYou.answersNeedUpdate',
            'Update Quibo’s engine to also see what you answered to agents’ questions.'
          )
        : t(
            'quibo.shell.needsYou.answersUnread',
            'What you answered to agents’ questions could not be read.'
          )}
    </Notice>
  )
}

/** What people approved, refused or answered, to read back. */
export function QuiboAnsweredList({
  orgName,
  environmentIds,
  approvals,
  revision
}: {
  orgName: string
  environmentIds: readonly (string | null)[]
  /** Undefined when the computer does not say. */
  approvals: readonly QuiboAnsweredApproval[] | undefined
  revision: string
}): React.JSX.Element {
  const t = useTranslate()
  const read = useQuiboTicketAnswers(orgName, environmentIds, revision)
  const items = useMemo(() => newestFirst(approvals ?? [], read?.answers ?? []), [approvals, read])
  return (
    <div className="flex flex-col gap-2.5">
      {approvals ? null : (
        <Notice>
          {t(
            'quibo.shell.needsYou.answeredUnread',
            'Could not read the approvals. That computer may need a newer version of Quibo.'
          )}
        </Notice>
      )}
      {read?.missing ? <MissingAnswers missing={read.missing} /> : null}
      {items.length > 0 ? (
        <ul
          data-testid="quibo-answered"
          className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
        >
          {items.map((item) =>
            item.kind === 'answer' ? (
              <Row
                key={item.answer.id}
                cardId={`T-${item.answer.ticketNumber}`}
                title={item.answer.ticketTitle}
                detail={[item.answer.question, relativeAge(t, item.at)]}
                answer={item.answer.answer}
                pill={
                  <QuiboStatePill tone="active">
                    {t('quibo.shell.needsYou.answered', 'Answered')}
                  </QuiboStatePill>
                }
              />
            ) : (
              <Row
                key={item.approval.id}
                cardId={item.approval.cardId}
                title={item.approval.ticketTitle}
                detail={[
                  item.approval.step ? stepName(item.approval.step) : null,
                  item.at ? relativeAge(t, item.at) : null,
                  item.approval.note
                ]}
                pill={
                  <QuiboStatePill
                    tone={item.approval.decision === 'approved' ? 'active' : 'problem'}
                  >
                    {item.approval.decision === 'approved'
                      ? t('quibo.shell.needsYou.approved', 'Approved')
                      : t('quibo.shell.needsYou.rejected', 'Rejected')}
                  </QuiboStatePill>
                }
              />
            )
          )}
        </ul>
      ) : approvals && read && !read.missing ? (
        <Notice>
          {t('quibo.shell.needsYou.answeredNone', 'You have not answered anything yet.')}
        </Notice>
      ) : null}
    </div>
  )
}
