import type React from 'react'
import { useWorktreeActivityStatus } from '@/components/sidebar/workspace-card/activity/use-worktree-activity-status'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { getWorktreeStatusLabel } from '@/lib/workspace/activity/worktree-status'
import { isFreshNonDoneAgentStatus } from '../../../../shared/agent-status/contracts/agent-status-freshness'
import { getOrcaStatusLabel } from './orca-status-labels'
import { cloudSessionActivity, cloudSessionState } from './quibo-cloud-session-status'
import type { QuiboConversation } from './quibo-conversations'
import { useRecordedLastMessage } from './quibo-recorded-last-message'
import { agentStatusTone } from './quibo-state-tone'
import { QuiboAgentWaitingBadge } from './QuiboAgentWaitingBadge'
import { QuiboStatePill } from './QuiboStatePill'
import { useQuiboWorkspaceAgent } from './use-quibo-workspace-agent'

function WorkspaceState({ workspaceId }: { workspaceId: string }): React.JSX.Element {
  const status = useWorktreeActivityStatus(workspaceId)
  return (
    <QuiboStatePill tone={status === 'working' ? 'active' : 'neutral'}>
      {getWorktreeStatusLabel(status)}
    </QuiboStatePill>
  )
}

export function QuiboConversationState({
  conversation: { waiting, cloud, record, claimStatus, workspaceId }
}: {
  conversation: QuiboConversation
}): React.JSX.Element | null {
  const t = useTranslate()
  if (cloud) {
    const { label, tone } = cloudSessionState(cloud.session, t)
    return <QuiboStatePill tone={tone}>{label}</QuiboStatePill>
  }
  if (record) {
    return (
      <QuiboStatePill tone="neutral">
        {t('quibo.shell.ticketFilter.finished', 'Finished')}
      </QuiboStatePill>
    )
  }
  if (waiting) {
    return <QuiboAgentWaitingBadge />
  }
  if (claimStatus) {
    return (
      <QuiboStatePill tone={agentStatusTone(claimStatus)}>
        {getOrcaStatusLabel(claimStatus, t)}
      </QuiboStatePill>
    )
  }
  return workspaceId ? <WorkspaceState workspaceId={workspaceId} /> : null
}

type Line = { text: string; code?: boolean; muted?: boolean } | null

// One line shows no Markdown, so its marks would only be noise, like the line a check ends with.
const plain = (text: string): string =>
  text
    .replace(/^\s*VERDICT [0-9a-f]{12}: (?:PASS|FAIL)\s*$/gm, '')
    .replace(/[*`#]+/g, '')
    .trim()

function useLastLine(conversation: QuiboConversation): Line {
  const t = useTranslate()
  const { workspaceId, cloud, record, claimStatus } = conversation
  const entry = useQuiboWorkspaceAgent(workspaceId)?.entry
  const recorded = useRecordedLastMessage(conversation)
  const asks = (what: string): Line => ({
    text: t('quibo.shell.sessions.wantsToRun', 'wants to run {{command}}', { command: what }),
    code: true
  })
  if (cloud) {
    const { live } = cloud.session
    if (live?.state === 'waiting' && (live.command || live.tool)) {
      return asks(live.command || live.tool || '')
    }
    const last = live ? cloudSessionActivity(cloud.session, t).at(-1) : null
    return last
      ? { text: [last.text, last.detail].filter(Boolean).join(': ') }
      : { text: t('quibo.shell.sessions.cloudSilent', 'Read it on claude.ai.'), muted: true }
  }
  if (record) {
    return recorded ? { text: plain(recorded) } : null
  }
  if (entry) {
    // Without a tool these are the program's own words for what it waits on, not a command.
    if ((entry.state === 'blocked' || entry.state === 'waiting') && !entry.toolName) {
      return entry.toolInput && isFreshNonDoneAgentStatus(entry)
        ? {
            text: t('quibo.shell.sessions.waitsForYou', 'waits for you: {{reason}}', {
              reason: entry.toolInput
            })
          }
        : null
    }
    const doing = entry.toolInput || entry.toolName
    if (entry.state === 'working' && doing) {
      return { text: doing, code: true }
    }
    if ((entry.state === 'blocked' || entry.state === 'waiting') && entry.toolInput) {
      return entry.toolName === 'AskUserQuestion'
        ? { text: entry.toolInput }
        : asks(entry.toolInput)
    }
    const said = entry.lastAssistantMessageIsToolOutput ? null : entry.lastAssistantMessage
    if (said) {
      return { text: plain(said) }
    }
  }
  return workspaceId || !claimStatus
    ? null
    : {
        text: t(
          'quibo.shell.agents.noWorkspace',
          'No open workspace of this agent was found here.'
        ),
        muted: true
      }
}

/** What it said or did last, as far as anybody told. */
export function QuiboConversationLastLine({
  conversation,
  className
}: {
  conversation: QuiboConversation
  className?: string
}): React.JSX.Element | null {
  const line = useLastLine(conversation)
  return line ? (
    <span
      title={line.text}
      className={cn(
        'block min-w-0 text-xs break-words',
        line.code && 'font-mono',
        line.muted && 'text-muted-foreground',
        className
      )}
    >
      {line.text}
    </span>
  ) : null
}
