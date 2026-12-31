import {
  resolveOpenTabOccupantAgent,
  type OpenTabOccupantAgentInput
} from '@/lib/agent-session/tab-identity/open-tab-occupant-agent'
import { resolveSiblingTabAgent } from '@/lib/agent-session/tab-identity/tab-agent'
import {
  selectCompletedTabAgentPanes,
  selectLiveTabAgentPanes
} from '@/lib/agent-session/tab-identity/tab-agent-status-index'
import { ownWorkspaceEntries } from '@/lib/workspace/ownership/own-workspace-entries'
import { isTerminalLeafId, makePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import { tabHasLivePty } from '../../../../shared/workspace-layout/terminal-surfaces/tab-has-live-pty'
import type {
  TerminalLayoutSnapshot,
  TerminalTab
} from '../../../../shared/workspace-layout/terminal-tab-types'

export type QuiboAgentEvidence = Pick<
  OpenTabOccupantAgentInput,
  'agentStatusByPaneKey' | 'sleepingAgentSessionsByPaneKey'
> & {
  paneForegroundAgentByPaneKey: NonNullable<
    OpenTabOccupantAgentInput['paneForegroundAgentByPaneKey']
  >
  tabsByWorktree: Readonly<Record<string, readonly TerminalTab[]>>
  ptyIdsByTabId: Record<string, string[]>
  terminalLayoutsByTabId: Readonly<Record<string, TerminalLayoutSnapshot>>
}

function runsAgent(tab: TerminalTab, evidence: QuiboAgentEvidence): boolean {
  if (!tabHasLivePty(evidence.ptyIdsByTabId, tab.id)) {
    return false
  }
  const layout = evidence.terminalLayoutsByTabId[tab.id]
  const leaf = layout?.activeLeafId
  const focused =
    leaf && isTerminalLeafId(leaf)
      ? evidence.paneForegroundAgentByPaneKey[makePaneKey(tab.id, leaf)]
      : undefined
  // Why: an agent that quit leaves its last status behind, but the shell is back in front.
  if (focused?.shellForeground) {
    return resolveSiblingTabAgent(evidence.agentStatusByPaneKey, layout, tab.id) !== null
  }
  return (
    resolveOpenTabOccupantAgent({
      tabId: tab.id,
      title: tab.title,
      defaultTitle: tab.defaultTitle,
      launchAgent: tab.launchAgent,
      layout,
      agentStatusByPaneKey: evidence.agentStatusByPaneKey,
      sleepingAgentSessionsByPaneKey: evidence.sleepingAgentSessionsByPaneKey,
      paneForegroundAgentByPaneKey: evidence.paneForegroundAgentByPaneKey
    }) !== null
  )
}

/** Workspaces whose agent waits for a person, by the rule of the workspace's own status dot. */
export function askingWorkspaceIds(evidence: QuiboAgentEvidence): ReadonlySet<string> {
  const { projection } = evidence.agentStatusByPaneKey
  return new Set(
    [...agentWorkspaceIds(evidence)].filter((id) => projection.summary(id).hasPermission)
  )
}

/** Workspaces where an agent runs in a terminal; a plain shell is no agent. */
export function agentWorkspaceIds(evidence: QuiboAgentEvidence): ReadonlySet<string> {
  return new Set(
    ownWorkspaceEntries(evidence.tabsByWorktree)
      .filter(([, tabs]) => tabs.some((tab) => runsAgent(tab, evidence)))
      .map(([id]) => id)
  )
}

/** Workspaces whose agents all said they finished; one that never reported is not known to be. */
export function doneWorkspaceIds({
  tabsByWorktree,
  agentStatusByPaneKey
}: Pick<QuiboAgentEvidence, 'tabsByWorktree' | 'agentStatusByPaneKey'>): ReadonlySet<string> {
  return new Set(
    ownWorkspaceEntries(tabsByWorktree)
      .filter(
        ([, tabs]) =>
          tabs.some(
            ({ id }) => selectCompletedTabAgentPanes(agentStatusByPaneKey, id).length > 0
          ) &&
          tabs.every(({ id }) => selectLiveTabAgentPanes(agentStatusByPaneKey, id).length === 0)
      )
      .map(([id]) => id)
  )
}
