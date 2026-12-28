import type React from 'react'
import { ArrowRight } from 'lucide-react'

/** A card of Home: a title, a count and the way to the whole list. */
export function QuiboHomeCard({
  title,
  count,
  link,
  onOpen,
  children
}: React.PropsWithChildren<{
  title: string
  count: React.ReactNode
  link: string
  onOpen: () => void
}>): React.JSX.Element {
  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-4"
    >
      <div className="mb-1 flex items-center gap-2 text-[13px]">
        <h2 className="font-semibold">{title}</h2>
        {count}
        <button
          type="button"
          onClick={onOpen}
          className="ml-auto inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {link}
          <ArrowRight aria-hidden className="size-3" />
        </button>
      </div>
      {children}
    </section>
  )
}

export function QuiboHomeCardNote({ children }: React.PropsWithChildren): React.JSX.Element {
  return (
    <p className="flex flex-1 items-center justify-center p-6 text-center text-xs text-muted-foreground">
      {children}
    </p>
  )
}

/** The whole row opens; an action in it stays its own button. */
export function QuiboHomeRow({
  title,
  detail,
  onOpen,
  children
}: React.PropsWithChildren<{
  title: React.ReactNode
  detail: React.ReactNode
  onOpen: () => void
}>): React.JSX.Element {
  return (
    <li className="relative flex items-center gap-3 px-1.5 py-2 hover:bg-accent">
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          className="block max-w-full truncate text-left text-[13px] outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
        >
          {title}
        </button>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{detail}</p>
      </div>
      {children}
    </li>
  )
}
