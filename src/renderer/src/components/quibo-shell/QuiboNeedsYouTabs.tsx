import type React from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'

export type QuiboNeedsYouTab = 'waiting' | 'answered'

export function QuiboNeedsYouTabs({
  tab,
  waiting,
  onChange
}: {
  tab: QuiboNeedsYouTab
  waiting: number
  onChange: (tab: QuiboNeedsYouTab) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={tab}
      aria-label={t('quibo.shell.needsYou.filter', 'Show')}
      className="self-start"
      onValueChange={(value) => {
        if (value === 'waiting' || value === 'answered') {
          onChange(value)
        }
      }}
    >
      <ToggleGroupItem value="waiting">
        {t('quibo.shell.agents.waiting', 'Waiting')}
        <span className="text-muted-foreground tabular-nums">{waiting}</span>
      </ToggleGroupItem>
      <ToggleGroupItem value="answered">
        {t('quibo.shell.needsYou.answered', 'Answered')}
      </ToggleGroupItem>
    </ToggleGroup>
  )
}
