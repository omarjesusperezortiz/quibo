import { Suspense, useEffect } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { ModalBoundary } from '@/app-shell/root-surfaces/app-root-surface-boundaries'
import type { OnboardingGate } from '@/app-shell/startup/use-onboarding-and-feature-tips'
import {
  isSecondaryAppWindow,
  isSingleWorkspaceWindow
} from '@/lib/workspace/ownership/window-ownership-client'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useQuiboSetupProgress } from './use-quibo-setup-progress'
import { openQuiboSetup } from './open-quibo-setup'

const QuiboSetupWizard = lazyWithRetry(() => import('./QuiboSetupWizard'), {
  reloadKey: 'quibo-setup-wizard'
})

// Lets async checks (Notion mappings, gh status) land so a set-up install is not interrupted.
const FIRST_RUN_SETTLE_MS = 1500

/** Mounts the setup wizard and opens it once, on the first launch that still has setup left. */
export function QuiboSetupRoot({
  onboardingGate
}: {
  onboardingGate: OnboardingGate
}): React.JSX.Element | null {
  const open = useAppStoreKey('activeModal', (modal) => modal === 'quibo-setup')
  const persistedUIReady = useAppStoreKey('persistedUIReady')
  const mainWindow = !isSecondaryAppWindow() && !isSingleWorkspaceWindow()
  return (
    <>
      {persistedUIReady && mainWindow ? (
        <QuiboSetupFirstRun
          blocked={onboardingGate.onboarding === null || onboardingGate.shouldRender}
        />
      ) : null}
      {open ? (
        <ModalBoundary boundaryId="modal.quibo-setup" resetKey>
          <Suspense fallback={null}>
            <QuiboSetupWizard />
          </Suspense>
        </ModalBoundary>
      ) : null}
    </>
  )
}

function QuiboSetupFirstRun({ blocked }: { blocked: boolean }): null {
  const wizardShown = useAppStoreKey('quiboSetup', (state) => state.wizardShown)
  const modalOpen = useAppStoreKey('activeModal', (modal) => modal !== 'none')
  const progress = useQuiboSetupProgress()
  const incomplete = progress.doneCount < progress.total
  const nextStepId = progress.nextStepId
  useEffect(() => {
    if (wizardShown || blocked || modalOpen || !incomplete) {
      return
    }
    const timer = window.setTimeout(
      () => openQuiboSetup(nextStepId ?? undefined, 'first_run'),
      FIRST_RUN_SETTLE_MS
    )
    return () => window.clearTimeout(timer)
  }, [blocked, incomplete, modalOpen, nextStepId, wizardShown])
  return null
}
