/**
 * Agents of one kind, working or waiting for a person: what the engine counts, or the open sessions,
 * whichever is higher. A session whose ticket's agent waits belongs to the waiting ones only.
 */
export function resolveLiveAgentCount(engineAgents: number, openSessions: number): number {
  return Math.max(Math.max(0, engineAgents), Math.max(0, openSessions))
}

/** The engine's agents, or this computer's open terminals when those are more. */
export function liveAgentCounts(
  org: { runningAgentsCount: number; waitingAgentsCount?: number } | null,
  tabs: readonly { agent: unknown; waiting: boolean }[]
): { runningAgentsCount: number; waitingAgentsCount: number } {
  return {
    runningAgentsCount: resolveLiveAgentCount(
      org?.runningAgentsCount ?? 0,
      tabs.filter((tab) => tab.agent && !tab.waiting).length
    ),
    waitingAgentsCount: resolveLiveAgentCount(
      org?.waitingAgentsCount ?? 0,
      tabs.filter((tab) => tab.waiting).length
    )
  }
}
