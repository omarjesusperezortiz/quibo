import { describe, expect, it } from 'vitest'
import { parseWorkflowRequestAnswer } from './workflow-request'

const build = { name: 'build', role: 'worker', instructions: 'Build it.', needsApproval: false }
const test = {
  name: 'test',
  kind: 'agent',
  role: 'tester',
  verdict: true,
  returnsTo: 'build',
  needsApproval: false,
  futureField: 'kept'
}
const merge = {
  name: 'merge',
  kind: 'person',
  role: 'owner',
  passesOn: 'merge',
  needsApproval: true
}
const before = [build, test, merge]
const said = (steps: unknown): string =>
  `Here it is:\n\`\`\`json\n${JSON.stringify({ answer: 'Done.', steps })}\n\`\`\``

describe('a workflow change that an agent proposes', () => {
  it('keeps what the answer does not name, also what this version does not know', () => {
    const { steps } = parseWorkflowRequestAnswer(
      said([{ from: 'build' }, { from: 'test' }, { from: 'merge' }]),
      before
    )
    expect(steps?.map(({ step }) => step)).toEqual(before)
  })

  it('follows a renamed step and drops a way back to a removed one', () => {
    const renamed = parseWorkflowRequestAnswer(
      said([{ from: 'build', name: 'code' }, { from: 'test' }, { from: 'merge' }]),
      before
    )
    expect(renamed.steps?.[1].step.returnsTo).toBe('code')
    const removed = parseWorkflowRequestAnswer(said([{ from: 'test' }, { from: 'merge' }]), before)
    expect(removed.steps?.[0].step).not.toHaveProperty('returnsTo')
  })

  it('makes a decision, whose way follows a renamed step', () => {
    const { steps } = parseWorkflowRequestAnswer(
      said([
        { from: 'build' },
        { from: null, name: 'small?', kind: 'decision', decides: 'size', goesTo: 'test' },
        { from: null, name: 'note', kind: 'agent', role: 'worker', goesTo: 'END' },
        { from: 'test', name: 'try' },
        { from: 'merge' }
      ]),
      before
    )
    expect(steps?.slice(1, 3).map(({ step }) => step)).toEqual([
      {
        name: 'small?',
        kind: 'decision',
        needsApproval: false,
        decides: 'size',
        ways: ['Yes', 'No'],
        goesTo: 'try'
      },
      { name: 'note', kind: 'agent', role: 'worker', needsApproval: false, goesTo: null }
    ])
  })

  it('makes new steps that the engine takes', () => {
    const { steps } = parseWorkflowRequestAnswer(
      said([
        { from: 'build' },
        { from: null, name: 'audit', kind: 'agent', role: 'reviewer', returnsTo: 'build' },
        { from: null, name: 'your ok', kind: 'person', returnsTo: 'audit' },
        { from: 'merge' }
      ]),
      before
    )
    expect(steps?.slice(1, 3)).toEqual([
      {
        from: null,
        step: {
          name: 'audit',
          kind: 'agent',
          role: 'reviewer',
          needsApproval: false,
          verdict: true,
          returnsTo: 'build'
        }
      },
      {
        from: null,
        step: {
          name: 'your ok',
          kind: 'person',
          role: 'owner',
          needsApproval: true,
          returnsTo: 'audit'
        }
      }
    ])
  })

  it('puts agents beside the one of a step, each once', () => {
    const team = [{ role: 'qa', instructions: 'Test it.' }, { role: 'qa' }, { role: 'dev' }]
    const { steps } = parseWorkflowRequestAnswer(
      said([{ from: null, name: 'both', kind: 'agent', role: 'dev', team, together: true }]),
      before
    )
    expect(steps?.[0].step).toMatchObject({
      team: [{ role: 'qa', instructions: 'Test it.' }],
      together: true
    })
  })

  it('refuses a step it made up', () => {
    expect(() => parseWorkflowRequestAnswer(said([{ from: 'deploy' }]), before)).toThrow()
  })
})
