import type React from 'react'
import { useId, useState } from 'react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { messageCloudSessionRpc } from './quibo-cloud-session-client'
import { cloudSessionName } from './quibo-cloud-session-status'
import { QuiboCloudSessionDialog } from './QuiboCloudSessionDialog'
import type { QuiboTicketCloudSession } from './use-quibo-cloud-sessions'

export function QuiboMessageCloudSessionDialog({
  cloud: { session, computer },
  ...dialog
}: {
  cloud: QuiboTicketCloudSession
  onDone: () => void
  onClose: () => void
  onReturnFocus: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const [text, setText] = useState('')
  return (
    <QuiboCloudSessionDialog
      {...dialog}
      title={t('quibo.shell.cloud.messageTitle', 'Message {{name}}', {
        name: cloudSessionName(session, t)
      })}
      description={
        session.live?.state === 'waiting'
          ? t(
              'quibo.shell.cloud.messageWaiting',
              'Delivered after you approve on claude.ai. A message will not unblock it.'
            )
          : t('quibo.shell.cloud.messageHint', 'Claude reads it when it finishes its current turn.')
      }
      action={t('quibo.shell.cloud.send', 'Send')}
      busyLabel={t('quibo.shell.cloud.sending', 'Sending…')}
      ready={text.trim() !== ''}
      onSubmit={() => messageCloudSessionRpc(computer.target, session.id, text)}
    >
      {(busy) => (
        <div className="space-y-1.5">
          <Label htmlFor={id}>{t('quibo.shell.cloud.message', 'Message')}</Label>
          <Textarea
            id={id}
            autoFocus
            rows={5}
            maxLength={20_000}
            value={text}
            disabled={busy}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
      )}
    </QuiboCloudSessionDialog>
  )
}
