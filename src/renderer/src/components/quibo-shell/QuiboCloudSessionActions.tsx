import type React from 'react'
import { useRef, useState } from 'react'
import { ArrowDownToLine, Ellipsis, ExternalLink, MessageSquare, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { QuiboCloudSession } from '../../../../shared/quibo/cloud-session'
import { openCloudSession } from './quibo-cloud-session-actions'
import { QuiboMessageCloudSessionDialog } from './QuiboMessageCloudSessionDialog'
import { QuiboRelaunchCloudSessionDialog } from './QuiboRelaunchCloudSessionDialog'
import type { QuiboComputerOption } from './quibo-shell-types'
import type { QuiboTicketCloudSession } from './use-quibo-cloud-sessions'

export type QuiboCloudSessionHandlers = {
  onTeleport: (session: QuiboCloudSession, computer: QuiboComputerOption) => void
  /** A session was launched or got a message. */
  onCloudSessionsChanged: () => void
}

export function bringLabel(computer: QuiboComputerOption, t: Translate): string {
  return computer.isLocal && navigator.userAgent.includes('Mac')
    ? t('quibo.shell.cloud.bringToMac', 'Bring to Mac')
    : t('quibo.shell.cloud.bringHere', 'Bring to {{computer}}', { computer: computer.label })
}

/** One session's two main actions, and the rest in its menu. The CLI cannot stop or archive one. */
export function QuiboCloudSessionActions({
  cloud,
  onTeleport,
  onCloudSessionsChanged
}: { cloud: QuiboTicketCloudSession } & QuiboCloudSessionHandlers): React.JSX.Element {
  const t = useTranslate()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [dialog, setDialog] = useState<'message' | 'relaunch' | null>(null)
  const { session, computer } = cloud
  const state = session.live?.state
  const message = t('quibo.shell.cloud.message', 'Message')
  const open = t('quibo.shell.cloud.open', 'Open')
  const bring = bringLabel(computer, t)
  const dialogProps = {
    cloud,
    onDone: onCloudSessionsChanged,
    onClose: () => setDialog(null),
    onReturnFocus: () => triggerRef.current?.focus()
  }
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {state === 'waiting' ? (
        <Button size="xs" onClick={() => openCloudSession(session)}>
          <ExternalLink />
          {t('quibo.shell.cloud.approve', 'Approve on claude.ai')}
        </Button>
      ) : (
        <>
          <Button variant="outline" size="xs" onClick={() => setDialog('message')}>
            <MessageSquare />
            {message}
          </Button>
          {state === 'idle' ? (
            <Button variant="outline" size="xs" onClick={() => onTeleport(session, computer)}>
              <ArrowDownToLine />
              {bring}
            </Button>
          ) : (
            <Button variant="outline" size="xs" onClick={() => openCloudSession(session)}>
              <ExternalLink />
              {open}
            </Button>
          )}
        </>
      )}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={triggerRef}
            variant="outline"
            size="icon-xs"
            aria-label={t('quibo.shell.drawer.moreActions', 'More actions')}
          >
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {state === 'waiting' ? (
            <DropdownMenuItem onSelect={() => setDialog('message')}>
              <MessageSquare />
              {message}
            </DropdownMenuItem>
          ) : null}
          {state === 'idle' ? (
            <DropdownMenuItem onSelect={() => openCloudSession(session)}>
              <ExternalLink />
              {open}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => onTeleport(session, computer)}>
              <ArrowDownToLine />
              {bring}
            </DropdownMenuItem>
          )}
          {session.model ? (
            <DropdownMenuItem onSelect={() => setDialog('relaunch')}>
              <RotateCcw />
              {t('quibo.shell.cloud.relaunch', 'Relaunch…')}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === 'message' ? <QuiboMessageCloudSessionDialog {...dialogProps} /> : null}
      {dialog === 'relaunch' ? <QuiboRelaunchCloudSessionDialog {...dialogProps} /> : null}
    </div>
  )
}
