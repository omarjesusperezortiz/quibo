import type React from 'react'
import { useState } from 'react'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { useBotComputerLabel } from '@/components/bots/use-bot-host-label'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { botKey, placeQuiboBots } from './quibo-bot-organisations'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import type { QuiboStandingBot } from './use-quibo-standing-bots'

function BotRow({
  entry: { bot, place },
  orgNames,
  value,
  disabled,
  onChange
}: {
  entry: QuiboStandingBot
  orgNames: readonly string[]
  value: string
  disabled: boolean
  onChange: (orgName: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const computer = useBotComputerLabel(bot.hostId)
  const options = value && !orgNames.includes(value) ? [...orgNames, value] : orgNames
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <BotAvatar bot={bot} className="size-6 shrink-0 rounded-md text-xs" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{bot.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {place.kind === 'unknown'
            ? t(
                'quibo.shell.agents.orgUnknown',
                'Its computer could not say, or needs a newer Quibo'
              )
            : (computer ?? t('quibo.shell.computers.thisComputer', 'This computer'))}
        </span>
      </span>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger
          size="sm"
          className="w-40"
          aria-label={t('quibo.shell.agents.orgOf', 'Organisation of {{name}}', {
            name: bot.name
          })}
        >
          <SelectValue placeholder={t('quibo.shell.agents.orgChoose', 'Choose')} />
        </SelectTrigger>
        <SelectContent className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
          {options.map((name) => (
            <SelectItem key={name} value={name}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </li>
  )
}

/** Asks which organisation each bot is in. */
export function QuiboBotOrganisationsDialog({
  bots,
  orgNames,
  onClose
}: {
  /** The ones without an organisation first. */
  bots: readonly QuiboStandingBot[]
  orgNames: readonly string[]
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [chosen, setChosen] = useState<Readonly<Record<string, string>>>({})
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const choices = bots.flatMap(({ bot }) => {
    const orgName = chosen[botKey(bot)]
    return orgName ? [{ bot, orgName }] : []
  })
  const save = async (): Promise<void> => {
    setSaving(true)
    setProblem(null)
    const failed = await placeQuiboBots(choices)
    setSaving(false)
    if (failed.length === 0) {
      onClose()
      return
    }
    setProblem(
      failed.some(({ needsUpdate }) => needsUpdate)
        ? t(
            'quibo.shell.agents.orgNeedsUpdate',
            'Not all were saved: Quibo on their computer needs a newer version for this.'
          )
        : t('quibo.shell.agents.orgNotSaved', 'Not all were saved: their computer did not answer.')
    )
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        scrollable
        data-testid="quibo-bot-organisations"
        className="dark"
        style={{ ...QUIBO_SHELL_THEME_VARS }}
      >
        <DialogHeader>
          <DialogTitle>
            {t('quibo.shell.agents.orgTitle', 'Which organisation is each bot in?')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'quibo.shell.agents.orgDescription',
              'A bot shows only in its own organisation. This does not limit what it can open on its computer.'
            )}
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {bots.map((entry) => (
            <BotRow
              key={entry.key}
              entry={entry}
              orgNames={orgNames}
              value={chosen[entry.key] ?? (entry.place.kind === 'org' ? entry.place.name : '')}
              disabled={saving || entry.place.kind === 'loading'}
              onChange={(orgName) => setChosen({ ...chosen, [entry.key]: orgName })}
            />
          ))}
        </ul>
        {problem ? (
          <p role="alert" className="text-xs text-destructive">
            {problem}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('quibo.shell.agents.orgLater', 'Not now')}
          </Button>
          <Button
            type="button"
            disabled={saving || choices.length === 0}
            onClick={() => void save()}
          >
            {saving ? <LoadingSpinner className="size-3.5" /> : null}
            {t('quibo.shell.agents.orgSave', 'Save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
