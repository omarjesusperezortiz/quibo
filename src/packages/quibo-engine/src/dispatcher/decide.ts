import type { WorkflowStep } from '../contracts'
import { nextStep, otherStep } from '../workflows/step-paths'
import type { Move, Position } from './position'
import { moveOn } from './position-moves'

/** Changes of fewer lines than this are small. */
export const SMALL_CHANGE_LINES = 100

/** Whether GitHub, and no agent or person, answers this step. */
export const asksGithub = ({ kind, decides }: Pick<WorkflowStep, 'kind' | 'decides'>): boolean =>
  kind === 'check' || (kind === 'decision' && decides !== 'agent')

/** Takes the ticket down one way of the decision at `index`. */
export function decide(
  position: Position,
  steps: WorkflowStep[],
  index: number,
  first: boolean,
  why: string | null
): Move {
  const { name, ways = ['Yes', 'No'] } = steps[index]
  const way = ways[first ? 0 : 1]
  const move = moveOn(
    position,
    steps,
    first ? nextStep(steps, index) : otherStep(steps, index),
    index
  )
  const text = `${name}: ${way}${why ? `, because ${why}` : ''}`
  return {
    ...move,
    events: [{ type: 'step.decided', data: { text, step: name, way, why } }, ...move.events]
  }
}
