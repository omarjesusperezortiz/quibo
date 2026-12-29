import type React from 'react'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { QuiboWorkflowCanvas } from './QuiboWorkflowCanvas'
import { QuiboWorkflowList } from './QuiboWorkflowList'
import type { QuiboWorkflow } from './quibo-workflow-graph'

const merge = {
  name: 'merge',
  kind: 'person',
  role: 'owner',
  needsApproval: true,
  passesOn: 'merge'
}
const workflows: QuiboWorkflow[] = [
  {
    name: 'feature',
    steps: [
      { name: 'spec', kind: 'agent', role: 'architect' },
      {
        name: 'approve-spec',
        kind: 'person',
        role: 'owner',
        needsApproval: true,
        returnsTo: 'spec'
      },
      { name: 'implementation', kind: 'agent', role: 'engineer' },
      {
        name: 'verification',
        kind: 'agent',
        role: 'tester',
        verdict: true,
        returnsTo: 'implementation'
      },
      { name: 'review', kind: 'check', returnsTo: 'implementation' },
      { ...merge, returnsTo: 'implementation' }
    ]
  },
  {
    name: 'chore',
    disabled: true,
    steps: [{ name: 'implementation', role: 'engineer' }, merge]
  }
]

const style: React.CSSProperties = { ...QUIBO_SHELL_THEME_VARS, height: 460 }

const canvas = (width: number, fit = false) =>
  defineFixture({
    width,
    render: () => (
      <div className="dark flex bg-background text-foreground" style={style}>
        <QuiboWorkflowCanvas workflow={workflows[0]} run={null} onOpenSession={() => {}} />
      </div>
    ),
    interact: (frame) => {
      if (fit) {
        frame.querySelector<HTMLElement>('[aria-label="Fit to screen"]')?.click()
      }
    }
  })

export const list = defineFixture({
  width: 1100,
  render: () => (
    <div className="dark bg-background p-5 text-foreground" style={QUIBO_SHELL_THEME_VARS}>
      <QuiboWorkflowList
        workflows={workflows}
        drafts={[]}
        runsOf={() => []}
        startsAlone={({ name }) => name === 'feature'}
        locked={false}
        saving={null}
        onStartsAlone={() => {}}
        onOpen={() => {}}
      />
    </div>
  )
})
export const wide = canvas(1480)
export const fitted = canvas(1000, true)
