import type React from 'react'
import { cn } from '@/lib/class-names'

export type TicketTabItem<Id extends string> = {
  id: Id
  label: string
  /** Shown after the label once there is something to count. */
  count?: number
  /** Said when something waits for the person in this tab. */
  waits?: string
}

/** The tabs of a ticket, in its side panel and in its full view. */
export function TicketTabList<Id extends string>({
  tabs,
  selected,
  label,
  onSelect
}: {
  tabs: readonly TicketTabItem<Id>[]
  selected: Id
  label?: string
  onSelect: (id: Id) => void
}): React.JSX.Element {
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return
    }
    event.preventDefault()
    const at = tabs.findIndex(({ id }) => id === selected)
    const next = (at + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length
    onSelect(tabs[next].id)
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
  }
  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="flex shrink-0 gap-1 border-b border-border/50 px-3 pt-2"
    >
      {tabs.map(({ id, label: name, count = 0, waits }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={selected === id}
          tabIndex={selected === id ? 0 : -1}
          onClick={() => onSelect(id)}
          className={cn(
            'flex items-center gap-1.5 rounded-t-md px-3 py-1.5 text-sm',
            selected === id
              ? 'border-b-2 border-foreground font-medium'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {name}
          {count > 0 ? <span className="text-muted-foreground tabular-nums">{count}</span> : null}
          {waits ? (
            <span role="img" aria-label={waits} className="size-1.5 rounded-full bg-[#fbbf24]" />
          ) : null}
        </button>
      ))}
    </div>
  )
}
