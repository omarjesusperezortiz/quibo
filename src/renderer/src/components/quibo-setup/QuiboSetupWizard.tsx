import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  QUIBO_SETUP_STEP_IDS,
  type QuiboSetupStepId
} from '../../../../shared/quibo-setup/quibo-setup-state'
import { SetupGuideProgressRing } from '../setup-guide/SetupGuideProgressRing'
import { quiboSetupStepCopy } from './quibo-setup-step-copy'
import { useQuiboSetupProgress } from './use-quibo-setup-progress'
import { QuiboSetupHostStep } from './QuiboSetupHostStep'
import { QuiboSetupTicketSourceStep } from './QuiboSetupTicketSourceStep'
import { QuiboSetupAccountsStep } from './QuiboSetupAccountsStep'
import { QuiboSetupWorkflowStep } from './QuiboSetupWorkflowStep'

// Steps Quibo cannot observe end to end; the user marks them done.
const CONFIRMABLE: readonly QuiboSetupStepId[] = ['pair-host', 'ai-accounts', 'first-workflow']

function isStepId(value: unknown): value is QuiboSetupStepId {
  return QUIBO_SETUP_STEP_IDS.some((id) => id === value)
}

export default function QuiboSetupWizard(): React.JSX.Element | null {
  const open = useAppStoreKey('activeModal', (modal) => modal === 'quibo-setup')
  if (!open) {
    return null
  }
  return <QuiboSetupWizardContent />
}

function QuiboSetupWizardContent(): React.JSX.Element {
  const t = useTranslate()
  const modalData = useAppStoreKey('modalData')
  const state = useAppStoreKey('quiboSetup')
  const progress = useQuiboSetupProgress()
  const copy = quiboSetupStepCopy(t)
  const requested = isStepId(modalData.stepId) ? modalData.stepId : null
  const [stepId, setStepId] = useState<QuiboSetupStepId>(
    () => requested ?? progress.nextStepId ?? QUIBO_SETUP_STEP_IDS[0]
  )
  useEffect(() => {
    if (requested) {
      setStepId(requested)
    }
  }, [requested])
  useEffect(() => {
    if (!state.wizardShown) {
      appStoreActions.updateQuiboSetup({ wizardShown: true })
    }
  }, [state.wizardShown])

  const index = QUIBO_SETUP_STEP_IDS.indexOf(stepId)
  const last = index === QUIBO_SETUP_STEP_IDS.length - 1
  const done = progress.done[stepId]

  const goNext = (): void => {
    if (last) {
      appStoreActions.closeModal()
      return
    }
    setStepId(QUIBO_SETUP_STEP_IDS[index + 1])
  }
  const skip = (): void => {
    if (!state.skipped.includes(stepId)) {
      appStoreActions.updateQuiboSetup({ skipped: [...state.skipped, stepId] })
    }
    goNext()
  }
  const markDone = (): void => {
    appStoreActions.updateQuiboSetup({
      confirmed: [...state.confirmed.filter((id) => id !== stepId), stepId],
      skipped: state.skipped.filter((id) => id !== stepId)
    })
    goNext()
  }

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : appStoreActions.closeModal())}>
      <DialogContent className="grid h-[min(640px,calc(100vh-2rem))] w-[min(880px,calc(100vw-2rem))] max-w-none grid-cols-[220px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-0 p-0 sm:max-w-none">
        <nav
          aria-label={t('quiboSetup.wizard.steps', 'Setup steps')}
          className="flex flex-col gap-1 border-r border-border p-4"
        >
          <div className="mb-3 flex items-center gap-2 px-2 text-sm font-medium text-foreground">
            <SetupGuideProgressRing
              done={progress.doneCount}
              total={progress.total}
              sizeClassName="size-4"
            />
            {t('quiboSetup.wizard.progress', '{{done}} of {{total}} done', {
              done: progress.doneCount,
              total: progress.total
            })}
          </div>
          {QUIBO_SETUP_STEP_IDS.map((id, position) => (
            <button
              key={id}
              type="button"
              data-current={id === stepId ? 'true' : undefined}
              aria-current={id === stepId ? 'step' : undefined}
              onClick={() => setStepId(id)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-foreground hover:bg-accent data-[current=true]:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-full border text-2xs',
                  progress.done[id]
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border text-muted-foreground'
                )}
              >
                {progress.done[id] ? <Check className="size-3" /> : position + 1}
              </span>
              <span className="min-w-0 flex-1 truncate">{copy[id].title}</span>
              {!progress.done[id] && state.skipped.includes(id) ? (
                <span className="text-2xs text-muted-foreground">
                  {t('quiboSetup.wizard.skipped', 'Skipped')}
                </span>
              ) : null}
            </button>
          ))}
        </nav>
        <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto]">
          <DialogHeader className="gap-1 border-b border-border px-6 py-4">
            <DialogTitle className="text-lg">{copy[stepId].title}</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {copy[stepId].summary}
            </DialogDescription>
          </DialogHeader>
          <div className="scrollbar-sleek min-h-0 overflow-y-auto px-6 py-5">
            {stepId === 'pair-host' ? <QuiboSetupHostStep /> : null}
            {stepId === 'ticket-source' ? <QuiboSetupTicketSourceStep /> : null}
            {stepId === 'ai-accounts' ? <QuiboSetupAccountsStep /> : null}
            {stepId === 'first-workflow' ? <QuiboSetupWorkflowStep /> : null}
          </div>
          <DialogFooter className="flex items-center border-t border-border px-6 py-3 sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              disabled={index === 0}
              onClick={() => setStepId(QUIBO_SETUP_STEP_IDS[index - 1])}
            >
              {t('quiboSetup.wizard.back', 'Back')}
            </Button>
            <div className="flex items-center gap-2">
              {done ? null : (
                <Button type="button" variant="ghost" onClick={skip}>
                  {t('quiboSetup.wizard.skip', 'Skip for now')}
                </Button>
              )}
              {!done && CONFIRMABLE.includes(stepId) ? (
                <Button type="button" variant="secondary" onClick={markDone}>
                  {t('quiboSetup.wizard.markDone', 'Mark as done')}
                </Button>
              ) : null}
              {done || last ? (
                <Button type="button" onClick={goNext}>
                  {last
                    ? t('quiboSetup.wizard.finish', 'Finish')
                    : t('quiboSetup.wizard.next', 'Next')}
                </Button>
              ) : null}
            </div>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
