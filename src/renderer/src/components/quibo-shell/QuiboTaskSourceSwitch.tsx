import type React from 'react'
import { Factory } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { normalizeVisibleTaskProviders } from '../../../../shared/work-items/task-providers'
import { getSourceOptions } from '../task-page/task-page-localized-options'
import { QUIBO_TASK_SOURCES, type QuiboTaskSourceId } from './use-quibo-task-source'

/** One task manager at a time, as on Orca's own Tasks page. */
export function QuiboTaskSourceSwitch({
  source,
  onChange
}: {
  source: QuiboTaskSourceId
  onChange: (source: QuiboTaskSourceId) => void
}): React.JSX.Element {
  const t = useTranslate()
  const visible = useAppStoreKey('settings', (settings) => settings?.visibleTaskProviders)
  const shown = normalizeVisibleTaskProviders(visible)
  const options = getSourceOptions()
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={source}
      aria-label={t('quibo.shell.tasks.sourceSwitch', 'Task manager')}
      data-testid="quibo-tasks-source-switch"
      onValueChange={(value) => {
        const next = QUIBO_TASK_SOURCES.find((id) => id === value)
        if (next) {
          onChange(next)
        }
      }}
    >
      {QUIBO_TASK_SOURCES.map((id) => {
        const option = options.find((entry) => entry.id === id)
        if (id !== source && option && id !== 'notion' && !shown.some((entry) => entry === id)) {
          return null
        }
        const label = option?.label ?? t('quibo.shell.tasks.sourceQuibo', 'Quibo')
        return (
          <ToggleGroupItem key={id} value={id} aria-label={label} title={label}>
            {option ? <option.Icon className="size-3.5" /> : <Factory className="size-3.5" />}
          </ToggleGroupItem>
        )
      })}
    </ToggleGroup>
  )
}
