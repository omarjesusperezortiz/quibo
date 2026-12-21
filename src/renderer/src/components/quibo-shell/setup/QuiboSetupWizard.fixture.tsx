import { defineFixture } from '../../../component-fixtures/component-fixture'
import { getQuiboSetupProgress } from './quibo-setup-model'
import { QuiboSetupChecklist } from './QuiboSetupChecklist'
import { QuiboSetupWizard } from './QuiboSetupWizard'

const progress = getQuiboSetupProgress(
  { pairedHostCount: 0, ticketSourceConnected: true, aiAccountDetected: false, workflowCount: 0 },
  { dismissed: false, skipped: [] }
)
const noop = (): void => {}

export const wizard = defineFixture({
  width: 900,
  render: () => (
    <div className="dark relative h-[560px] bg-[#0b0b0c]">
      <QuiboSetupWizard
        progress={progress}
        hostLabel="Mac mini"
        pairedHostCount={0}
        onAction={noop}
        onSetSkipped={noop}
        onClose={noop}
        onDismiss={noop}
      />
    </div>
  )
})

export const checklist = defineFixture({
  width: 900,
  render: () => (
    <div className="dark bg-[#0b0b0c] p-5">
      <QuiboSetupChecklist
        progress={progress}
        hostLabel="Mac mini"
        onAction={noop}
        onOpenWizard={noop}
        onHide={noop}
      />
    </div>
  )
})
