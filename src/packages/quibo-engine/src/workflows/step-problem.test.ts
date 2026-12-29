import { expect, it } from 'vitest'
import type { WorkflowStep } from '../contracts'
import { stepProblem } from './step-problem'

const step = (name: string, more: Partial<WorkflowStep> = {}): WorkflowStep => ({
  name,
  needsApproval: more.kind === 'person',
  kind: 'agent',
  ...more
})
const decision = (goesTo: string | null, more: Partial<WorkflowStep> = {}) =>
  step('small', { kind: 'decision', decides: 'size', ways: ['Yes', 'No'], goesTo, ...more })
const merge = step('merge', { kind: 'person', passesOn: 'merge' })

it.each([
  [undefined, [step('a'), decision('c'), step('b', { goesTo: 'merge' }), step('c'), merge]],
  [undefined, [step('a'), decision(null), step('b')]],
  ['both ways lead to b', [decision('b'), step('b')]],
  ['not a later step', [step('a'), decision('a'), step('b')]],
  ['not a step', [decision('gone'), step('b')]],
  ['needs a step after it', [step('a'), decision(null)]],
  ['No step leads to b', [step('a', { goesTo: 'c' }), step('b'), step('c')]],
  ['comes before the step that passes on the merge', [merge, decision(null), step('b')]],
  ['only chooses a way', [decision(null, { returnsTo: 'a' }), step('b')]],
  [undefined, [step('a', { role: 'dev', team: [{ role: 'qa' }], together: true })]],
  ['needs a different role', [step('a', { role: 'dev', team: [{ role: 'dev' }] })]],
  ['only an agent step with a role', [step('a', { kind: 'check', team: [{ role: 'qa' }] })]],
  ['which is a decision step', [decision(null), step('b', { verdict: true, returnsTo: 'small' })]]
])('says %s', (problem, steps) => {
  const found = stepProblem(steps)
  return problem ? expect(found).toContain(problem) : expect(found).toBeUndefined()
})
