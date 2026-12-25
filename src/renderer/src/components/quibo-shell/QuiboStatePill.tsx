import type React from 'react'
import { cn } from '@/lib/class-names'
import { STATE_TEXT, type QuiboStateTone } from './quibo-state-tone'

/** A state as a coloured dot and text. The colour is only on the state, never behind it. */
export function QuiboStatePill({
  tone,
  title,
  className,
  children
}: {
  tone: QuiboStateTone
  title?: string
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <span
      data-state-tone={tone}
      title={title}
      className={cn(
        'inline-flex max-w-full min-w-0 shrink-0 items-center gap-1.5 rounded-full border border-border px-1.5 py-0.5 text-2xs font-medium whitespace-nowrap',
        STATE_TEXT[tone],
        className
      )}
    >
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      <span className="truncate">{children}</span>
    </span>
  )
}
