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

export type CloudSessionActivity = {
  key: string
  at: number
  text: string
  detail: string | null
  tone: QuiboStateTone
}

/** Everything a session reported, in plain words, oldest first. */
export function cloudSessionActivity(
  { live, recordedAt }: Pick<QuiboCloudSession, 'live' | 'recordedAt'>,
  t: Translate
): CloudSessionActivity[] {
  const told = (live?.events ?? []).flatMap((entry, index) => {
    const { event, at, tool, command, background } = entry
    const say = (text: string, tone: QuiboStateTone = 'active', detail = command ?? null) => [
      { key: `${index}:${at}`, at, text, detail, tone }
    ]
    const asked = [tool, command].filter(Boolean).join(' · ') || null
    switch (event) {
      case 'SessionStart':
        return say(t('quibo.shell.cloud.eventStarted', 'Session started'))
      case 'UserPromptSubmit':
        return say(t('quibo.shell.cloud.eventPrompt', 'Prompt received'))
      case 'PostToolUse':
        return tool === 'Bash'
          ? say(t('quibo.shell.cloud.eventCommand', 'Ran a command'))
          : tool === 'Edit' || tool === 'Write' || tool === 'MultiEdit' || tool === 'NotebookEdit'
            ? say(t('quibo.shell.cloud.eventEdited', 'Edited a file'))
            : say(t('quibo.shell.cloud.eventTool', 'Used a tool'), 'active', asked)
      case 'PostToolUseFailure':
        return say(t('quibo.shell.cloud.eventToolFailed', 'A tool failed'), 'problem', asked)
      case 'PermissionRequest':
        return say(t('quibo.shell.cloud.eventAsked', 'Asked for permission'), 'waiting', asked)
      case 'PermissionDenied':
        return say(t('quibo.shell.cloud.eventDenied', 'Permission denied'), 'problem', asked)
      case 'Stop':
        return background
          ? say(
              t('quibo.shell.cloud.eventBackground', 'Waits for its background work'),
              'background'
            )
          : say(t('quibo.shell.cloud.eventFinished', 'Finished its turn'), 'neutral')
      case 'StopFailure':
        return say(t('quibo.shell.cloud.eventFailed', 'Stopped with an error'), 'problem')
      default:
        return []
    }
  })
  return [
    {
      key: 'launched',
      at: Date.parse(recordedAt),
      text: t('quibo.shell.cloud.eventLaunched', 'Launched by the workflow'),
      detail: null,
      tone: 'elsewhere'
    },
    ...told
  ]
}
