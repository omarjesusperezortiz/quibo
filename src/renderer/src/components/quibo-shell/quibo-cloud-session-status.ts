import type { Translate } from '@/i18n/use-translate'
import type {
  QuiboCloudSession,
  QuiboCloudSessionStatus
} from '../../../../shared/quibo/cloud-session'
import type { QuiboStateTone } from './quibo-state-tone'

export function cloudSessionStatusLabel(status: QuiboCloudSessionStatus, t: Translate): string {
  switch (status) {
    case 'branch':
      return t('quibo.shell.cloud.statusBranch', 'Branch pushed')
    case 'draft':
      return t('quibo.shell.cloud.statusDraft', 'Draft PR')
    case 'open':
      return t('quibo.shell.cloud.statusOpen', 'PR open')
    case 'merged':
      return t('quibo.shell.cloud.statusMerged', 'PR merged')
    case 'closed':
      return t('quibo.shell.cloud.statusClosed', 'PR closed')
    case 'unknown':
      return t('quibo.shell.cloud.statusUnknown', 'Unknown')
  }
}

export const cloudSessionName = (session: QuiboCloudSession, t: Translate): string =>
  session.title || t('quibo.shell.factory.openCloudSession', 'Cloud session')

/** What the session does now, else how far its branch got. */
export function cloudSessionState(
  { live, status }: Pick<QuiboCloudSession, 'live' | 'status'>,
  t: Translate
): { label: string; tone: QuiboStateTone } {
  switch (live?.state) {
    case 'starting':
      return { label: t('quibo.shell.cloud.stateStarting', 'Starting'), tone: 'neutral' }
    case 'never-started':
      return { label: t('quibo.shell.cloud.stateNeverStarted', 'Never started'), tone: 'problem' }
    case 'running':
      return { label: t('quibo.shell.cloud.stateRunning', 'Running'), tone: 'active' }
    case 'background':
      return { label: t('quibo.shell.cloud.stateBackground', 'In background'), tone: 'background' }
    case 'idle':
      return { label: t('quibo.shell.cloud.stateIdle', 'Idle'), tone: 'neutral' }
    case 'waiting':
      return { label: t('quibo.shell.cloud.stateWaiting', 'Needs permission'), tone: 'waiting' }
    case 'error':
      return { label: t('quibo.shell.cloud.stateError', 'Failed'), tone: 'problem' }
    case undefined:
      return { label: cloudSessionStatusLabel(status, t), tone: 'neutral' }
  }
}

/** The moments of a session a ticket's activity names; what it does in between is on claude.ai. */
export function cloudSessionMoments(session: QuiboCloudSession, t: Translate): [string, string][] {
  const name = cloudSessionName(session, t)
  const moments = (session.live?.events ?? []).flatMap(({ event, at, background }) => {
    const text =
      event === 'PermissionRequest'
        ? t('quibo.shell.cloud.askedPermission', '{{name}} asked for permission', { name })
        : event === 'StopFailure'
          ? t('quibo.shell.cloud.failed', '{{name}} failed', { name })
          : event === 'Stop' && !background
            ? t('quibo.shell.cloud.finished', '{{name}} finished', { name })
            : null
    return text ? [[text, new Date(at).toISOString()] satisfies [string, string]] : []
  })
  return [
    [t('quibo.shell.cloud.launched', '{{name}} launched', { name }), session.recordedAt],
    ...moments
  ]
}
