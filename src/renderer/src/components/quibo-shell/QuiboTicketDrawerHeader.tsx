import type React from 'react'
import { Maximize2, Minimize2, SquareArrowOutUpRight, X } from 'lucide-react'
import { NotionIcon } from '@/components/icons/NotionIcon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { QuiboTicketStatus } from './QuiboTicketStage'
import { TimeAgo } from './QuiboHealthTables'
import { formatComputerName } from './QuiboTopBar'
import { ticketName } from './quibo-external-ticket'
import type { QuiboDrawerTicket } from './use-quibo-drawer-ticket'

function IconAction({
  label,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function QuiboTicketDrawerHeader({
  detail,
  title,
  source,
  expanded,
  gone,
  menu,
  showsComputer,
  onExpandedChange,
  onFull,
  onClose
}: {
  detail: QuiboDrawerTicket
  title: string
  source: 'notion' | 'internal' | 'engine'
  expanded: boolean
  /** The ticket is no longer listed, so there is nothing more to show. */
  gone: boolean
  menu: React.ReactNode
  showsComputer: boolean
  onExpandedChange: (expanded: boolean) => void
  /** Null when it has no full view. */
  onFull: (() => void) | null
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { ticket } = detail
  const named = ticket ?? detail.lastTicket
  const expandLabel = expanded
    ? t('quibo.shell.drawer.collapse', 'Collapse')
    : t('quibo.shell.drawer.expand', 'Expand')
  return (
    <header className="flex shrink-0 flex-col gap-1.5 px-4 pt-3 pb-3">
      <div className="flex items-start gap-2">
        <div className="flex min-h-6 min-w-0 flex-wrap items-center gap-2">
          <Badge variant="compactMuted">
            {source === 'notion' ? <NotionIcon /> : null}
            {source === 'notion'
              ? t('quibo.shell.drawer.fromNotion', 'Notion')
              : source === 'internal'
                ? t('quibo.shell.drawer.fromInternal', 'Internal')
                : t('quibo.shell.drawer.fromEngine', 'Engine')}
          </Badge>
          {named ? (
            <span className="font-mono text-xs text-muted-foreground">{ticketName(named)}</span>
          ) : null}
          <QuiboTicketStatus detail={detail} />
          {ticket?.createdAt ? (
            <span className="truncate text-2xs text-muted-foreground">
              <TimeAgo at={ticket.createdAt} />
            </span>
          ) : null}
          {showsComputer && ticket?.source ? (
            <span className="truncate text-2xs text-muted-foreground">
              {formatComputerName(ticket.source.computerName)}
            </span>
          ) : null}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {gone ? null : (
            <>
              <Button variant="outline" size="xs" onClick={() => onExpandedChange(!expanded)}>
                {expanded ? <Minimize2 /> : <Maximize2 />}
                {expandLabel}
              </Button>
              {onFull ? (
                <Button
                  variant="outline"
                  size="xs"
                  aria-label={t('quibo.shell.drawer.openFull', 'Open full view')}
                  onClick={onFull}
                >
                  <SquareArrowOutUpRight />
                  {t('quibo.shell.drawer.fullView', 'Full view')}
                </Button>
              ) : null}
            </>
          )}
          {menu}
          <IconAction label={t('quibo.shell.drawer.close', 'Close')} onClick={onClose}>
            <X />
          </IconAction>
        </div>
      </div>
      <h2 className="text-base leading-snug font-semibold break-words">{title}</h2>
    </header>
  )
}

export function QuiboTicketExpandHint({
  onlyCard,
  onExpand
}: {
  /** The engine has no ticket for the card. */
  onlyCard: boolean
  onExpand: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="border-t border-border px-4 py-3">
      <div className="rounded-md border border-dashed border-border">
        <Button variant="ghost-muted" size="toolbar" className="w-full" onClick={onExpand}>
          <Maximize2 />
          {onlyCard
            ? t('quibo.shell.drawer.expandLinks', 'Expand for the description and links')
            : t('quibo.shell.drawer.expandHint', 'Expand for links, full activity, runs & costs')}
        </Button>
      </div>
    </div>
  )
}
