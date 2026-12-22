import type React from 'react'
import { useCallback, useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { QuiboAgentsView, type QuiboSessionTab } from './QuiboAgentsView'
import { QuiboControlRoomHome } from './QuiboControlRoomHome'
import { QuiboNeedsYouView } from './QuiboNeedsYouView'
import { QuiboTasksView } from './QuiboTasksView'
import { busyTaskId, launchTaskById } from './quibo-work-items'
import type { useLhSprintCounts } from './use-lh-sprint-counts'
import type { useQuiboShellState } from './use-quibo-shell-state'

type QuiboShellContentProps = {
  state: ReturnType<typeof useQuiboShellState>
  agentsVisible: boolean
  sessionTabs: QuiboSessionTab[]
  sprintCounts: ReturnType<typeof useLhSprintCounts>
  onSelectSession: (worktreeId: string) => void
  onNewSession: () => void
  renderTerminalSlot: (isVisible: boolean) => React.ReactNode
  automationsSlot: React.ReactNode
  settingsSlot: React.ReactNode
}

export function QuiboShellContent({
  state,
  agentsVisible,
  sessionTabs,
  sprintCounts,
  onSelectSession,
  onNewSession,
  renderTerminalSlot,
  automationsSlot,
  settingsSlot
}: QuiboShellContentProps): React.JSX.Element {
  const t = useTranslate()
  const { setSection } = state
  // Why: readiness marker for the CDP smoke; busy until the active org's snapshot has loaded.
  const orgDataBusy =
    !state.orgsError && (state.orgsLoading || (Boolean(state.activeOrg) && !state.snapshot))

  const runningSessions = useMemo(() => {
    const claimItems = (state.snapshot?.claims ?? []).map((claim) => ({
      id: `claim:${claim.ticketId}`,
      title: `${claim.cardId} · ${claim.ticketTitle}`,
      subtitle: `${claim.role || t('quibo.shell.session.agent', 'Agent')} · ${claim.machineName}`,
      detail: t('quibo.shell.session.status', 'Status: {{status}}', { status: claim.status }),
      onOpen: () => setSection('agents')
    }))
    if (claimItems.length > 0) {
      return claimItems
    }
    return sessionTabs.slice(0, 3).map((tab) => ({
      id: tab.id,
      title: tab.label,
      subtitle: `${tab.subtitle} · ${state.activeComputer.label}`,
      detail: t('quibo.shell.session.activeTerminal', 'Active terminal session'),
      onOpen: () => onSelectSession(tab.id)
    }))
  }, [
    state.snapshot?.claims,
    sessionTabs,
    state.activeComputer.label,
    setSection,
    onSelectSession,
    t
  ])

  const handleOpenExternal = useCallback((url: string) => {
    // The workspace browser is hidden while Tasks is open, so a link opened there would not be seen.
    openAppHttpLink(url, { destination: 'system' })
  }, [])

  return (
    <main
      data-workspace-shell-content=""
      aria-busy={orgDataBusy || undefined}
      className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#0b0b0c]"
    >
      {state.orgsError ? (
        <div
          data-quibo-orgs-error=""
          className="m-6 rounded-[10px] border border-[#232327] bg-[#131316] p-6"
        >
          <div className="text-[14px] font-semibold text-[#ececef]">
            {t('quibo.shell.couldNotReach', 'Could not reach {{computer}}', {
              computer: state.activeComputer.label
            })}
          </div>
          <p className="mt-1.5 text-[12.5px] text-[#a1a1aa]">{state.orgsError}</p>
          <button
            type="button"
            onClick={() => void state.refreshAll()}
            className="mt-4 rounded-md bg-[#ececef] px-3 py-1.5 text-[12px] font-semibold text-[#0b0b0c]"
          >
            {t('quibo.shell.retry', 'Retry')}
          </button>
        </div>
      ) : state.section === 'home' ? (
        <QuiboControlRoomHome
          activeComputer={state.activeComputer}
          activeOrg={state.activeOrg}
          snapshot={state.snapshot}
          workItems={state.workItems}
          sprintCounts={sprintCounts}
          health={state.health}
          healthChecking={state.healthChecking}
          fleet={state.fleet}
          onSelectComputer={state.selectComputer}
          automations={state.automations}
          claudeLimits={state.claudeLimits}
          runningSessions={runningSessions}
          busyActionId={state.busyActionId}
          actionNotice={state.actionNotice}
          onNavigate={state.setSection}
          onApprove={(item) => void state.decideApproval(item, 'approved')}
          onRefresh={() => void state.refreshAll()}
        />
      ) : state.section === 'needs-you' ? (
        <QuiboNeedsYouView
          activeOrg={state.activeOrg}
          snapshot={state.snapshot}
          workItems={state.workItems}
          showComputer={Boolean(state.activeComputer.isAllMachines) && state.fleet.length > 1}
          busyActionId={state.busyActionId}
          actionNotice={state.actionNotice}
          onDecide={(item, decision) => void state.decideApproval(item, decision)}
          onLaunchTicket={(ticket) => void state.launchTicket(ticket)}
          onRefresh={() => void state.refreshAll()}
        />
      ) : state.section === 'tasks' ? (
        <QuiboTasksView
          target={state.target}
          activeOrg={state.activeOrg}
          snapshot={state.snapshot}
          busyActionId={busyTaskId(state.workItems, state.busyActionId)}
          actionNotice={state.actionNotice}
          onLaunchTicket={(id) => launchTaskById(state.workItems, id, state.launchTicket)}
          onOpenExternal={handleOpenExternal}
          onRefreshEngine={() => void state.refreshAll()}
        />
      ) : state.section === 'agents' ? null : state.section === 'automations' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{automationsSlot}</div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{settingsSlot}</div>
      )}
      <div
        className={agentsVisible ? 'flex min-h-0 flex-1 overflow-hidden' : 'hidden'}
        aria-hidden={!agentsVisible}
      >
        <QuiboAgentsView
          activeComputer={state.activeComputer}
          activeOrg={state.activeOrg}
          snapshot={state.snapshot}
          fleet={state.fleet}
          sessionTabs={sessionTabs}
          onSelectComputer={state.selectComputer}
          onSelectOrg={state.selectOrg}
          onSelectSession={onSelectSession}
          onNewSession={onNewSession}
          onNavigate={state.setSection}
          terminalSlot={renderTerminalSlot(agentsVisible && sessionTabs.length > 0)}
        />
      </div>
    </main>
  )
}
