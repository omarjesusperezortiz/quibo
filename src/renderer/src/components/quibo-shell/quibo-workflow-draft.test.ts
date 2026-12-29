import { describe, expect, it } from 'vitest'
import {
  changeStep,
  draftProblems,
  draftSteps,
  insertStep,
  moveStep,
  plainSteps,
  removeStep
} from './quibo-workflow-draft'

const steps = [
  { name: 'build', kind: 'agent', role: 'worker', reviewer: { login: 'bot' } },
  { name: 'test', kind: 'agent', role: 'tester', verdict: true, returnsTo: 'build' },
  { name: 'merge', kind: 'person', needsApproval: true, returnsTo: 'build' }
]
const list = draftSteps(steps)

describe('editing the steps of a workflow', () => {
  it('keeps what it does not know, and changes nothing by itself', () => {
    expect(plainSteps(list)).toEqual(steps)
  })

  it('renames the ways back with the step, and drops them when it goes', () => {
    const backs = (edited: typeof list) => plainSteps(edited).map(({ returnsTo }) => returnsTo)
    expect(backs(changeStep(list, '0', { name: 'make' }))).toEqual([undefined, 'make', 'make'])
    expect(plainSteps(removeStep(list, '0')).some((step) => 'returnsTo' in step)).toBe(false)
  })

  it('keeps the ways of a decision with its steps, and finds one that leads nowhere', () => {
    const decision = { name: 'ok?', kind: 'decision', decides: 'size', goesTo: 'merge' }
    const { list: more, id } = insertStep(list, 1, decision)
    const seen = (edited: typeof list) => draftProblems(edited).map(({ kind }) => kind)
    expect(seen(more)).toEqual([])
    expect(plainSteps(changeStep(more, '2', { name: 'ship' }))[1].goesTo).toBe('ship')
    expect(seen(removeStep(more, '2'))).toEqual(['no-way'])
    expect(seen(moveStep(more, id, 2))).toEqual(['same-way'])
    expect(seen(changeStep(list, '0', { goesTo: 'merge' }))).toEqual(['unreachable'])
  })

  it('finds a step that would return to a later one, and a name used twice', () => {
    expect(draftProblems(list)).toEqual([])
    expect(draftProblems(moveStep(list, '0', 1))).toEqual([
      { id: '1', kind: 'returns-later', name: 'test' }
    ])
    const { list: more, id } = insertStep(list, 1, { name: 'build', role: 'worker' })
    expect(plainSteps(more).map(({ name }) => name)).toEqual(['build', 'build 2', 'test', 'merge'])
    expect(draftProblems(changeStep(more, id, { name: 'test' })).map(({ kind }) => kind)).toEqual([
      'same-name',
      'same-name'
    ])
  })
})
