import { useMemo } from 'react'
import { useShallow } from '@/store/shallow'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import type { Repo } from '../../../../shared/repository/repo-types'
import { doneWorkspaceIds } from './quibo-agent-workspaces'
import { agentsByComputer } from './quibo-computer-agents'
import { nameByMachine } from './quibo-computer-name-address'
import { useQuiboAgentScope } from './use-quibo-agent-scope'
import { useQuiboAutomationsReading, useQuiboOrgAutomations } from './use-quibo-org-automations'
import type { QuiboShellState } from './use-quibo-shell-state'

type Scope = Parameters<typeof useQuiboAgentScope>

/** Sessions and automations sorted out by organisation, and its agents on each computer. */
export function useQuiboOrgWork(
  state: QuiboShellState,
  repos: readonly Repo[],
  unplacedTabs: Scope[1],
  cloudSessions: Scope[2],
  cardTitles: Scope[3]
) {
  const reading = useQuiboAutomationsReading(state)
  const {
    ownerOf,
    sessionTabs: placedTabs,
    ...sessions
  } = useQuiboAgentScope(state, unplacedTabs, cloudSessions, cardTitles, reading.key)
  const automations = useQuiboOrgAutomations(reading, repos, ownerOf)
  const { fleet, activeOrg } = state
  const sessionTabs = useMemo(() => nameByMachine(placedTabs, fleet), [placedTabs, fleet])
  const ownTabs = useMemo(() => sessionTabs.filter(({ owner }) => owner === 'org'), [sessionTabs])
  const doneIds = useAppStoreFields(
    ['tabsByWorktree', 'agentStatusByPaneKey'],
    useShallow(doneWorkspaceIds)
  )
  // An agent that finished and keeps its terminal open is listed, but is not running.
  const busyTabs = useMemo(
    () => ownTabs.filter(({ id, waiting }) => waiting || !doneIds.has(id)),
    [ownTabs, doneIds]
  )
  const computerAgents = useMemo(
    () => agentsByComputer(fleet, activeOrg, busyTabs),
    [fleet, activeOrg, busyTabs]
  )
  return { ...sessions, sessionTabs, ownTabs, busyTabs, automations, computerAgents }
}
