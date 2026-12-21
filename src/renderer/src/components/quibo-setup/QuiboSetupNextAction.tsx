import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { QUIBO_SETUP_STEP_IDS } from '../../../../shared/quibo-setup/quibo-setup-state'
import { SetupGuideProgressRing } from '../setup-guide/SetupGuideProgressRing'
import { quiboSetupStepCopy } from './quibo-setup-step-copy'
import { useQuiboSetupProgress } from './use-quibo-setup-progress'
import { openQuiboSetup } from './open-quibo-setup'

/** A Factory strip naming the next setup step, so an empty board points at what fills it. */
export function QuiboSetupNextAction(): React.JSX.Element | null {
  const t = useTranslate()
  const dismissed = useAppStoreKey('quiboSetup', (state) => state.dismissed)
  const progress = useQuiboSetupProgress()
  const nextStepId = progress.nextStepId ?? QUIBO_SETUP_STEP_IDS.find((id) => !progress.done[id])
  if (dismissed || !nextStepId) {
    return null
  }
  const step = quiboSetupStepCopy(t)[nextStepId]
  return (
    <div className="mx-4 mt-3 flex items-center gap-3 rounded-md border border-border px-3 py-2">
      <SetupGuideProgressRing
        done={progress.doneCount}
        total={progress.total}
        sizeClassName="size-4"
      />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-foreground">
          {t('quiboSetup.nextAction.title', 'Next: {{step}}', { step: step.title })}
        </div>
        <div className="truncate text-xs text-muted-foreground">{step.summary}</div>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => openQuiboSetup(nextStepId, 'factory')}
      >
        {t('quiboSetup.nextAction.continue', 'Continue setup')}
      </Button>
    </div>
  )
}
