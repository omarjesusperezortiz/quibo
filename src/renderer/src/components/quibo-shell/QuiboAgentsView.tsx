import type React from 'react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { Plus } from 'lucide-react'
import type {
  QuiboAgentClaim,
  QuiboOrgSnapshot,
  QuiboOrgSummary
} from '../../../../shared/quibo/control-room-types'
import type { QuiboComputerOption, QuiboSectionId } from './quibo-shell-types'

export type QuiboSessionTab = {
  id: string
  label: string
  subtitle: string
  active: boolean
  live: boolean
}

type QuiboAgentsViewProps = {
  activeComputer: QuiboComputerOption
  activeOrg: QuiboOrgSummary | null
  snapshot: QuiboOrgSnapshot | null
  sessionTabs: readonly QuiboSessionTab[]
  onSelectSession: (id: string) => void
  onNewSession: () => void
  onNavigate: (section: QuiboSectionId) => void
  terminalSlot: React.ReactNode
}

const pipelineStages = (t: Translate): readonly { id: string; label: string }[] => [
  { id: 'spec', label: t('auto.components.quibo-shell.QuiboAgentsView.stageSpec', 'Spec') },
  {
    id: 'implement',
    label: t('auto.components.quibo-shell.QuiboAgentsView.stageImplement', 'Implement')
  },
  { id: 'review', label: t('auto.components.quibo-shell.QuiboAgentsView.stageReview', 'Review') },
  { id: 'merge', label: t('auto.components.quibo-shell.QuiboAgentsView.stageMerge', 'Merge') }
]

function stageIndexFor(status: string | undefined): number {
  if (status === 'done') {
    return 3
  }
  if (status === 'needs-approval' || status === 'needs-owner') {
    return 2
  }
  if (status === 'running' || status === 'stopping') {
    return 1
  }
  return 0
}

export function QuiboAgentsView({
  activeComputer,
  activeOrg,
  snapshot,
  sessionTabs,
  onSelectSession,
  onNewSession,
  onNavigate,
  terminalSlot
}: QuiboAgentsViewProps): React.JSX.Element {
  const t = useTranslate()
  const stages = pipelineStages(t)
  const activeTab = sessionTabs.find((tab) => tab.active) ?? sessionTabs[0] ?? null
  const claims: readonly QuiboAgentClaim[] = snapshot?.claims ?? []
  const matchedClaim =
    claims.find(
      (c) =>
        activeTab &&
        (activeTab.label.toLowerCase().includes(c.cardId.toLowerCase()) ||
          activeTab.id === c.ticketId)
    ) ??
    claims[0] ??
    null
  const matchedTicket = matchedClaim
    ? (snapshot?.tickets.find((ticket) => ticket.id === matchedClaim.ticketId) ?? null)
    : (snapshot?.tickets.find((ticket) => ticket.status === 'running') ??
      snapshot?.tickets[0] ??
      null)
  const stageIdx = stageIndexFor(matchedTicket?.status)

  return (
    <div
      data-testid="quibo-agents-view"
      className="flex min-h-0 flex-1 overflow-hidden bg-[#0b0b0c] text-[#ececef]"
    >
      {/* Center: session tabs + real terminal */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#141416]">
        <div className="flex h-[38px] shrink-0 items-center justify-between gap-2 border-b border-[#232327] bg-[#101012] px-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {sessionTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSession(tab.id)}
                className={`inline-flex max-w-[240px] shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] transition-colors ${
                  tab.active
                    ? 'border-[#2f2f36] bg-[#1c1c20] font-medium text-[#ececef]'
                    : 'border-transparent bg-transparent text-[#6e6e77] hover:bg-[#1c1c20]/60 hover:text-[#a1a1aa]'
                }`}
              >
                <span className="text-[#d97757]">✳</span>
                <span className="truncate">{tab.label}</span>
                {tab.live ? <span className="size-1.5 shrink-0 rounded-full bg-[#34d399]" /> : null}
              </button>
            ))}
            <button
              type="button"
              onClick={onNewSession}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] text-[#6e6e77] transition-colors hover:bg-[#1c1c20] hover:text-[#ececef]"
            >
              <Plus className="size-3.5" />
              {t('auto.components.quibo-shell.QuiboAgentsView.newSession', 'New session')}
            </button>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {sessionTabs.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="text-[14px] font-medium text-[#ececef]">
                {t(
                  'auto.components.quibo-shell.QuiboAgentsView.noActiveSessions',
                  'No active agent sessions on {{value0}}',
                  {
                    value0: activeComputer.label
                  }
                )}
              </div>
              <div className="max-w-sm text-[12.5px] text-[#6e6e77]">
                {t(
                  'auto.components.quibo-shell.QuiboAgentsView.emptyDescription',
                  'Start a new workspace session or pick a project in the sidebar to open a live Claude terminal.'
                )}
              </div>
              <button
                type="button"
                onClick={onNewSession}
                className="rounded-md bg-[#ececef] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#0b0b0c] hover:opacity-90"
              >
                {t(
                  'auto.components.quibo-shell.QuiboAgentsView.startClaudeSession',
                  'Start Claude session'
                )}
              </button>
            </div>
          ) : null}
          <div
            className={
              sessionTabs.length === 0 ? 'hidden' : 'flex min-h-0 flex-1 flex-col overflow-hidden'
            }
          >
            {terminalSlot}
          </div>
        </div>
      </div>

      {/* Right 320px Ticket context panel */}
      <aside className="hidden w-[320px] shrink-0 flex-col border-l border-[#232327] bg-[#111113] xl:flex">
        <div className="flex items-center justify-between border-b border-[#1c1c20] px-4 py-3">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#ececef]">
            <span>
              {t('auto.components.quibo-shell.QuiboAgentsView.ticketContext', 'Ticket context')}
            </span>
            {matchedTicket ? (
              <span className="font-mono text-[11.5px] font-normal text-[#6e6e77]">
                {matchedTicket.cardId}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="rounded border border-[#232327] bg-[#1c1c20] px-2 py-0.5 text-[11px] text-[#a1a1aa] hover:text-[#ececef]"
          >
            {t('auto.components.quibo-shell.QuiboAgentsView.tasksLink', 'Tasks ↗')}
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scrollbar-sleek p-4">
          {matchedTicket ? (
            <>
              <div className="text-[14px] leading-snug font-semibold text-[#ececef]">
                {matchedTicket.title}
              </div>

              <div>
                <div className="mb-2 text-[10.5px] font-semibold tracking-[0.06em] text-[#6e6e77] uppercase">
                  {t('auto.components.quibo-shell.QuiboAgentsView.pipelineStage', 'Pipeline stage')}
                </div>
                <div className="flex items-center gap-1 text-[11px]">
                  {stages.map((stage, idx) => (
                    <div key={stage.id} className="flex items-center gap-1">
                      <span
                        className={`rounded border px-2 py-0.5 ${
                          idx === stageIdx
                            ? 'border-[#3a3a42] bg-[#25252a] font-medium text-[#ececef]'
                            : idx < stageIdx
                              ? 'border-[#232327] bg-[#1c1c20] text-[#a1a1aa]'
                              : 'border-[#1c1c20] bg-[#141417] text-[#52525b]'
                        }`}
                      >
                        {stage.label}
                        {idx < stageIdx ? ' ✓' : ''}
                      </span>
                      {idx < stages.length - 1 ? <span className="text-[#52525b]">→</span> : null}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-[84px_1fr] gap-y-2 border-t border-[#1c1c20] pt-3 text-[12px]">
                <span className="text-[#6e6e77]">
                  {t('auto.components.quibo-shell.QuiboAgentsView.status', 'Status')}
                </span>
                <span className="font-medium text-[#ececef]">{matchedTicket.status}</span>
                <span className="text-[#6e6e77]">
                  {t('auto.components.quibo-shell.QuiboAgentsView.organisation', 'Organisation')}
                </span>
                <span className="text-[#ececef]">{activeOrg?.name ?? '—'}</span>
                <span className="text-[#6e6e77]">
                  {t('auto.components.quibo-shell.QuiboAgentsView.host', 'Host')}
                </span>
                <span className="text-[#ececef]">{activeComputer.label}</span>
                {matchedTicket.workflowName ? (
                  <>
                    <span className="text-[#6e6e77]">
                      {t('auto.components.quibo-shell.QuiboAgentsView.workflow', 'Workflow')}
                    </span>
                    <span className="font-mono text-[11.5px] text-[#a1a1aa]">
                      {matchedTicket.workflowName}
                    </span>
                  </>
                ) : null}
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-[#1c1c20] bg-[#131316] p-3.5 text-[12px] text-[#6e6e77]">
              {activeTab
                ? t(
                    'auto.components.quibo-shell.QuiboAgentsView.activeSession',
                    'Active session: {{value0}} ({{value1}})',
                    {
                      value0: activeTab.label,
                      value1: activeTab.subtitle
                    }
                  )
                : t(
                    'auto.components.quibo-shell.QuiboAgentsView.noTicketContext',
                    'Select a session tab or launch a ticket from Tasks to see its context here.'
                  )}
            </div>
          )}

          {sessionTabs.length > 1 ? (
            <div className="border-t border-[#1c1c20] pt-3">
              <div className="mb-2 text-[10.5px] font-semibold tracking-[0.06em] text-[#6e6e77] uppercase">
                {t('auto.components.quibo-shell.QuiboAgentsView.otherSessions', 'Other sessions')}
              </div>
              <div className="flex flex-col gap-1.5">
                {sessionTabs
                  .filter((tab) => tab.id !== activeTab?.id)
                  .slice(0, 4)
                  .map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onSelectSession(tab.id)}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#1c1c20] bg-[#131316] px-2.5 py-2 text-left hover:border-[#2f2f36]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[12px] font-medium text-[#ececef]">
                          {tab.label}
                        </div>
                        <div className="truncate text-[11px] text-[#6e6e77]">{tab.subtitle}</div>
                      </div>
                      {tab.live ? (
                        <span className="size-1.5 shrink-0 rounded-full bg-[#34d399]" />
                      ) : null}
                    </button>
                  ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-2 border-t border-[#1c1c20] p-3.5">
          <button
            type="button"
            onClick={() => onNavigate('needs-you')}
            className="flex-1 rounded-md bg-[#ececef] px-3 py-1.5 text-[12px] font-semibold text-[#0b0b0c] hover:opacity-90"
          >
            {t('auto.components.quibo-shell.QuiboAgentsView.openNeedsYou', 'Open Needs you')}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="rounded-md border border-[#2f2f36] bg-[#1c1c20] px-3 py-1.5 text-[12px] font-medium text-[#ececef] hover:bg-[#222226]"
          >
            {t('auto.components.quibo-shell.QuiboAgentsView.home', 'Home')}
          </button>
        </div>
      </aside>
    </div>
  )
}
