import type React from 'react'
import { useMemo, useState } from 'react'
import { Check, Laptop, MessagesSquare, Monitor, Plug } from 'lucide-react'
import { botCreateHosts, type BotCreateHost } from '@/components/bots/bot-create-hosts'
import { useBotComputerLabel } from '@/components/bots/use-bot-host-label'
import { HostListOverflowNote } from '@/components/host-picker/HostListOverflowNote'
import { HostListSearchField } from '@/components/host-picker/HostListSearchField'
import { useBoundedHostRows } from '@/components/host-picker/use-bounded-host-rows'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { Bot } from '../../../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { BOT_MOVE_LEFT } from '../../../../shared/quibo/bot-move'
import { moveQuiboBot, type MoveBotResult } from './quibo-move-bot'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'

type Moved = Extract<MoveBotResult, { status: 'moved' }>
type Failure = Exclude<MoveBotResult, Moved>

function leftName(part: (typeof BOT_MOVE_LEFT)[number], t: Translate): string {
  switch (part) {
    case 'slack':
      return 'Slack'
    case 'linear':
      return 'Linear'
    case 'github':
      return 'GitHub'
    case 'discord':
      return 'Discord'
    case 'telegram':
      return 'Telegram'
    case 'lark':
      return 'Lark'
    case 'google':
      return 'Google'
    case 'tools':
      return t('quibo.shell.moveBot.tools', 'its tools')
    case 'skill-projects':
      return t('quibo.shell.moveBot.skillProjects', 'the projects it takes skills from')
    case 'project':
      return t('quibo.shell.moveBot.project', 'its project')
    case 'links':
      return t('quibo.shell.moveBot.links', 'files that are only links')
  }
}

function describeFailure(failure: Failure, from: string, to: string, t: Translate): string {
  switch (failure.status) {
    case 'too-big':
      return t(
        'quibo.shell.moveBot.tooBig',
        'Its memory and skills are too big to move, about 0.7 MB at most. Nothing was changed.'
      )
    case 'needs-update':
      return t(
        'quibo.shell.moveBot.needsUpdate',
        'Quibo on {{computer}} needs a newer version for this. Nothing was changed.',
        { computer: failure.where === 'old' ? from : to }
      )
    case 'failed':
      return t('quibo.shell.moveBot.failed', 'It was not moved: {{reason}}', {
        reason: failure.error
      })
  }
}

function InfoRow({
  icon,
  title,
  detail
}: {
  icon: React.ReactNode
  title: string
  detail: string
}): React.JSX.Element {
  return (
    <li className="flex items-start gap-3 px-3 py-2 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0">
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium">{title}</span>
        <span className="block text-xs break-words text-muted-foreground">{detail}</span>
      </span>
    </li>
  )
}

const LIST = 'divide-y divide-border overflow-hidden rounded-lg border border-border'

function MovedSummary({ result, to }: { result: Moved; to: string }): React.JSX.Element {
  const t = useTranslate()
  const again = result.left.map((part) => leftName(part, t))
  return (
    <ul className={LIST}>
      <InfoRow
        icon={<Check />}
        title={t('quibo.shell.moveBot.went', 'Went with it')}
        detail={t(
          'quibo.shell.moveBot.wentDetail',
          'Its instructions, memory, skills and automations'
        )}
      />
      {again.length > 0 ? (
        <InfoRow
          icon={<Plug />}
          title={t('quibo.shell.moveBot.again', 'Set up again on {{computer}}', { computer: to })}
          detail={again.join(', ')}
        />
      ) : null}
      {result.automationsLeft.length > 0 ? (
        <InfoRow
          icon={<Plug />}
          title={t('quibo.shell.moveBot.automationsLeft', 'Automations to make again')}
          detail={result.automationsLeft.join(', ')}
        />
      ) : null}
      {result.automationsOff ? (
        <InfoRow
          icon={<Plug />}
          title={t('quibo.shell.moveBot.automationsOff', 'Its automations are off')}
          detail={t(
            'quibo.shell.moveBot.automationsOffDetail',
            '{{computer}} did not answer. Turn them on in Automations.',
            { computer: to }
          )}
        />
      ) : null}
    </ul>
  )
}

function HostButton({
  host,
  here,
  picked,
  disabled,
  onPick
}: {
  host: BotCreateHost
  /** The bot runs here now. */
  here: boolean
  picked: boolean
  disabled: boolean
  onPick: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const Icon = host.hostId === LOCAL_EXECUTION_HOST_ID ? Laptop : Monitor
  const note = here
    ? t('quibo.shell.moveBot.here', 'It is here now')
    : host.blocked === 'offline' || host.sleeping
      ? t('quibo.shell.moveBot.off', 'Off')
      : host.blocked
        ? t('quibo.shell.moveBot.noBots', 'Cannot run bots')
        : null
  return (
    <button
      type="button"
      role="radio"
      aria-checked={picked}
      disabled={disabled || here || Boolean(host.blocked) || host.sleeping}
      onClick={onPick}
      className="flex w-full items-center gap-3 px-3 py-2 text-left text-[13px] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:text-muted-foreground"
    >
      <Icon className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate font-medium">{host.label}</span>
      {note ? <span className="text-xs">{note}</span> : null}
      {picked ? <Check className="size-4 shrink-0" /> : null}
    </button>
  )
}

/** Takes a bot to another computer. Its chats stay on the old one, to read. */
export function QuiboMoveBotDialog({
  bot,
  orgName,
  onClose
}: {
  bot: Bot
  /** The organisation it stays in. */
  orgName: string | null
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const runtimeEnvironments = useAppStoreKey('runtimeEnvironments')
  const runtimeStatusByEnvironmentId = useRuntimeStatusByEnvironmentId()
  const sshTargetLabels = useAppStoreKey('sshTargetLabels')
  const hostSettingOverrides = useAppStoreKey('settings', (all) => all?.hostSettingOverrides)
  const hosts = useMemo(
    () =>
      botCreateHosts({
        runtimeEnvironments,
        runtimeStatusByEnvironmentId,
        sshTargetLabels,
        settings: { hostSettingOverrides },
        t
      })
        .filter(({ blocked }) => blocked !== 'needs-server')
        .map((host) => ({
          ...host,
          id: host.hostId,
          // The name its bots have in Sessions.
          label:
            host.hostId === LOCAL_EXECUTION_HOST_ID
              ? t('quibo.shell.computers.thisComputer', 'This computer')
              : host.label
        })),
    [runtimeEnvironments, runtimeStatusByEnvironmentId, sshTargetLabels, hostSettingOverrides, t]
  )
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [moving, setMoving] = useState(false)
  const [result, setResult] = useState<MoveBotResult | null>(null)
  const free = hosts.filter(
    ({ hostId, blocked, sleeping }) => hostId !== bot.hostId && !blocked && !sleeping
  )
  const to = free.find(({ hostId }) => hostId === pickedId) ?? free.at(0)
  const rows = useBoundedHostRows(hosts, new Set(to ? [bot.hostId, to.hostId] : [bot.hostId]))
  const here = t('quibo.shell.moveBot.thisComputer', 'this computer')
  const from = useBotComputerLabel(bot.hostId) ?? here
  const toName = to?.hostId === LOCAL_EXECUTION_HOST_ID ? here : (to?.label ?? '')
  const moved = result?.status === 'moved' ? result : null

  const move = async (host: BotCreateHost): Promise<void> => {
    setMoving(true)
    setPickedId(host.hostId)
    setResult(null)
    setResult(await moveQuiboBot(bot, host.hostId, orgName))
    setMoving(false)
  }
  return (
    // It cannot be stopped halfway, so the dialog stays until it knows how it ended.
    <Dialog open onOpenChange={(open) => !open && !moving && onClose()}>
      <DialogContent
        scrollable
        data-testid="quibo-move-bot"
        className="dark sm:max-w-[480px]"
        style={{ ...QUIBO_SHELL_THEME_VARS }}
      >
        <DialogHeader>
          <DialogTitle>
            {moved
              ? t('quibo.shell.moveBot.moved', '{{name}} is on {{computer}} now', {
                  name: bot.name,
                  computer: toName
                })
              : t('quibo.shell.moveBot.title', 'Move {{name}} to another computer', {
                  name: bot.name
                })}
          </DialogTitle>
          <DialogDescription>
            {moved
              ? t(
                  'quibo.shell.moveBot.oldPaused',
                  'The old one on {{computer}} is paused. You can still read its chats from its menu.',
                  { computer: from }
                )
              : t(
                  'quibo.shell.moveBot.description',
                  'It starts there with a new chat and stops on {{computer}}.',
                  { computer: from }
                )}
          </DialogDescription>
        </DialogHeader>
        {moved ? (
          <MovedSummary result={moved} to={toName} />
        ) : (
          <>
            {rows.searchable ? (
              <HostListSearchField value={rows.query} onChange={rows.setQuery} />
            ) : null}
            <div
              role="radiogroup"
              aria-label={t('quibo.shell.moveBot.computer', 'Computer')}
              className={LIST}
            >
              {rows.shown.map((host) => (
                <HostButton
                  key={host.hostId}
                  host={host}
                  here={host.hostId === bot.hostId}
                  picked={host.hostId === to?.hostId}
                  disabled={moving}
                  onPick={() => setPickedId(host.hostId)}
                />
              ))}
              <HostListOverflowNote hiddenCount={rows.hiddenCount} />
            </div>
            <ul className={LIST}>
              <InfoRow
                icon={<Check />}
                title={t('quibo.shell.moveBot.goes', 'Goes with it')}
                detail={t(
                  'quibo.shell.moveBot.goesDetail',
                  'Instructions, memory, skills, automations'
                )}
              />
              <InfoRow
                icon={<MessagesSquare />}
                title={t('quibo.shell.moveBot.stays', 'Stays on {{computer}}', { computer: from })}
                detail={t('quibo.shell.moveBot.staysDetail', 'Its old chats, to read')}
              />
              <InfoRow
                icon={<Plug />}
                title={t('quibo.shell.moveBot.connect', 'Connect again afterwards')}
                detail={t(
                  'quibo.shell.moveBot.connectDetail',
                  'Its accounts and tools, such as Slack'
                )}
              />
            </ul>
            {result && result.status !== 'moved' ? (
              <p role="alert" className="text-xs break-words text-destructive">
                {describeFailure(result, from, toName, t)}
              </p>
            ) : null}
            {free.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t(
                  'quibo.shell.moveBot.none',
                  'No other computer is on and connected. Add one with + and “Connect another computer…”.'
                )}
              </p>
            ) : null}
          </>
        )}
        <DialogFooter>
          <Button size="sm" variant="ghost" disabled={moving} onClick={onClose}>
            {moved
              ? t('quibo.shell.newOrg.close', 'Close')
              : t('quibo.shell.onboarding.cancel', 'Cancel')}
          </Button>
          {moved ? null : (
            <Button size="sm" disabled={!to || moving} onClick={() => to && void move(to)}>
              {moving ? <LoadingSpinner className="size-3.5" /> : null}
              {t('quibo.shell.moveBot.move', 'Move')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
