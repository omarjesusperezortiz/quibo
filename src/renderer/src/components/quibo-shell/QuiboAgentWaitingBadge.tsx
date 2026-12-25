import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { QuiboStatePill } from './QuiboStatePill'

/** An agent that holds its ticket but waits for a person. With a count, how many do. */
export function QuiboAgentWaitingBadge({ count }: { count?: number }): React.JSX.Element {
  const t = useTranslate()
  return (
    <QuiboStatePill tone="waiting">
      {count === undefined
        ? t('quibo.shell.agents.waiting', 'Waiting')
        : t('quibo.shell.agents.waitingCount', '{{count}} waiting', { count })}
    </QuiboStatePill>
  )
}
