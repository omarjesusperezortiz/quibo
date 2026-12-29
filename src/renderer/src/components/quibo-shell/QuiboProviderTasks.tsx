import type React from 'react'
import { Suspense, useEffect, useLayoutEffect } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { QuiboTaskSourceSwitch } from './QuiboTaskSourceSwitch'
import type { QuiboTaskSourceId } from './use-quibo-task-source'

const TaskPage = lazy(() => import('../task-page/TaskPage'))

export type QuiboProviderSource = Exclude<QuiboTaskSourceId, 'notion' | 'quibo'>

/** GitHub, Linear or Jira, on Orca's own Tasks page with Quibo's switch in place of its own. */
export function QuiboProviderTasks({
  source,
  onSourceChange,
  onOpenIntegrations
}: {
  source: QuiboProviderSource
  onSourceChange: (source: QuiboTaskSourceId) => void
  onOpenIntegrations: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const shown = useAppStoreKey('taskPageData', (data) => data.taskSource)
  // Orca's page shows GitHub in place of a Linear that is not connected.
  const linearConnected = useAppStoreKey('linearStatus', (status) => status.connected)
  const needsLinear = source === 'linear' && !linearConnected
  useEffect(() => {
    if (needsLinear) {
      void appStoreActions.checkLinearConnection()
    }
  }, [needsLinear])
  useLayoutEffect(() => {
    if (shown !== source) {
      appStoreActions.recordTaskOpenAct(source)
      // Orca's page closes on Escape to this view, and a terminal there would read as a reveal.
      useAppStore.setState({
        taskPageData: { taskSource: source },
        previousViewBeforeTasks: 'activity'
      })
    }
  }, [shown, source])
  return (
    <div
      data-testid="quibo-provider-tasks"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background text-foreground"
    >
      <div className="flex flex-none flex-wrap items-center gap-x-4 gap-y-1 border-b border-border/50 px-3 py-1.5 text-xs text-muted-foreground">
        <QuiboTaskSourceSwitch source={source} onChange={onSourceChange} />
        <span>
          {t(
            'quibo.shell.tasks.providerEveryOrganisation',
            'Shows every project and account connected to Quibo, not only this organisation.'
          )}
        </span>
      </div>
      <div className="flex min-h-0 flex-1 [&_[data-contextual-tour-target=tasks-source-filters]]:hidden [&_[data-rail-page-close]]:hidden">
        {needsLinear ? (
          <div className="m-auto flex flex-col items-center gap-3 px-6 text-center">
            <p className="text-sm font-medium">
              {t('quibo.shell.tasks.linearOff', 'Linear is not connected')}
            </p>
            <Button variant="outline" size="sm" onClick={onOpenIntegrations}>
              {t('quibo.shell.tasks.openIntegrations', 'Open Integrations')}
            </Button>
          </div>
        ) : shown === source ? (
          <Suspense fallback={null}>
            <TaskPage key={source} />
          </Suspense>
        ) : null}
      </div>
    </div>
  )
}
