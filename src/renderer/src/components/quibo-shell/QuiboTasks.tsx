import type React from 'react'
import { QuiboProviderTasks } from './QuiboProviderTasks'
import { QuiboTaskSourceSwitch } from './QuiboTaskSourceSwitch'
import { QuiboTasksView, type QuiboTasksViewProps } from './QuiboTasksView'
import { useQuiboTaskSource } from './use-quibo-task-source'

/** Tasks, from the task manager chosen for this organisation. */
export function QuiboTasks(
  props: Omit<QuiboTasksViewProps, 'source' | 'sourceSwitch'>
): React.JSX.Element {
  const [source, setSource] = useQuiboTaskSource(props.activeOrg, props.notion.showsTasks)
  return source === 'notion' || source === 'quibo' ? (
    // Remounted per source, so no selection or search carries over.
    <QuiboTasksView
      key={source}
      {...props}
      source={source}
      sourceSwitch={<QuiboTaskSourceSwitch source={source} onChange={setSource} />}
    />
  ) : (
    <QuiboProviderTasks
      source={source}
      onSourceChange={setSource}
      onOpenIntegrations={props.onOpenIntegrations}
    />
  )
}
