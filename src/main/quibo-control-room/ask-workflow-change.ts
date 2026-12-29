import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  parseWorkflowRequestAnswer,
  workflowRequestPrompt,
  type QuiboWorkflowRequestAnswer
} from '../../shared/quibo/workflow-request'
import type { QuiboAskWorkflowChangeArgs } from '../../shared/rpc-contract/quibo/workflow-params'
import { prepareAgent } from './ask-agent-once'

/** An agent without tools proposes the steps. Nothing is saved: a person does that. */
export async function askQuiboWorkflowChange(
  { orgName, ...question }: QuiboAskWorkflowChangeArgs,
  runtime: OrcaRuntimeService
): Promise<QuiboWorkflowRequestAnswer> {
  try {
    const ask = await prepareAgent(runtime, `quibo-workflow:${orgName}:${question.name}`)
    const answer = await ask(workflowRequestPrompt(question))
    if (!answer) {
      return { status: 'unavailable', error: 'The workflow is too long for this agent.' }
    }
    try {
      return { status: 'answered', ...parseWorkflowRequestAnswer(answer.said, question.steps) }
    } catch {
      return { status: 'unavailable', error: 'The agent gave no usable answer. Ask again.' }
    }
  } catch (error) {
    return { status: 'unavailable', error: error instanceof Error ? error.message : String(error) }
  }
}
