import type React from 'react'
import { useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useFieldError } from '@/components/ui/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { orgIdFromName } from '../../../../shared/quibo/organisation-entries'
import { computerNameAndAddress } from './quibo-computer-name-address'
import { createOrganisation, type NewOrganisationResult } from './quibo-create-organisation-client'
import { ALL_MACHINES_ID, QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import type { QuiboShellState } from './use-quibo-shell-state'

type Failure = Exclude<NewOrganisationResult, { status: 'saved' }>
// Its label is the person's own name for the computer; null is the one in front of them.
type Where = string | null

function nameProblem(failure: Failure | null, t: Translate): string | null {
  if (failure?.status !== 'refused') {
    return null
  }
  const { problem } = failure
  if (problem === 'name-missing') {
    return t('quibo.shell.onboarding.nameMissing', 'Enter the name of the organisation.')
  }
  if (problem === 'name-taken') {
    return t('quibo.shell.newOrg.nameTaken', 'You already have an organisation with this name.')
  }
  return problem === 'list-unreadable'
    ? t(
        'quibo.shell.onboarding.listUnreadable',
        'The saved list of organisations is not valid, so nothing was changed. Correct it in Settings > Plugins > Quibo Factory.'
      )
    : t(
        'quibo.shell.onboarding.settingsUnavailable',
        'Could not read the saved organisations, so nothing was changed. Try again.'
      )
}

function describeFailure(failure: Failure | null, where: Where, t: Translate): string | null {
  if (!failure || failure.status === 'refused') {
    return null
  }
  const computer = where ?? t('quibo.shell.computers.thisComputer', 'This computer')
  switch (failure.status) {
    case 'old-quibo':
      return t(
        'quibo.shell.newOrg.oldQuibo',
        'Quibo on {{computer}} needs a newer version to create organisations.',
        { computer }
      )
    case 'no-engine':
      return t(
        'quibo.shell.newOrg.noEngine',
        '{{computer}} has no Quibo engine installed as a service, and the new organisation needs one. The guide “Set up the Quibo engine” (docs/quibo/ENGINE-SETUP.md) says how to install it.',
        { computer }
      )
    case 'needs-update':
      return t(
        'quibo.shell.newOrg.needsUpdate',
        'The Quibo engine needs a newer version to create organisations. Computer: {{computer}}.',
        { computer }
      )
    case 'failed':
      return t('quibo.shell.newOrg.failed', 'It was not created: {{reason}}', {
        reason: failure.error
      })
    case 'created':
      return t(
        'quibo.shell.newOrg.notSaved',
        'It was created, but not added to the list of organisations. Add it in Quibo on the computer it runs on ({{computer}}), with “Add an organisation…”: its address is {{address}} and its token file is {{file}}.',
        { computer, address: failure.engineUrl, file: failure.engineTokenFile }
      )
  }
}

function ReadyRow({
  name,
  where,
  online
}: {
  name: string
  where: Where
  online: boolean
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5">
      {online ? <Check className="size-4 shrink-0" /> : <LoadingSpinner className="size-4" />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{name}</span>
        <span className="block text-xs text-muted-foreground">
          {online
            ? where
              ? t('quibo.shell.newOrg.createdOn', 'Created on {{computer}}. You are its owner.', {
                  computer: where
                })
              : t('quibo.shell.newOrg.created', 'Created on this computer. You are its owner.')
            : t('quibo.shell.engine.checking', 'Checking…')}
        </span>
      </span>
    </div>
  )
}

/** Makes a new, empty organisation on one of the person's computers, with an engine and a database of its own. */
export function QuiboNewOrganisationDialog({
  state: { orgs, fleet, computers, activeComputer, selectComputer, selectOrg, refreshAll },
  onClose,
  onCloseAutoFocus
}: {
  state: Pick<
    QuiboShellState,
    | 'orgs'
    | 'fleet'
    | 'computers'
    | 'activeComputer'
    | 'selectComputer'
    | 'selectOrg'
    | 'refreshAll'
  >
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const field = useFieldError(nameProblem(failure, t))
  // This one and those paired by hand: never the SSH hosts, so the list stays short.
  const physicalComputers = computers
    .filter(({ isAllMachines }) => !isAllMachines)
    .map((computer) => {
      // Paired by address, so its own name is only known from what it reported.
      const health = fleet.find((entry) => entry.computer.id === computer.id)?.health ?? null
      return computer.isLocal
        ? computer
        : { ...computer, label: computerNameAndAddress(computer, health).name }
    })
  const [pickedId, setPickedId] = useState<string | null>(null)
  const host = physicalComputers.find(({ id }) => id === pickedId) ?? physicalComputers[0]
  const where = host.isLocal ? null : host.label
  const problem = describeFailure(failure, where, t)
  const online = orgs.some((org) => org.name === saved && org.online)

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    setFailure(null)
    // Two computers' organisations with one name would be shown as one.
    const taken = [...orgs, ...fleet.flatMap((other) => other.orgs)].some(
      (org) => orgIdFromName(org.name) === orgIdFromName(name)
    )
    if (taken && name.trim()) {
      setFailure({ status: 'refused', problem: 'name-taken' })
      return
    }
    setCreating(true)
    const result = await createOrganisation(host.target, name.trim())
    setCreating(false)
    if (result.status === 'saved') {
      setSaved(name.trim())
      if (!activeComputer.isAllMachines && activeComputer.id !== host.id) {
        // The computer on screen does not have it.
        selectComputer(ALL_MACHINES_ID)
      } else {
        void refreshAll()
      }
    } else {
      setFailure(result)
    }
  }
  const title = saved
    ? t('quibo.shell.newOrg.ready', '{{name}} is ready', { name: saved })
    : creating
      ? t('quibo.shell.newOrg.creating', 'Creating {{name}}', { name: name.trim() })
      : t('quibo.shell.newOrg.title', 'Create a new organisation')
  return (
    // It cannot be stopped halfway, so the dialog stays until it knows how it ended.
    <Dialog open onOpenChange={(open) => !open && !creating && onClose()}>
      <DialogContent
        data-testid="quibo-new-organisation"
        className="dark sm:max-w-[440px]"
        style={{ ...QUIBO_SHELL_THEME_VARS }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {creating
              ? t(
                  'quibo.shell.newOrg.creatingDescription',
                  'Its engine, its own database and you as its owner. This can take a minute.'
                )
              : t(
                  'quibo.shell.newOrg.description',
                  'It starts empty, with its own tickets, members and bots. Your other organisations don’t see it.'
                )}
          </DialogDescription>
        </DialogHeader>
        {saved ? (
          <>
            <ReadyRow name={saved} where={where} online={online} />
            <DialogFooter>
              <Button size="sm" variant="ghost" onClick={onClose}>
                {t('quibo.shell.newOrg.close', 'Close')}
              </Button>
              <Button
                size="sm"
                disabled={!online}
                onClick={() => {
                  selectOrg(saved)
                  onClose()
                }}
              >
                {t('quibo.shell.newOrg.open', 'Open {{name}}', { name: saved })}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
            <div className="space-y-1.5">
              <Label htmlFor="quibo-new-organisation-name">
                {t('quibo.shell.onboarding.nameLabel', 'Organisation name')}
              </Label>
              <Input
                id="quibo-new-organisation-name"
                autoComplete="off"
                spellCheck={false}
                maxLength={100}
                value={name}
                disabled={creating}
                onChange={(event) => {
                  setFailure(null)
                  setName(event.target.value)
                }}
                {...field.props}
              />
              {field.hint}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quibo-new-organisation-computer">
                {t('quibo.shell.newOrg.runsOn', 'Runs on')}
              </Label>
              <Select
                value={host.id}
                disabled={creating || physicalComputers.length === 1}
                onValueChange={(id) => {
                  setFailure(null)
                  setPickedId(id)
                }}
              >
                <SelectTrigger id="quibo-new-organisation-computer" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
                  {physicalComputers.map(({ id, label, online: on }) => (
                    <SelectItem key={id} value={id} disabled={!on}>
                      {on
                        ? label
                        : t('quibo.shell.newOrg.computerOff', '{{computer}} (off)', {
                            computer: label
                          })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {where
                  ? t('quibo.shell.newOrg.runsOnOther', 'It works while {{computer}} is on.', {
                      computer: where
                    })
                  : t('quibo.shell.newOrg.runsOnHint', 'It works while this computer is on.')}
              </p>
            </div>
            {problem ? (
              <p role="alert" className="text-xs break-words text-destructive">
                {problem}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" size="sm" variant="ghost" disabled={creating} onClick={onClose}>
                {t('quibo.shell.onboarding.cancel', 'Cancel')}
              </Button>
              <Button type="submit" size="sm" disabled={creating || failure?.status === 'created'}>
                {creating ? <LoadingSpinner className="size-3.5" /> : null}
                {t('quibo.shell.newOrg.create', 'Create organisation')}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
