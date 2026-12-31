import type React from 'react'
import { useCallback, useMemo, useState } from 'react'
import { toggleWorktreePaletteFromShortcut } from '@/hooks/app-commands/settings-sidebar-ipc-bridge'
import { appStoreActions } from '@/store/actions'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { botOfHomeWorkspace } from '../../../../shared/bots/bot-homes'
import type { Repo } from '../../../../shared/repository/repo-types'
import { QuiboAgentsView } from './QuiboAgentsView'
import { QuiboAppsView } from './QuiboAppsView'
import { QuiboFactoryView } from './QuiboFactoryView'
import { QuiboBotQuestionReaders } from './QuiboBotQuestionReaders'
import { QuiboAddOrganisationDialogs } from './QuiboAddOrganisationDialogs'
import { QuiboNotificationBell } from './QuiboNotificationBell'
import { QuiboOrgRail } from './QuiboOrgRail'
import { openCloudSession } from './quibo-cloud-session-actions'
import { openCheckedUrl } from './quibo-https-url'
import { reposOnComputer } from './quibo-org-apps'
import { liveAgentCounts } from './quibo-live-agent-count'
import { QuiboSettingsWindow } from './QuiboSettingsWindow'
import { QuiboShellContent } from './QuiboShellContent'
import { QuiboShellSidebar } from './QuiboShellSidebar'
import { QuiboSignOutDialog } from './QuiboSignOutDialog'
import { QuiboStatusBar } from './QuiboStatusBar'
import { QuiboTicketDrawerHost } from './QuiboTicketDrawer'
import { QuiboWorkflowsView } from './QuiboWorkflowsView'
import { waitingTicketSlugs } from './quibo-waiting-agents'
import { useNotionSprintCounts } from './use-notion-sprint-counts'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { formatComputerName, QuiboTopBar } from './QuiboTopBar'
import { useQuiboAddOrganisation } from './use-quibo-add-organisation'
import { useQuiboAttention } from './use-quibo-attention'
import { useQuiboShellCloudSessions } from './use-quibo-shell-cloud-sessions'
import { useQuiboComputerSessions } from './use-quibo-computer-sessions'
import { useQuiboHomeSessions } from './use-quibo-home-sessions'
import { useQuiboOpenApp } from './use-quibo-open-app'
import { useQuiboOrgApps } from './use-quibo-org-apps'
import { openQuiboNewSession } from './quibo-new-session'
import { useQuiboNotices } from './use-quibo-notices'
import { useQuiboOrgBadges } from './use-quibo-org-badges'
import { useQuiboOrgNotion } from './use-quibo-org-notion'
import { useQuiboOrgWork } from './use-quibo-org-work'
import { useQuiboSectionRoot } from './use-quibo-section-root'
import { useQuiboSessionRepaint } from './use-quibo-session-repaint'
import { useQuiboSettingsWindow } from './use-quibo-settings-window'
import { useQuiboShellCommands } from './use-quibo-shell-commands'
import { useQuiboShellState } from './use-quibo-shell-state'
import { useQuiboSignOut } from './use-quibo-sign-out'
import { useQuiboSidebarCollapsed } from './use-quibo-sidebar-collapsed'
import { useQuiboOrgSwitch } from './use-quibo-org-switch'
import { useQuiboStandingSessions } from './use-quibo-standing-sessions'
import { useQuiboWorkspaceView } from './use-quibo-workspace-view'
import { useQuiboTicketDrawer } from './use-quibo-ticket-drawer'

const NO_WORKTREES = {}
const NO_REPOS: readonly Repo[] = []

type QuiboShellProps = {
  renderTerminalSlot: (isVisible: boolean) => React.ReactNode
  automationsSlot: React.ReactNode
  settingsSlot: React.ReactNode
}

const openSearch = (): void => toggleWorktreePaletteFromShortcut({ openOnly: true })

export function QuiboShell({
  renderTerminalSlot,
  automationsSlot,
  settingsSlot
}: QuiboShellProps): React.JSX.Element {
  const state = useQuiboShellState()
  const { setSection } = state
  const repos = useAppStoreKey('repos')
  const worktreesByRepo = useAppStoreKey('worktreesByRepo')
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const { collapsed: sidebarCollapsed, toggle: toggleSidebar } = useQuiboSidebarCollapsed()
  const settingsWindow = useQuiboSettingsWindow(state.target, state.activeOrg !== null)
  const { open: settingsOpen, openSettings, openOrgPage } = settingsWindow
  const addOrganisation = useQuiboAddOrganisation(state, settingsOpen)
  const signOut = useQuiboSignOut(state, addOrganisation.savedSettings, settingsWindow)

  const hostRepos = useMemo(
    () => reposOnComputer(repos ?? NO_REPOS, state.activeComputer),
    [repos, state.activeComputer]
  )

  const waitingSlugs = useMemo(
    () => waitingTicketSlugs(state.snapshot, state.fleet),
    [state.snapshot, state.fleet]
  )
  const {
    sessions,
    tabs: unplacedTabs,
    readings: sessionsReadings,
    retry: retrySessions
  } = useQuiboComputerSessions(state, repos ?? NO_REPOS, waitingSlugs)
  const orgApps = useQuiboOrgApps(
    state,
    repos ?? NO_REPOS,
    hostRepos,
    worktreesByRepo ?? NO_WORKTREES,
    waitingSlugs,
    sessions
  )

  const agentsVisible = !state.orgsError && state.section === 'agents'
  const openBot = botOfHomeWorkspace(useBots(useBotsEnabled()), activeWorktreeId)
  const {
    sessionOpen,
    openSession: handleSelectSession,
    showSession,
    showList
  } = useQuiboWorkspaceView(state, sessions, {
    agentsVisible,
    settingsOpen,
    botChatOpen: openBot !== null
  })
  const sessionVisible = agentsVisible && sessionOpen

  const handleNewSession = useCallback(() => {
    setSection('agents')
    openQuiboNewSession(orgApps.apps)
  }, [setSection, orgApps.apps])

  const drawer = useQuiboTicketDrawer({
    computerId: state.activeComputer.id,
    orgName: state.activeOrg?.name ?? null,
    section: state.section
  })
  const { cloudSessions, cloudHandlers } = useQuiboShellCloudSessions(
    state,
    drawer.opened !== null,
    handleSelectSession
  )
  const orgNotion = useQuiboOrgNotion(
    state.target,
    state.activeOrg,
    state.snapshot,
    state.lastSyncedAt
  )
  const notionConnected = orgNotion.organisationId
    ? Boolean(orgNotion.status?.connected)
    : Boolean(state.snapshot?.notionConnected)
  const { cardTitles, tasksCount, notionSynced, ...taskData } = useNotionSprintCounts(
    state.target,
    orgNotion,
    state.lastSyncedAt,
    state.workItems.tickets,
    state.snapshot
  )

  const { sessionTabs, ownTabs, busyTabs, automations, computerAgents, otherOrgs, ...placed } =
    useQuiboOrgWork(state, repos ?? NO_REPOS, unplacedTabs, cloudSessions, cardTitles)
  const standingAgents = useQuiboStandingSessions(
    state.activeOrg?.name ?? null,
    sessionTabs,
    handleSelectSession
  )
  const openApp = useQuiboOpenApp(state, drawer.list.close)
  const runningSessionsCount = busyTabs.filter((tab) => tab.agent && !tab.waiting).length

  const runningSessionsForHome = useQuiboHomeSessions(
    state,
    ownTabs,
    handleSelectSession,
    standingAgents
  )

  // Why: readiness marker for the CDP smoke; busy until the active org's snapshot has loaded.
  const orgDataBusy =
    !state.orgsError && (state.orgsLoading || (Boolean(state.activeOrg) && !state.snapshot))

  useQuiboSessionRepaint(sessionVisible, activeWorktreeId)

  const { runningAgentsCount, waitingAgentsCount } = liveAgentCounts(state.activeOrg, busyTabs)

  const { attention, factory, botQuestions, needsYouRequest, openQuestion, openItem } =
    useQuiboAttention(state, drawer)
  const [workflowTicket, setWorkflowTicket] = useState<string | null>(null)
  const { visit, goToSection } = useQuiboSectionRoot(setSection, [
    drawer.list.close,
    openApp.close,
    showList,
    factory.forgetRequest,
    () => setWorkflowTicket(null)
  ])
  const { selectOrg, orgSwitchState } = useQuiboOrgSwitch(state, goToSection)
  useQuiboShellCommands(orgSwitchState, goToSection, settingsWindow)
  useQuiboNotices(state, drawer.list.close)
  const orgBadges = useQuiboOrgBadges(state, attention, otherOrgs)

  return (
    <div
      data-quibo-shell=""
      className="dark flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#0b0b0c] text-[#ececef]"
      style={QUIBO_SHELL_THEME_VARS as React.CSSProperties}
    >
      <QuiboTopBar
        onOpenSearch={openSearch}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={toggleSidebar}
        bell={
          <QuiboNotificationBell
            attention={attention}
            activeOrgName={state.activeOrg?.name ?? null}
            showComputer={Boolean(state.activeComputer.isAllMachines) && state.fleet.length > 1}
            active={state.section === 'needs-you'}
            onOpenItem={openItem}
            onSeeAll={() => setSection('needs-you')}
          />
        }
      />

      <div
        className="relative flex min-h-0 flex-1 overflow-hidden outline-none"
        {...drawer.surface}
      >
        <QuiboOrgRail
          orgs={state.orgs}
          badges={orgBadges}
          loading={state.orgsLoading && !state.orgsError}
          activeOrgName={state.activeOrg?.name ?? null}
          onSelectOrg={selectOrg}
          addActions={addOrganisation.actions}
          addButtonRef={addOrganisation.addButtonRef}
          online={state.activeComputer.online}
          onOpenSettings={openSettings}
          settingsActive={settingsOpen}
          onSignOut={signOut.status.kind === 'ready' ? signOut.ask : undefined}
        />

        {!sidebarCollapsed ? (
          <QuiboShellSidebar
            state={orgSwitchState}
            goToSection={goToSection}
            settings={settingsWindow}
            notionConnected={notionConnected}
            tasksCount={tasksCount}
            botQuestions={botQuestions}
            runningSessionsCount={runningSessionsCount}
            waitingAgentsCount={waitingAgentsCount}
            agents={standingAgents}
            sessionsReadings={sessionsReadings}
            sessionVisible={sessionVisible}
            showSession={showSession}
            apps={orgApps}
            openApp={openApp}
          />
        ) : null}

        <main
          data-workspace-shell-content=""
          aria-busy={orgDataBusy || undefined}
          className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#0b0b0c]"
        >
          <QuiboTicketDrawerHost
            drawer={drawer}
            state={state}
            notionOrganisationId={orgNotion.organisationId}
            agents={standingAgents}
            repos={hostRepos}
            worktreesByRepo={worktreesByRepo ?? NO_WORKTREES}
            cloudSessions={cloudSessions}
            onOpenWorkspace={handleSelectSession}
            onOpenCloudSession={openCloudSession}
            {...cloudHandlers}
            onOpenWorkflow={(ticket) => {
              goToSection('workflows')
              setWorkflowTicket(ticket.key)
            }}
          >
            <QuiboShellContent
              key={visit}
              state={state}
              onOpenInPipeline={factory.openTicket}
              needsYouRequest={needsYouRequest}
              botQuestions={botQuestions.questions}
              addActions={addOrganisation.actions}
              notion={orgNotion}
              attention={attention}
              drawer={drawer.list}
              standingAgents={{ standing: standingAgents.standing, readings: sessionsReadings }}
              onOpenIntegrations={() => openOrgPage('integrations')}
              onOpenRemoteHosts={() => openSettings('servers')}
              {...taskData}
              runningSessions={runningSessionsForHome}
              liveAgentCount={runningAgentsCount}
              waitingAgentCount={waitingAgentsCount}
              automations={automations}
              computerAgents={computerAgents}
              factorySlot={
                <QuiboFactoryView
                  key={factory.request.id}
                  initialTab={factory.request.tab}
                  initialSearch={factory.request.search}
                  state={state}
                  drawer={drawer.list}
                  activeOrg={state.activeOrg}
                  repos={hostRepos}
                  worktreesByRepo={worktreesByRepo ?? NO_WORKTREES}
                  cloudSessions={cloudSessions}
                  onOpenUrl={openCheckedUrl}
                  onOpenWorkspace={handleSelectSession}
                  onOpenCloudSession={openCloudSession}
                />
              }
              workflowsSlot={
                <QuiboWorkflowsView
                  state={state}
                  cloudSessions={cloudSessions}
                  focusedTicket={workflowTicket}
                  {...cloudHandlers}
                />
              }
              appsSlot={
                <QuiboAppsView
                  key={`${state.activeComputer.id}:${state.activeOrg?.name}`}
                  apps={orgApps}
                  openApp={openApp}
                  subtitle={[state.activeOrg?.name, formatComputerName(state.activeComputer.label)]
                    .filter(Boolean)
                    .join(' · ')}
                  orgName={state.activeOrg?.name ?? null}
                  computer={state.activeComputer}
                  tickets={state.workItems.tickets}
                  drawer={drawer.list}
                  onOpenWorkspace={handleSelectSession}
                  onAddRepository={() => appStoreActions.openModal('add-repo')}
                  onNewWorkspace={(initialRepoId) =>
                    appStoreActions.openModal('new-workspace-composer', { initialRepoId })
                  }
                />
              }
              automationsSlot={automationsSlot}
            />
          </QuiboTicketDrawerHost>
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
              standing={standingAgents.standing}
              onOpenStanding={standingAgents.openStanding}
              sessionsReadings={sessionsReadings}
              onRetrySessions={retrySessions}
              cloudSessions={cloudSessions}
              placedCloudSessions={placed.cloudSessions}
              cardTitles={cardTitles}
              runningAgentsCount={runningAgentsCount}
              waitingAgentsCount={waitingAgentsCount}
              onOpenCloudSession={openCloudSession}
              onTeleport={cloudHandlers.onTeleport}
              onSelectComputer={state.selectComputer}
              onSelectOrg={selectOrg}
              onSelectSession={handleSelectSession}
              onNewSession={handleNewSession}
              onNavigate={goToSection}
              drawer={drawer}
              visit={agentsVisible ? visit : null}
              sessionOpen={sessionOpen}
              onShowSession={showSession}
              onShowList={showList}
              onOpenBotSettings={() => openSettings('bots')}
              terminalSlot={renderTerminalSlot(sessionVisible && activeWorktreeId !== null)}
            />
          </div>
        </main>
      </div>

      <QuiboBotQuestionReaders from={botQuestions} onOpen={openQuestion} />
      <QuiboStatusBar
        computers={state.computers}
        activeComputer={state.activeComputer}
        fleet={state.fleet}
        orgName={state.activeOrg?.name ?? null}
        agents={computerAgents}
        onSelectComputer={state.selectComputer}
        onOpenRemoteHosts={() => openSettings('servers')}
        health={state.health}
        notionConnected={
          orgNotion.organisationId ? Boolean(orgNotion.status?.connected) : undefined
        }
        notionSynced={notionSynced}
        healthChecking={state.healthChecking}
        claudeLimits={state.claudeLimits}
        claudeComputerName={state.targetComputerName}
        runningAgentsCount={
          runningAgentsCount === 0 && state.activeOrg?.online === false ? null : runningAgentsCount
        }
        waitingAgentsCount={waitingAgentsCount}
        onNavigate={goToSection}
        onOpenAccounts={() => openSettings('accounts')}
        onRefresh={() => void state.refreshAll()}
      />
      <QuiboAddOrganisationDialogs
        add={addOrganisation}
        state={state}
        notion={orgNotion}
        hostRepos={hostRepos}
        settings={settingsWindow}
      />
      <QuiboSettingsWindow
        window={settingsWindow}
        state={state}
        notion={orgNotion}
        settingsSlot={settingsSlot}
        apps={orgApps}
        signOut={signOut}
        onOpenAppSecrets={openApp.openSecrets}
        onOpenCosts={() => factory.open('costs')}
      />
      <QuiboSignOutDialog signOut={signOut} />
    </div>
  )
}
