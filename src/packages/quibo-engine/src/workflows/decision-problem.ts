import type { WorkflowStep } from '../contracts'
import { reachableSteps } from './step-paths'

type Rules = Omit<WorkflowStep, 'needsApproval' | 'instructions'> & { needsApproval?: boolean }

function ownProblem(step: Rules): string | undefined {
  const { name, kind, decides, ways } = step
  if (kind !== 'decision') {
    return decides || ways ? `Step ${name}: only a decision has ways` : undefined
  }
  if (!decides || !ways) {
    return `Step ${name}: a decision needs what it looks at and the names of its two ways`
  }
  if (ways[0] === ways[1]) {
    return `Step ${name}: the two ways need different names`
  }
  if (step.goesTo === undefined) {
    return `Step ${name}: a decision needs a step for ${ways[1]} to go to`
  }
  const { needsApproval, returnsTo, verdict, passesOn, requires, reviewer, runsOn } = step
  if (needsApproval || returnsTo || verdict || passesOn || requires || reviewer || runsOn) {
    return `Step ${name}: a decision only chooses a way`
  }
  return decides !== 'agent' && step.role
    ? `Step ${name}: only a decision an agent makes has a role`
    : undefined
}

/** What is wrong with the decisions and with where steps go on to, or undefined. */
export function decisionProblem(steps: Rules[]): string | undefined {
  const merge = steps.findIndex(({ passesOn }) => passesOn)
  for (const [index, step] of steps.entries()) {
    const { name, kind, decides, goesTo } = step
    const problem = ownProblem(step)
    if (problem) {
      return problem
    }
    if (kind === 'decision' && decides !== 'agent' && merge !== -1 && index > merge) {
      return `Step ${name}: a decision about the pull request comes before the step that passes on the merge`
    }
    if (kind === 'decision' && index === steps.length - 1) {
      return `Step ${name}: a decision needs a step after it`
    }
    if (!goesTo) {
      continue
    }
    const named = steps.flatMap((other, at) => (other.name === goesTo ? [at] : []))
    if (named.length !== 1) {
      return `Step ${name} goes on to ${goesTo}, which ${named.length ? 'is the name of several steps' : 'is not a step'}`
    }
    if (named[0] <= index) {
      return `Step ${name} goes on to ${goesTo}, which is not a later step`
    }
    if (kind === 'decision' && named[0] === index + 1) {
      return `Step ${name}: both ways lead to ${goesTo}`
    }
  }
  const reached = reachableSteps(steps)
  const lost = steps.find((_step, index) => !reached.has(index))
  return lost && `No step leads to ${lost.name}`
}
