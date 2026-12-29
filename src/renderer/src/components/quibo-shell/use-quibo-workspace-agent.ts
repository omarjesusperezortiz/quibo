import { agentStatusEvidenceObservedAt } from '../../../../shared/agent-status/contracts/agent-status-freshness'
import type { DashboardAgentRow } from '../dashboard/rows/dashboard-agent-row'
import { useWorktreeAgentRows } from '../sidebar/workspace-card/activity/useWorktreeAgentRows'

/** The agent to show for a workspace: the one at work, else the one that did something last. */
export function useQuiboWorkspaceAgent(workspaceId: string | null): DashboardAgentRow | null {
  return (
    useWorktreeAgentRows(workspaceId ?? '', workspaceId !== null)
      .filter(({ rowSource }) => rowSource !== 'subagent')
      .sort(
        (a, b) =>
          Number(b.entry.state === 'working') - Number(a.entry.state === 'working') ||
          agentStatusEvidenceObservedAt(b.entry) - agentStatusEvidenceObservedAt(a.entry)
      )[0] ?? null
  )
}
