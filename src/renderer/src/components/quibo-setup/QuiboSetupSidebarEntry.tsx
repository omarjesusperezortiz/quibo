import { EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { SetupGuideProgressRing } from '../setup-guide/SetupGuideProgressRing'
import { quiboSetupStepCopy } from './quibo-setup-step-copy'
import { useQuiboSetupProgress } from './use-quibo-setup-progress'
import { openQuiboSetup } from './open-quibo-setup'

/** Sidebar checklist row: progress plus the next step, until setup is done or hidden. */
export function QuiboSetupSidebarEntry(): React.JSX.Element | null {
  const t = useTranslate()
  const persistedUIReady = useAppStoreKey('persistedUIReady')
  const dismissed = useAppStoreKey('quiboSetup', (state) => state.dismissed)
  const active = useAppStoreKey('activeModal', (modal) => modal === 'quibo-setup')
  const progress = useQuiboSetupProgress()
  if (!persistedUIReady || dismissed || progress.doneCount >= progress.total) {
    return null
  }
  const nextStepId = progress.nextStepId
  const nextTitle = nextStepId ? quiboSetupStepCopy(t)[nextStepId].title : null
  const hide = (): void => appStoreActions.updateQuiboSetup({ dismissed: true })

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          className={cn(
            'flex w-full items-center rounded-md text-[13px] font-medium tracking-tight transition-colors',
            active
              ? 'bg-worktree-sidebar-accent text-worktree-sidebar-accent-foreground'
              : 'text-worktree-sidebar-foreground/60 hover:bg-worktree-sidebar-foreground/8'
          )}
        >
          <button
            type="button"
            onClick={() => openQuiboSetup(nextStepId ?? undefined, 'sidebar')}
            aria-current={active ? 'page' : undefined}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left"
          >
            <SetupGuideProgressRing
              done={progress.doneCount}
              total={progress.total}
              sizeClassName="size-4"
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">{t('quiboSetup.sidebar.title', 'Set up Quibo')}</span>
              {nextTitle ? (
                <span className="truncate text-2xs font-normal text-worktree-sidebar-foreground/50">
                  {t('quiboSetup.sidebar.next', 'Next: {{step}}', { step: nextTitle })}
                </span>
              ) : null}
            </span>
          </button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="mr-1"
            onClick={hide}
            aria-label={t('quiboSetup.sidebar.hideLabel', 'Hide setup checklist')}
          >
            {t('quiboSetup.sidebar.hide', 'Hide')}
          </Button>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={hide}>
          <EyeOff className="size-3.5" />
          {t('quiboSetup.sidebar.hideLabel', 'Hide setup checklist')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
