import type React from 'react'
import { ArrowDownToLine, ExternalLink, SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageBackButton } from '@/components/ui/page-back-button'
import { useTranslate } from '@/i18n/use-translate'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { formatAgentTypeLabel } from '../../../../shared/agent-status/presentation/agent-type-label'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import { useNativeChatLiveSession } from '../native-chat/session/terminal/read/use-native-chat-live-session'
import { cloudSessionProblem, messageCloudSessionRpc } from './quibo-cloud-session-client'
import { cloudSessionActivity } from './quibo-cloud-session-status'
import type { QuiboConversation } from './quibo-conversations'
import { STATE_TEXT } from './quibo-state-tone'
import { bringLabel } from './QuiboCloudSessionActions'
import { QuiboConversationMessages } from './QuiboConversationMessages'
import { QuiboConversationLastLine, QuiboConversationState } from './QuiboConversationParts'
import { QuiboConversationReply } from './QuiboConversationReply'
import { TimeAgo } from './QuiboHealthTables'
import type { QuiboSessionActions } from './QuiboSessions'
import { formatComputerName } from './QuiboTopBar'
import { useQuiboWorkspaceAgent } from './use-quibo-workspace-agent'

function Note({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <p className="text-xs text-muted-foreground">{children}</p>
}

/** claude.ai keeps a cloud session's words; its computer only reports what it does. */
function CloudBody({
  conversation,
  cloud: { session, computer }
}: {
  conversation: QuiboConversation
  cloud: NonNullable<QuiboConversation['cloud']>
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <Note>
        {t(
          'quibo.shell.sessions.cloudBody',
          'Quibo sees what this session does. What it says is on claude.ai.'
        )}
      </Note>
      <ol className="flex flex-col gap-2">
        {cloudSessionActivity(session, t).map(({ key, at, text, detail, tone }) => (
          <li key={key} className="flex min-w-0 items-baseline gap-2 text-[13px]">
            <span aria-hidden className={`${STATE_TEXT[tone]} text-2xs`}>
              ●
            </span>
            <span className="shrink-0">{text}</span>
            {detail ? (
              <span className="truncate font-mono text-xs text-muted-foreground" title={detail}>
                {detail}
              </span>
            ) : null}
            <span className="ml-auto shrink-0 text-2xs text-muted-foreground">
              <TimeAgo at={new Date(at).toISOString()} />
            </span>
          </li>
        ))}
      </ol>
      <QuiboConversationReply
        agent={conversation.agent}
        waiting={session.live?.state === 'waiting'}
        onSend={(text) =>
          messageCloudSessionRpc(computer.target, session.id, text)
            .then(() => null)
            .catch((error: unknown) => cloudSessionProblem(error, t))
        }
      />
    </>
  )
}

function TranscriptBody({ conversation }: { conversation: QuiboConversation }): React.JSX.Element {
  const { agent, record, workspaceId, environmentId, computerName, waiting } = conversation
  const t = useTranslate()
  const live = useQuiboWorkspaceAgent(workspaceId)
  const session = live?.entry.providerSession
  const sessionId = record?.agentSessionId ?? session?.id ?? null
  const { messages, error, hasMore, loadingEarlier, loadEarlier, readPhase } =
    useNativeChatLiveSession({
      paneKey: live?.paneKey ?? '',
      agent: record?.agent ?? live?.agentType ?? 'claude',
      sessionId,
      transcriptPath: session?.transcriptPath,
      runtimeEnvironmentId: environmentId,
      enabled: sessionId !== null
    })
  const pane = live && parsePaneKey(live.activationPaneKey ?? live.paneKey)
  const computer = formatComputerName(computerName)
  return (
    <>
      {messages.length > 0 ? (
        <>
          {hasMore ? (
            <Button
              variant="ghost"
              size="xs"
              className="self-center"
              disabled={loadingEarlier}
              onClick={() => void loadEarlier()}
            >
              {t('quibo.shell.sessions.earlier', 'Show earlier messages')}
            </Button>
          ) : null}
          <QuiboConversationMessages messages={messages} />
        </>
      ) : (
        <Note>
          {sessionId === null
            ? record || !workspaceId
              ? t(
                  'quibo.shell.sessions.noTranscript',
                  'Nobody told Quibo where this conversation is.'
                )
              : t('quibo.shell.sessions.notStarted', 'The agent has not said anything yet.')
            : error || readPhase === 'awaiting'
              ? t(
                  'quibo.shell.sessions.elsewhere',
                  'This conversation is kept on {{computer}}. Quibo could not read it from here.',
                  { computer }
                )
              : readPhase === 'loading'
                ? t('quibo.shell.sessions.readingOne', 'Reading the conversation…')
                : t('quibo.shell.sessions.notStarted', 'The agent has not said anything yet.')}
        </Note>
      )}
      {live?.entry.state === 'working' ? (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <span aria-hidden className="size-1.5 rounded-full bg-[#34d399]" />
          {t('quibo.shell.sessions.isWorking', '{{agent}} is working…', { agent })}
        </p>
      ) : null}
      {waiting && live && live.entry.state !== 'done' ? (
        <QuiboConversationLastLine conversation={conversation} />
      ) : null}
      {pane && workspaceId && !live.entry.structuredHostOwned ? (
        <QuiboConversationReply
          agent={agent}
          waiting={waiting}
          onSend={(prompt) =>
            sendMessageToAgent({
              worktreeId: workspaceId,
              target: { kind: 'terminal', tabId: pane.tabId, leafId: pane.leafId },
              prompt
            }).then(({ status }) =>
              status === 'sent' || status === 'unconfirmed'
                ? null
                : status === 'permission' || status === 'approval-unseen'
                  ? t(
                      'quibo.shell.sessions.answerInTerminal',
                      'It waits for a permission. Answer that in its terminal first.'
                    )
                  : t(
                      'quibo.shell.sessions.notSent',
                      'The message was not sent. Open its terminal to write to it there.'
                    )
            )
          }
        />
      ) : null}
    </>
  )
}

function Fact({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** One session: what was said, and what it works on. */
export function QuiboConversationPage({
  conversation,
  onBack,
  backLabel,
  onOpenTicket,
  onOpenSession,
  onOpenCloudSession,
  onTeleport
}: {
  conversation: QuiboConversation
  onBack: () => void
  backLabel: string
  /** Absent where the ticket is already open. */
  onOpenTicket?: (engineId: string) => void
} & QuiboSessionActions): React.JSX.Element {
  const t = useTranslate()
  const { ticket, agent, step, computerName, cloud, record, workspaceId } = conversation
  const live = useQuiboWorkspaceAgent(workspaceId)
  const computer = formatComputerName(computerName)
  const place = cloud ? t('quibo.shell.sessions.claudeCloud', 'Claude cloud') : computer
  const subtitle = [cloud?.session.repo, cloud?.session.branch, place].filter(Boolean).join(' · ')
  const harness = record?.agent ?? live?.agentType
  const models = record?.models ?? [cloud?.session.model ?? live?.entry.model].filter(Boolean)
  const engineId = ticket?.engineId
  const ticketLine = ticket ? (
    <>
      <span className="shrink-0 font-mono text-xs text-muted-foreground">{ticket.id}</span>
      <span className="min-w-0 break-words">{ticket.title}</span>
    </>
  ) : null
  return (
    <div data-testid="quibo-conversation-page" className="@container flex min-w-0 flex-col gap-4">
      <header className="flex min-w-0 flex-wrap items-center gap-3">
        <PageBackButton label={backLabel} onBack={onBack} />
        <div className="min-w-40 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-lg font-semibold">{agent}</h1>
            <QuiboConversationState conversation={conversation} />
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
        </div>
        {workspaceId ? (
          <Button
            variant="outline"
            size="sm"
            data-quibo-open-session={workspaceId}
            onClick={() => onOpenSession(workspaceId)}
          >
            <SquareTerminal />
            {t('quibo.shell.sessions.openInTerminal', 'Open in terminal')}
          </Button>
        ) : null}
        {cloud ? (
          <>
            <Button variant="outline" size="sm" onClick={() => onOpenCloudSession(cloud.session)}>
              <ExternalLink />
              {t('quibo.shell.sessions.openOnClaude', 'Open on claude.ai')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onTeleport(cloud.session, cloud.computer)}
            >
              <ArrowDownToLine />
              {bringLabel(cloud.computer, t)}
            </Button>
          </>
        ) : null}
      </header>
      <div className="grid min-w-0 gap-6 @2xl:grid-cols-[minmax(0,1fr)_220px]">
        <div className="flex min-w-0 flex-col gap-4">
          {cloud ? (
            <CloudBody conversation={conversation} cloud={cloud} />
          ) : (
            <TranscriptBody conversation={conversation} />
          )}
        </div>
        <aside className="flex min-w-0 flex-col gap-4 text-[13px] @2xl:border-l @2xl:border-border @2xl:pl-5">
          {ticketLine ? (
            <Fact title={t('quibo.shell.sessions.worksOn', 'Works on')}>
              {onOpenTicket && engineId ? (
                <button
                  type="button"
                  className="flex min-w-0 items-baseline gap-2 rounded-sm text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => onOpenTicket(engineId)}
                >
                  {ticketLine}
                </button>
              ) : (
                <p className="flex min-w-0 items-baseline gap-2">{ticketLine}</p>
              )}
            </Fact>
          ) : null}
          {step ? <Fact title={t('quibo.shell.sessions.step', 'Step')}>{step}</Fact> : null}
          <Fact title={t('quibo.shell.sessions.runsWith', 'Runs with')}>
            <p className="break-words text-muted-foreground">
              {[harness ? formatAgentTypeLabel(harness) : null, ...models, place]
                .filter(Boolean)
                .map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
            </p>
          </Fact>
          <Fact title={t('quibo.shell.sessions.whole', 'The whole conversation')}>
            <Note>
              {cloud
                ? t(
                    'quibo.shell.sessions.keptInCloud',
                    'Kept on claude.ai. Quibo cannot stop a cloud session. You do that on claude.ai.'
                  )
                : t(
                    'quibo.shell.sessions.keptOn',
                    'Kept as a file on {{computer}}. You never need to save it.',
                    { computer }
                  )}
            </Note>
          </Fact>
        </aside>
      </div>
    </div>
  )
}
