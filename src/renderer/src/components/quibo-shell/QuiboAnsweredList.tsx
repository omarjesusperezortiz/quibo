import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboAnsweredApproval } from '../../../../shared/quibo/control-room-types'
import { relativeAge } from './quibo-relative-age'
import { QuiboStatePill } from './QuiboStatePill'

/** The approvals people gave or refused, to read back. */
export function QuiboAnsweredList({
  answered
}: {
  /** Undefined when the computer does not say. */
  answered: readonly QuiboAnsweredApproval[] | undefined
}): React.JSX.Element {
  const t = useTranslate()
  if (!answered?.length) {
    return (
      <p
        role="status"
        className="rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground"
      >
        {answered
          ? t('quibo.shell.needsYou.answeredNone', 'No approval was answered yet.')
          : t(
              'quibo.shell.needsYou.answeredUnread',
              'Could not read the answers. That computer may need a newer version of Quibo.'
            )}
      </p>
    )
  }
  return (
    <ul
      data-testid="quibo-answered"
      className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
    >
      {answered.map(({ id, cardId, ticketTitle, step, decision, note, decidedAt }) => (
        <li key={id} className="flex items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px]">
              <span className="font-mono text-xs text-muted-foreground">{cardId}</span>{' '}
              <span className="font-medium">{ticketTitle}</span>
            </p>
            <p className="mt-0.5 text-xs wrap-anywhere text-muted-foreground">
              {[step, decidedAt ? relativeAge(t, decidedAt) : null, note]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <QuiboStatePill tone={decision === 'approved' ? 'active' : 'problem'}>
            {decision === 'approved'
              ? t('quibo.shell.needsYou.approved', 'Approved')
              : t('quibo.shell.needsYou.rejected', 'Rejected')}
          </QuiboStatePill>
        </li>
      ))}
    </ul>
  )
}
