import type { StepKind, WorkflowStep } from '../contracts'
import { decisionProblem } from './decision-problem'

/** Approvals are found by step name, so a person step must be the only one with its name. */
export const sharedPersonStep = (steps: { name: string; kind?: StepKind }[]): string | undefined =>
  steps.find(
    (step) =>
      step.kind === 'person' && steps.some((other) => other !== step && other.name === step.name)
  )?.name

type StepRules = Pick<
  WorkflowStep,
  | 'name'
  | 'kind'
  | 'role'
  | 'returnsTo'
  | 'verdict'
  | 'passesOn'
  | 'requires'
  | 'reviewer'
  | 'runsOn'
  | 'model'
  | 'decides'
  | 'ways'
  | 'goesTo'
  | 'team'
  | 'together'
> & { needsApproval?: boolean }

/** What is wrong with the steps that wait for GitHub, or undefined. */
function githubProblem(steps: StepRules[]): string | undefined {
  const merge = steps.findIndex(({ passesOn }) => passesOn)
  for (const [index, step] of steps.entries()) {
    const { name, kind, passesOn, requires } = step
    if (kind === 'check' && (step.role || step.needsApproval)) {
      return `Step ${name}: a check step has no role and no gate`
    }
    if (kind === 'check' && merge !== -1 && index > merge) {
      return `Step ${name}: a check step comes before the step that passes on the merge`
    }
    if (step.reviewer && kind !== 'check') {
      return `Step ${name}: only a check step can have a reviewer`
    }
    if (passesOn && kind !== 'person') {
      return `Step ${name}: only a person step can pass on the merge`
    }
    if (passesOn && index !== merge) {
      return `Step ${name}: only one step can pass on the merge`
    }
    if (requires && (merge === -1 || index <= merge)) {
      return `Step ${name} requires a merge, but no earlier step passes on one`
    }
  }
  return undefined
}

function cloudProblem(steps: StepRules[]): string | undefined {
  for (const { name, kind, verdict, runsOn, model } of steps) {
    if (runsOn && kind && kind !== 'agent') {
      return `Step ${name}: only an agent step can run on Claude cloud`
    }
    if (runsOn && verdict) {
      return `Step ${name}: a Claude cloud session cannot give a verdict`
    }
    if (model && !runsOn) {
      return `Step ${name}: only a step that runs on Claude cloud can name its model`
    }
  }
  return undefined
}

function teamProblem(steps: StepRules[]): string | undefined {
  for (const { name, kind, role, team, together } of steps) {
    if (together && !team) {
      return `Step ${name}: only a step with several agents runs them at the same time`
    }
    if (team && ((kind && kind !== 'agent') || !role)) {
      return `Step ${name}: only an agent step with a role can have more agents`
    }
    if (team && new Set([role, ...team.map((other) => other.role)]).size <= team.length) {
      return `Step ${name}: each of its agents needs a different role`
    }
  }
  return undefined
}

/** What is wrong with how the steps depend on each other, or undefined. */
export function stepProblem(steps: StepRules[]): string | undefined {
  const problem =
    githubProblem(steps) ?? cloudProblem(steps) ?? teamProblem(steps) ?? decisionProblem(steps)
  if (problem) {
    return problem
  }
  for (const [index, { name, kind, returnsTo, verdict }] of steps.entries()) {
    if (verdict && kind !== 'agent') {
      return `Step ${name}: only a step with kind agent can give a verdict`
    }
    if (!returnsTo) {
      continue
    }
    if (kind !== 'person' && kind !== 'check' && !verdict) {
      return `Step ${name}: only a person step, a check or one with a verdict can return`
    }
    const named = steps.flatMap((step, at) => (step.name === returnsTo ? [at] : []))
    if (named.length !== 1) {
      return `Step ${name} returns to ${returnsTo}, which ${named.length ? 'is the name of several steps' : 'is not a step'}`
    }
    if (named[0] >= index) {
      return `Step ${name} returns to ${returnsTo}, which is not an earlier step`
    }
    const { kind: target } = steps[named[0]]
    if (target === 'person' || target === 'check' || target === 'decision') {
      return `Step ${name} returns to ${returnsTo}, which is a ${target} step`
    }
  }
  return undefined
}
