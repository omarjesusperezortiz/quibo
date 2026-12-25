import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { QuiboStatePill } from './QuiboStatePill'

/** A ticket nobody has launched yet. */
export function QuiboHeldTicketMark(): React.JSX.Element {
  const t = useTranslate()
  return (
    <QuiboStatePill tone="waiting">
      {t('quibo.shell.heldTicket', 'Waiting for Launch')}
    </QuiboStatePill>
  )
}
