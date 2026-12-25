import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { relaunchCloudSessionRpc } from './quibo-cloud-session-client'
import { cloudSessionName } from './quibo-cloud-session-status'
import { QuiboCloudSessionDialog } from './QuiboCloudSessionDialog'
import type { QuiboTicketCloudSession } from './use-quibo-cloud-sessions'

export function QuiboRelaunchCloudSessionDialog({
  cloud: { session, computer },
  ...dialog
}: {
  cloud: QuiboTicketCloudSession
  onDone: () => void
  onClose: () => void
  onReturnFocus: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <QuiboCloudSessionDialog
      {...dialog}
      title={t('quibo.shell.cloud.relaunchTitle', 'Relaunch {{name}}?', {
        name: cloudSessionName(session, t)
      })}
      description={t(
        'quibo.shell.cloud.relaunchHint',
        'This starts a new session with the same task. The old one keeps going until you stop it on claude.ai.'
      )}
      action={t('quibo.shell.cloud.relaunchAction', 'Relaunch')}
      busyLabel={t('quibo.shell.cloud.launching', 'Launching…')}
      onSubmit={() => relaunchCloudSessionRpc(computer.target, session.id)}
    />
  )
}
