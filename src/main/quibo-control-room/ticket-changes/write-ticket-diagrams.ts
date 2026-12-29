import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import type { QuiboTicketDiagrams } from '../../../shared/quibo/ticket-changes'
import { changeDiagramsPrompt, parseChangeDiagrams } from '../../../shared/quibo/ticket-diagrams'
import { truncateDiffForPrompt } from '../../../shared/source-control/ai/generation/commit-message-prompt'
import { prepareAgent } from '../ask-agent-once'
import type { TicketChangesRead } from './read-ticket-changes'

const PATCH_BUDGET = 120_000
/** For agents that take the prompt as an argument, which Windows and Linux limit. */
const SMALL_PATCH_BUDGET = 12_000

/** One tool-free run of the agent chosen for pull request text. Throws with what went wrong. */
export async function writeTicketDiagrams(
  runtime: OrcaRuntimeService,
  title: string,
  laneId: string,
  { changes, readPatch }: Extract<TicketChangesRead, { readPatch: () => Promise<string> }>
): Promise<QuiboTicketDiagrams> {
  const ask = await prepareAgent(runtime, laneId)
  const patch = await readPatch()
  const { base, files, headOid } = changes
  const run = (budget: number): ReturnType<typeof ask> =>
    ask(changeDiagramsPrompt({ title, base, files, patch: truncateDiffForPrompt(patch, budget) }))

  let budget = PATCH_BUDGET
  let answer = await run(budget)
  if (!answer) {
    budget = SMALL_PATCH_BUDGET
    answer = await run(budget)
  }
  if (!answer) {
    throw new Error('The change is too long for this agent.')
  }
  const diagrams = parseChangeDiagrams(answer.said, files)
  if (!diagrams) {
    throw new Error('The agent did not answer with two diagrams.')
  }
  return {
    ...diagrams,
    headOid,
    base,
    files,
    createdAt: new Date().toISOString(),
    agentLabel: answer.agentLabel,
    partial: patch.length > budget
  }
}
