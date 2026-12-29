import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { QuiboProposedStep } from '../../../../shared/quibo/workflow-request'
import type { QuiboWorkflowStep } from './quibo-workflow-graph'
import { runsInCloud } from './quibo-workflow-run'

/** A step while it is edited: its id stays when its name or place changes. */
export type QuiboDraftStep = { id: string; step: QuiboWorkflowStep }
export type QuiboStepKind = 'agent' | 'check' | 'person' | 'decision'
export type QuiboStepProblem = {
  id: string
  kind:
    | 'no-name'
    | 'same-name'
    | 'no-role'
    | 'returns-later'
    | 'no-way'
    | 'same-way'
    | 'goes-back'
    | 'too-late'
    | 'unreachable'
  name: string
}

export const isAgentStep = ({ kind }: QuiboWorkflowStep): boolean => !kind || kind === 'agent'

export const draftSteps = (steps: readonly QuiboWorkflowStep[]): QuiboDraftStep[] =>
  steps.map((step, index) => ({ id: String(index), step }))

/** As the engine takes them: a value that was cleared is left out. */
export const plainSteps = (list: readonly QuiboDraftStep[]): QuiboWorkflowStep[] =>
  list.map(({ step }) => {
    const plain = { ...step, name: step.name.trim() }
    for (const key of Object.keys(plain)) {
      if (plain[key] === undefined) {
        delete plain[key]
      }
    }
    return plain
  })

/** A proposal as a draft: a step that was there keeps its id, so it stays selected. */
export const proposedSteps = (
  list: readonly QuiboDraftStep[],
  proposed: readonly QuiboProposedStep[]
): QuiboDraftStep[] =>
  proposed.map(({ from, step }) => ({
    id: (from === null ? undefined : list[from]?.id) ?? createNonSecureContextUuid(),
    step
  }))

export function insertStep(
  list: readonly QuiboDraftStep[],
  index: number,
  { name, ...step }: QuiboWorkflowStep
): { list: QuiboDraftStep[]; id: string } {
  const taken = new Set(list.map((entry) => entry.step.name))
  let free = name
  for (let count = 2; taken.has(free); count++) {
    free = `${name} ${count}`
  }
  const id = createNonSecureContextUuid()
  return { list: list.toSpliced(index, 0, { id, step: { ...step, name: free } }), id }
}

export function moveStep(
  list: readonly QuiboDraftStep[],
  id: string,
  index: number
): QuiboDraftStep[] {
  const from = list.findIndex((entry) => entry.id === id)
  const moved = list[from]
  return moved ? list.toSpliced(from, 1).toSpliced(index, 0, moved) : [...list]
}

/** A way to the step goes with it. */
export function removeStep(list: readonly QuiboDraftStep[], id: string): QuiboDraftStep[] {
  const name = list.find((entry) => entry.id === id)?.step.name
  return list.filter((entry) => entry.id !== id).map((entry) => followName(entry, name, undefined))
}

/** A new name also goes to the steps that lead to it. */
export function changeStep(
  list: readonly QuiboDraftStep[],
  id: string,
  change: Partial<QuiboWorkflowStep>
): QuiboDraftStep[] {
  const before = list.find((entry) => entry.id === id)?.step.name
  const { name } = change
  return list.map((entry) => {
    if (entry.id === id) {
      return { ...entry, step: { ...entry.step, ...change } }
    }
    return name === undefined ? entry : followName(entry, before, name)
  })
}

/** The step with its ways to `before` leading to `name`. */
function followName(
  { id, step }: QuiboDraftStep,
  before: string | undefined,
  name: string | undefined
): QuiboDraftStep {
  const follow = <T>(to: T): T | string | undefined => (before && to === before ? name : to)
  const { returnsTo, goesTo } = step
  return returnsTo === before || goesTo === before
    ? { id, step: { ...step, returnsTo: follow(returnsTo), goesTo: follow(goesTo) } }
    : { id, step }
}

/** The steps that the one with this id can go on to instead of the next. */
export const laterSteps = (list: readonly QuiboDraftStep[], id: string): string[] =>
  list.slice(list.findIndex((entry) => entry.id === id) + 2).map(({ step }) => step.name)

const waysOn = (steps: readonly QuiboWorkflowStep[], index: number): number[] => {
  const { kind, goesTo } = steps[index]
  const named = steps.findIndex(({ name }) => name === goesTo)
  const other = named === -1 ? steps.length : named
  return kind === 'decision' ? [index + 1, other] : [goesTo === undefined ? index + 1 : other]
}

/** Every step a ticket can get to, and the end, without going through the one at `without`. */
export function reachableSteps(steps: readonly QuiboWorkflowStep[], without = -1): Set<number> {
  const reached = new Set([0])
  for (const index of steps.keys()) {
    if (reached.has(index) && index !== without) {
      waysOn(steps, index).forEach((next) => reached.add(next))
    }
  }
  return reached
}

/** Where the work ends up when a step fails: only an agent can take it again. */
export const returnTargets = (list: readonly QuiboDraftStep[], id: string): string[] =>
  list
    .slice(
      0,
      list.findIndex((entry) => entry.id === id)
    )
    .filter(({ step }) => isAgentStep(step))
    .map(({ step }) => step.name)

/** Only an agent that ends with pass or fail can send work back, and a cloud session cannot. */
export const returnChange = (
  step: QuiboWorkflowStep,
  returnsTo: string | undefined
): Partial<QuiboWorkflowStep> =>
  returnsTo && isAgentStep(step) ? { returnsTo, kind: 'agent', verdict: true } : { returnsTo }

export const placeChange = (inCloud: boolean): Partial<QuiboWorkflowStep> =>
  inCloud
    ? { runsOn: 'claude-cloud', verdict: undefined, returnsTo: undefined }
    : { runsOn: undefined, model: undefined }

/** The agents beside the step's own; without any, nothing works at the same time. */
export const teamChange = (
  { together }: QuiboWorkflowStep,
  team: NonNullable<QuiboWorkflowStep['team']>
): Partial<QuiboWorkflowStep> =>
  team.length > 0 ? { team, together } : { team: undefined, together: undefined }

function wayProblem(
  steps: readonly QuiboWorkflowStep[],
  index: number
): QuiboStepProblem['kind'] | null {
  const { kind, goesTo, decides } = steps[index]
  const to = steps.findIndex(({ name }) => name === goesTo)
  const merge = steps.findIndex(({ passesOn }) => passesOn === 'merge')
  if (typeof goesTo === 'string' && to <= index) {
    return 'goes-back'
  }
  if (kind === 'decision') {
    return goesTo === undefined || index === steps.length - 1
      ? 'no-way'
      : to === index + 1
        ? 'same-way'
        : decides !== 'agent' && merge !== -1 && index > merge
          ? 'too-late'
          : null
  }
  return null
}

/** What the engine would refuse, found while it is edited. */
export function draftProblems(list: readonly QuiboDraftStep[]): QuiboStepProblem[] {
  const steps = list.map(({ step }) => step)
  const reached = reachableSteps(steps)
  return list.flatMap(({ id, step }, index): QuiboStepProblem[] => {
    const name = step.name.trim()
    const { returnsTo } = step
    const problem = !name
      ? 'no-name'
      : list.some((other) => other.id !== id && other.step.name.trim() === name)
        ? 'same-name'
        : isAgentStep(step) && !runsInCloud(step) && !step.role && !step.instructions?.trim()
          ? 'no-role'
          : returnsTo && !list.slice(0, index).some((other) => other.step.name === returnsTo)
            ? 'returns-later'
            : (wayProblem(steps, index) ?? (reached.has(index) ? null : 'unreachable'))
    return problem ? [{ id, kind: problem, name }] : []
  })
}
