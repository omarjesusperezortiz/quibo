import { homedir } from 'node:os'
import { prepareGenerationTarget } from '../agent-hooks/first-work/first-work-generation-target'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { runGenerationRequest } from '../text-generation/agent-generation-request'
import { resolveCommitMessageSettings } from '../text-generation/commit-message-text-generation'
import { spawnSourceControlAgent } from '../text-generation/execution/source-control-agent-launch'
import { LOCAL_COMMIT_MESSAGE_HOST_KEY } from '../../shared/source-control/ai/generation/commit-message-host-key'

/** Runs a prompt, and answers null when it is too long for how the agent takes it. */
export type AskAgent = (
  prompt: string
) => Promise<{ said: string; agentLabel: string | null } | null>

/** The agent chosen for pull request text, without tools. Throws with what went wrong. */
export async function prepareAgent(runtime: OrcaRuntimeService, laneId: string): Promise<AskAgent> {
  const resolved = resolveCommitMessageSettings(
    runtime.requireStore().getSettings(),
    LOCAL_COMMIT_MESSAGE_HOST_KEY,
    'pullRequest',
    null
  )
  if (!resolved.ok) {
    throw new Error(resolved.error)
  }
  // The home folder, not a checkout: what the agent reads about must not configure it.
  const prepared = await prepareGenerationTarget(
    { worktreeId: '', cwd: homedir() },
    resolved.params.agentId,
    {
      getAgentEnvResolvers: () => runtime.getCommitMessageAgentEnvironmentResolvers(),
      getGenerationRuntime: () => ({ kind: 'host' })
    }
  )
  if (prepared.kind !== 'ready' || prepared.target.kind !== 'local') {
    throw new Error("The agent's account could not be prepared.")
  }
  const target = { ...prepared.target, laneId }
  return async (prompt) => {
    const result = await runGenerationRequest({
      params: resolved.params,
      prompt,
      target,
      // The tool-free operation: what the agent reads must not talk it into using a tool.
      operation: 'dictation-cleanup',
      spawnAgent: spawnSourceControlAgent
    })
    if (result.success) {
      return { said: result.rawOutput, agentLabel: result.agentLabel ?? null }
    }
    if (
      result.errorCode === 'promptTooLargeForWindows' ||
      result.errorCode === 'promptTooLargeForArgument'
    ) {
      return null
    }
    throw new Error(result.error)
  }
}
