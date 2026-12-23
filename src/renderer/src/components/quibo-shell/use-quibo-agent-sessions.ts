import { useMemo, useSyncExternalStore } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { subscribeToBotCatalog, useBots, useBotsEnabled } from '@/lib/bot-catalog'
import {
  readBotHostIds,
  readBotHostListed,
  readBotHostListFailed
} from '@/lib/bot-catalog-snapshot'
import { useBotGroups } from '@/lib/bot-group-list'
import { selectExecutionHostDisplayLabel } from '@/runtime/hosts/display/execution-host-display-label'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { isHome } from '../../../../shared/bots/bot-homes'
import {
  getRepoExecutionHostId,
  getWorktreeExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId,
  toSshExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { resolveFolderWorkspaceRowHost } from '../../../../shared/folder-workspaces/folder-workspace-execution-host'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import type { QuiboSessionTab } from './QuiboAgentsView'
import { isHomeFolderRepo } from './quibo-home-folder-repo'
import { sessionTicketSlug } from './quibo-session-ticket'
import type { QuiboComputerOption } from './quibo-shell-types'

const folderName = (path: string): string =>
  path
    .replace(/[\\/]+$/, '')
    .split(/[\\/]/)
    .at(-1) || path

const computerHostId = ({ target }: QuiboComputerOption): ExecutionHostId =>
  target.kind === 'environment'
    ? toRuntimeExecutionHostId(target.environmentId)
    : LOCAL_EXECUTION_HOST_ID

const readAnsweredBotHosts = (): string =>
  readBotHostIds()
    .filter((id) => readBotHostListed(id) || readBotHostListFailed(id))
    .join('\n')
const subscribeToNothing = (): (() => void) => () => {}
const readNone = (): string => ''

/** The open workspaces on the selected computer (or all), git worktrees and folders alike. */
export function useQuiboAgentSessions(
  computers: readonly QuiboComputerOption[],
  activeComputer: QuiboComputerOption,
  waitingSlugs: ReadonlySet<string>
): QuiboSessionTab[] {
  const t = useTranslate()
  const repos = useAppStoreKey('repos')
  const worktreesByRepo = useAppStoreKey('worktreesByRepo')
  const folderWorkspaces = useAppStoreKey('folderWorkspaces')
  const projectGroups = useAppStoreKey('projectGroups')
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const botsEnabled = useBotsEnabled()
  const bots = useBots(botsEnabled)
  const groups = useBotGroups(botsEnabled)
  const answeredBotHosts = useSyncExternalStore(
    botsEnabled ? subscribeToBotCatalog : subscribeToNothing,
    botsEnabled ? readAnsweredBotHosts : readNone
  )

  return useMemo(() => {
    const byHost = new Map(
      computers
        .filter((computer) => !computer.isAllMachines)
        .map((computer) => [computerHostId(computer), computer] as const)
    )
    const answered = new Set(answeredBotHosts.split('\n'))
    const owners = [...bots, ...groups]
    const tabs: QuiboSessionTab[] = []
    const add = (
      hostId: ExecutionHostId,
      workspace: { id: string; path: string; branch: string; label: string; subtitle: string }
    ): void => {
      const computer = byHost.get(hostId)
      if (!activeComputer.isAllMachines && computer?.id !== activeComputer.id) {
        return
      }
      const ticketSlug = sessionTicketSlug(workspace)
      tabs.push({
        id: workspace.id,
        label: workspace.label,
        subtitle: workspace.subtitle,
        active: workspace.id === activeWorktreeId,
        live: true,
        waiting: ticketSlug !== null && waitingSlugs.has(ticketSlug),
        ticketSlug,
        computerId: computer?.id ?? null,
        computerName:
          computer?.label ?? selectExecutionHostDisplayLabel(useAppStore.getState(), hostId, { t })
      })
    }
    for (const repo of repos ?? []) {
      for (const worktree of worktreesByRepo?.[repo.id] ?? []) {
        if (!worktree.isArchived) {
          add(getWorktreeExecutionHostId(worktree, repo), {
            ...worktree,
            label: worktree.displayName || repo.displayName,
            subtitle: isHomeFolderRepo(repo.displayName)
              ? t('quibo.shell.nav.home', 'Home')
              : repo.displayName
          })
        }
      }
    }
    for (const folder of folderWorkspaces ?? []) {
      const botHost = getRepoExecutionHostId(folder)
      // Until its computer has listed its bots, only the path tells a bot's home.
      const mayBeHome =
        !answered.has(botHost) && /[\\/]\.orca[\\/]bots[\\/]/.test(folder.folderPath)
      if (folder.isArchived || mayBeHome || isHome(folder, owners)) {
        continue
      }
      const host = resolveFolderWorkspaceRowHost(
        { folderWorkspaces, projectGroups: projectGroups ?? [], repos: repos ?? [] },
        folder
      )
      if (host.kind === 'missing' || host.kind === 'ambiguous') {
        continue
      }
      const hostId =
        host.kind === 'runtime'
          ? toRuntimeExecutionHostId(host.environmentId)
          : host.kind === 'ssh'
            ? toSshExecutionHostId(host.targetId)
            : LOCAL_EXECUTION_HOST_ID
      add(hostId, {
        id: folderWorkspaceKey(folder.id),
        path: folder.folderPath,
        branch: '',
        label: folder.name,
        subtitle: folderName(folder.folderPath)
      })
    }
    return tabs
  }, [
    computers,
    activeComputer,
    waitingSlugs,
    repos,
    worktreesByRepo,
    folderWorkspaces,
    projectGroups,
    activeWorktreeId,
    bots,
    groups,
    answeredBotHosts,
    t
  ])
}
