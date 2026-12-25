import type React from 'react'
import { useId, useRef, useState } from 'react'
import { ArrowDownToLine, Cloud, ExternalLink, RotateCcw, Send, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogError } from '@/components/ui/dialog-parts'
import { Input } from '@/components/ui/input'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { bringLabel, type QuiboCloudSessionHandlers } from './QuiboCloudSessionActions'
import { QuiboRelaunchCloudSessionDialog } from './QuiboRelaunchCloudSessionDialog'
import { QuiboStatePill } from './QuiboStatePill'
import { openCloudSession } from './quibo-cloud-session-actions'
import { cloudSessionProblem, messageCloudSessionRpc } from './quibo-cloud-session-client'
import {
  cloudSessionActivity,
  cloudSessionName,
  cloudSessionState
} from './quibo-cloud-session-status'
import { STATE_TEXT } from './quibo-state-tone'
import type { QuiboTicketCloudSession } from './use-quibo-cloud-sessions'

const CLOCK: Intl.DateTimeFormatOptions = { timeStyle: 'medium' }

function PanelHeading({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <h3 className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
      {children}
    </h3>
  )
}

function MessageBox({
  cloud: { session, computer },
  onSent
}: {
  cloud: QuiboTicketCloudSession
  onSent: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const send = (event: React.FormEvent): void => {
    event.preventDefault()
    if (busy || !text.trim()) {
      return
    }
    setBusy(true)
    setProblem(null)
    messageCloudSessionRpc(computer.target, session.id, text).then(
      () => {
        setBusy(false)
        setText('')
        onSent()
      },
      (error: unknown) => {
        setBusy(false)
        setProblem(cloudSessionProblem(error, t))
      }
    )
  }
  return (
    <form className="space-y-2 border-t border-border p-4" onSubmit={send}>
      <label htmlFor={id}>
        <PanelHeading>{t('quibo.shell.cloud.messageThis', 'Message this session')}</PanelHeading>
      </label>
      <div className="mt-2 flex items-center gap-2">
        <Input
          id={id}
          value={text}
          maxLength={20_000}
          disabled={busy}
          autoComplete="off"
          placeholder={
            session.live?.state === 'waiting'
              ? t('quibo.shell.cloud.afterApproval', 'Delivered after you approve…')
              : t('quibo.shell.cloud.afterTurn', 'Read after its current turn…')
          }
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" variant="outline" size="sm" disabled={busy || !text.trim()}>
          <Send />
          {busy ? t('quibo.shell.cloud.sending', 'Sending…') : t('quibo.shell.cloud.send', 'Send')}
        </Button>
      </div>
      {problem ? <DialogError>{problem}</DialogError> : null}
    </form>
  )
}

/** A workflow step's cloud session, beside the graph. */
export function QuiboCloudSessionPanel({
  cloud,
  ticketName,
  onClose,
  onTeleport,
  onCloudSessionsChanged
}: {
  cloud: QuiboTicketCloudSession
  ticketName: string
  onClose: () => void
} & QuiboCloudSessionHandlers): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const relaunchRef = useRef<HTMLButtonElement>(null)
  const [relaunching, setRelaunching] = useState(false)
  const { session, computer } = cloud
  const { live } = session
  const { label, tone } = cloudSessionState(session, t)
  const name = cloudSessionName(session, t)
  const clock = uiDateTimeFormat(CLOCK, intlLocale)
  return (
    <aside
      aria-label={name}
      data-testid="quibo-cloud-session-panel"
      data-cloud-state={live?.state}
      className="flex w-96 max-w-[45%] shrink-0 flex-col border-l border-border bg-card text-xs"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 scrollbar-sleek">
        <header className="flex flex-col items-start gap-2">
          <div className="flex w-full items-center gap-2">
            <Cloud aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</h2>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('quibo.shell.drawer.close', 'Close')}
              onClick={onClose}
            >
              <X />
            </Button>
          </div>
          <p className="max-w-full break-words text-muted-foreground">
            {[session.repo, session.branch, ticketName].filter(Boolean).join(' · ')}
          </p>
          <QuiboStatePill tone={tone}>{label}</QuiboStatePill>
        </header>
        {live?.state === 'waiting' ? (
          <section className="flex flex-col items-start gap-2 rounded-lg border border-[#fbbf24]/40 bg-[#fbbf24]/5 p-3">
            <h3 className="font-medium">
              {live.command
                ? t('quibo.shell.cloud.wantsToRun', 'Claude wants to run')
                : t('quibo.shell.cloud.wantsToUse', 'Claude wants to use')}
            </h3>
            {live.command || live.tool ? (
              <code className="w-full rounded-md bg-background px-2 py-1.5 break-words">
                {live.command ?? live.tool}
              </code>
            ) : null}
            <p className="text-muted-foreground">
              {t(
                'quibo.shell.cloud.onlyClaudeApproves',
                'Only claude.ai can approve it. A message will not unblock it.'
              )}
            </p>
            <Button size="sm" onClick={() => openCloudSession(session)}>
              <ExternalLink />
              {t('quibo.shell.cloud.approve', 'Approve on claude.ai')}
            </Button>
          </section>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="xs" onClick={() => openCloudSession(session)}>
            <ExternalLink />
            {t('quibo.shell.cloud.open', 'Open')}
          </Button>
          <Button variant="outline" size="xs" onClick={() => onTeleport(session, computer)}>
            <ArrowDownToLine />
            {bringLabel(computer, t)}
          </Button>
          {session.model ? (
            <Button
              ref={relaunchRef}
              variant="outline"
              size="xs"
              onClick={() => setRelaunching(true)}
            >
              <RotateCcw />
              {t('quibo.shell.cloud.relaunchAction', 'Relaunch')}
            </Button>
          ) : null}
        </div>
        <section className="flex flex-col gap-3">
          <PanelHeading>{t('quibo.shell.cloud.activity', 'Activity')}</PanelHeading>
          <ol className="flex flex-col gap-2.5">
            {cloudSessionActivity(session, t).map((entry) => (
              <li key={entry.key} className="flex items-baseline gap-2.5">
                <time
                  dateTime={new Date(entry.at).toISOString()}
                  className="shrink-0 text-muted-foreground tabular-nums"
                >
                  {clock.format(new Date(entry.at))}
                </time>
                <span
                  aria-hidden
                  className={cn(
                    'size-1.5 shrink-0 rounded-full bg-current',
                    STATE_TEXT[entry.tone]
                  )}
                />
                <span className="min-w-0">
                  {entry.text}
                  {entry.detail ? (
                    <span className="block font-mono text-2xs break-words text-muted-foreground">
                      {entry.detail}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <MessageBox cloud={cloud} onSent={onCloudSessionsChanged} />
      {relaunching ? (
        <QuiboRelaunchCloudSessionDialog
          cloud={cloud}
          onDone={onCloudSessionsChanged}
          onClose={() => setRelaunching(false)}
          onReturnFocus={() => relaunchRef.current?.focus()}
        />
      ) : null}
    </aside>
  )
}
