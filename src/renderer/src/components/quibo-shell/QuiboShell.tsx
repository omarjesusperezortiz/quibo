import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { QuiboProjectSummary } from '../../../../shared/quibo/control-room-types'
import type { TopLevelView } from '../../../../shared/ui-chrome/ui-chrome-types'
import type { QuiboSessionTab } from './QuiboAgentsView'
import { QuiboOrgRail } from './QuiboOrgRail'
import { sessionTicketSlug } from './quibo-session-ticket'
import { QuiboShellContent } from './QuiboShellContent'
import { QuiboSidebar } from './QuiboSidebar'
import { QuiboStatusBar } from './QuiboStatusBar'
import { useLhSprintCounts } from './use-lh-sprint-counts'
import { QUIBO_SHELL_THEME_VARS, type QuiboSectionId } from './quibo-shell-types'
import { QuiboTopBar } from './QuiboTopBar'
import { useQuiboSettingsReturn } from './use-quibo-settings-return'
import { useQuiboShellState } from './use-quibo-shell-state'

// The home-folder pseudo-project ("Home", "Home 16", "Home-abc123") is not an org repo.
function isHomeFolderRepo(name: string): boolean {
  return /^home([\s-]+[\w-]+)?$/i.test(name.trim())
}

function sectionToTopLevelView(section: QuiboSectionId): TopLevelView {
  if (section === 'agents') {
    return 'terminal'
  }
  if (section === 'tasks') {
    return 'tasks'
  }
  if (section === 'automations') {
    return 'automations'
  }
  if (section === 'settings') {
    return 'settings'
  }
  return 'activity'
}

type QuiboShellProps = {
  renderTerminalSlot: (isVisible: boolean) => React.ReactNode
  automationsSlot: React.ReactNode
  settingsSlot: React.ReactNode
}

export function QuiboShell({
  renderTerminalSlot,
  automationsSlot,
  settingsSlot
}: QuiboShellProps): React.JSX.Element {
  const t = useTranslate()
  const state = useQuiboShellState()
  const { setSection } = state
  const repos = useAppStoreKey('repos')
  const worktreesByRepo = useAppStoreKey('worktreesByRepo')
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage?.getItem('quibo.sidebarCollapsed') === '1'
    } catch {
      return false
    }
  })
  const toggleSidebar = useCallback(() => {
    const next = !sidebarCollapsed
    setSidebarCollapsed(next)
    try {
      window.localStorage?.setItem('quibo.sidebarCollapsed', next ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [sidebarCollapsed])
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        toggleSidebar()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleSidebar])
  useQuiboSettingsReturn(state.section, setSection)
  const openSettingsForActiveHost = useCallback(
    (pane: 'general' | 'accounts' = 'general') => {
      appStoreActions.openSettingsTarget({ pane, repoId: null, hostScope: state.target })
      setSection('settings')
    },
    [state.target, setSection]
  )
  useEffect(() => {
    if (state.section === 'settings') {
      appStoreActions.openSettingsTarget({ pane: 'general', repoId: null, hostScope: state.target })
    }
  }, [state.target, state.section])

  // Build projects & session tabs from the selected computer's repos/worktrees + engine snapshot.
  const hostRepos = useMemo(() => {
    const all = repos ?? []
    if (state.activeComputer.isAllMachines) {
      return all
    }
    if (state.activeComputer.isLocal) {
      return all.filter((r) => !r.connectionId)
    }
    return all.filter(
      (r) =>
        r.connectionId === state.activeComputer.id ||
        (r as { ownerHostId?: string }).ownerHostId === state.activeComputer.id ||
        (r as { environmentId?: string }).environmentId === state.activeComputer.id
    )
  }, [repos, state.activeComputer])

  const sessionTabs = useMemo<QuiboSessionTab[]>(() => {
    const tabs: QuiboSessionTab[] = []
    for (const repo of hostRepos) {
      const worktrees = (worktreesByRepo?.[repo.id] ?? []).filter((w) => !w.isArchived)
      for (const wt of worktrees) {
        tabs.push({
          id: wt.id,
          label: wt.displayName || repo.displayName,
          subtitle: isHomeFolderRepo(repo.displayName)
            ? t('quibo.shell.nav.home', 'Home')
            : repo.displayName,
          active: wt.id === activeWorktreeId,
          live: true,
          ticketSlug: sessionTicketSlug(wt)
        })
      }
    }
    return tabs.slice(0, 8)
  }, [hostRepos, worktreesByRepo, activeWorktreeId, t])

  const projects = useMemo<QuiboProjectSummary[]>(() => {
    const byName = new Map<string, QuiboProjectSummary>()
    for (const repo of hostRepos) {
      if (isHomeFolderRepo(repo.displayName)) {
        continue
      }
      const liveCount = (worktreesByRepo?.[repo.id] ?? []).filter((w) => !w.isArchived).length
      byName.set(repo.displayName, {
        id: repo.id,
        name: repo.displayName,
        branch: 'main',
        liveSessions: liveCount
      })
    }
    for (const engineProj of state.snapshot?.projects ?? []) {
      if (!byName.has(engineProj.name)) {
        byName.set(engineProj.name, engineProj)
      }
    }
    return [...byName.values()]
  }, [hostRepos, worktreesByRepo, state.snapshot?.projects])

  const handleSelectSession = useCallback(
    (worktreeId: string) => {
      appStoreActions.setActiveWorktree(worktreeId)
      setSection('agents')
    },
    [setSection]
  )

  const handleSelectProject = useCallback(
    (projectId: string) => {
      const wt = (worktreesByRepo?.[projectId] ?? []).find((w) => !w.isArchived)
      if (wt) {
        appStoreActions.setActiveWorktree(wt.id)
      }
      setSection('agents')
    },
    [worktreesByRepo, setSection]
  )

  const handleNewSession = useCallback(() => {
    setSection('agents')
    appStoreActions.openModal('add-repo')
  }, [setSection])

  const handleOpenSearch = useCallback(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }))
  }, [])

  const agentsVisible = !state.orgsError && state.section === 'agents'

  // Keep the underlying workspace view in sync so Terminal sees clean hidden -> visible transitions.
  useEffect(() => {
    appStoreActions.setActiveView(agentsVisible ? 'terminal' : sectionToTopLevelView(state.section))
    if (!agentsVisible) {
      return
    }
    const first = sessionTabs[0]
    if (first && !sessionTabs.some((t) => t.id === activeWorktreeId)) {
      appStoreActions.setActiveWorktree(first.id)
    }
  }, [agentsVisible, state.section, sessionTabs, activeWorktreeId])

  // Trigger a fit/paint pass after Agents becomes visible so xterm paints immediately on first open.
  useEffect(() => {
    if (!agentsVisible) {
      return
    }
    let frame2 = 0
    const frame1 = window.requestAnimationFrame(() => {
      frame2 = window.requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'))
      })
    })
    return () => {
      window.cancelAnimationFrame(frame1)
      window.cancelAnimationFrame(frame2)
    }
  }, [agentsVisible, activeWorktreeId])

  const runningAgentsCount = Math.max(state.activeOrg?.runningAgentsCount ?? 0, sessionTabs.length)

  const lhSprintCounts = useLhSprintCounts(
    state.target,
    state.activeOrg?.name,
    Boolean(state.health?.notionConnected),
    state.lastSyncedAt
  )

  return (
    <div
      data-quibo-shell=""
      className="dark flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#0b0b0c] text-[#ececef]"
      style={QUIBO_SHELL_THEME_VARS as React.CSSProperties}
    >
      <QuiboTopBar
        computers={state.computers}
        activeComputer={state.activeComputer}
        onSelectComputer={state.selectComputer}
        onOpenSettings={() => openSettingsForActiveHost('general')}
        onOpenSearch={handleOpenSearch}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={toggleSidebar}
        health={state.health}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <QuiboOrgRail
          orgs={state.orgs}
          loading={state.orgsLoading && !state.orgsError}
          activeOrgName={state.activeOrg?.name ?? null}
          onSelectOrg={(name) => {
            state.selectOrg(name)
            if (state.section === 'settings') {
              state.setSection('home')
            }
          }}
          onAddOrg={() => state.setSection('settings')}
          onOpenSettings={() => openSettingsForActiveHost('general')}
          settingsActive={state.section === 'settings'}
        />

        {!sidebarCollapsed && state.section !== 'settings' ? (
          <QuiboSidebar
            activeOrg={state.activeOrg}
            snapshot={state.snapshot}
            projects={projects}
            section={state.section}
            onSelectSection={state.setSection}
            onSelectProject={handleSelectProject}
            health={state.health}
            healthChecking={state.healthChecking}
            lastSyncedAt={state.lastSyncedAt}
            runningSessionsCount={sessionTabs.length}
            openTasksCount={state.activeOrg?.openTasksCount ?? 0}
          />
        ) : null}

        <QuiboShellContent
          state={state}
          agentsVisible={agentsVisible}
          sessionTabs={sessionTabs}
          sprintCounts={lhSprintCounts}
          onSelectSession={handleSelectSession}
          onNewSession={handleNewSession}
          renderTerminalSlot={renderTerminalSlot}
          automationsSlot={automationsSlot}
          settingsSlot={settingsSlot}
        />
      </div>

      <QuiboStatusBar
        activeComputer={state.activeComputer}
        health={state.health}
        healthChecking={state.healthChecking}
        claudeLimits={state.claudeLimits}
        runningAgentsCount={runningAgentsCount}
        onNavigate={state.setSection}
        onOpenAccounts={() => openSettingsForActiveHost('accounts')}
        onRefresh={() => void state.refreshAll()}
      />
    </div>
  )
}
