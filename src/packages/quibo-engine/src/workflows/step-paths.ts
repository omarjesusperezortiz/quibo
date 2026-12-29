import type { WorkflowStep } from '../contracts'

type Linked = Pick<WorkflowStep, 'name' | 'kind' | 'goesTo'>

/** Where `goesTo` leads: null is the end of the workflow. */
const target = (steps: Linked[], goesTo: string | null | undefined): number => {
  const at = goesTo ? steps.findIndex(({ name }) => name === goesTo) : -1
  return at === -1 ? steps.length : at
}

/** The step after the one at `index`; after a decision, the one its first way leads to. */
export const nextStep = (steps: Linked[], index: number): number => {
  const { kind, goesTo } = steps[index]
  return kind === 'decision' || goesTo === undefined ? index + 1 : target(steps, goesTo)
}

/** The step the second way of the decision at `index` leads to. */
export const otherStep = (steps: Linked[], index: number): number =>
  target(steps, steps[index].goesTo)

/** Every step some ticket can get to. Steps only lead forward, so one pass finds them all. */
export function reachableSteps(steps: Linked[]): Set<number> {
  const reached = new Set([0])
  for (const [index, { kind }] of steps.entries()) {
    if (reached.has(index)) {
      reached.add(nextStep(steps, index))
      if (kind === 'decision') {
        reached.add(otherStep(steps, index))
      }
    }
  }
  return reached
}
