import type React from 'react'
import { useEffect, useId, useState } from 'react'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { CloudStatusSetup } from '../../../../shared/quibo/cloud-status/cloud-status-setup'
import type { Repo } from '../../../../shared/repository/repo-types'
import {
  cloudSessionProblem,
  getCloudStatusSetupRpc,
  launchCloudSessionRpc,
  proposeCloudStatusSetupRpc
} from './quibo-cloud-session-client'
import { QuiboCloudSessionDialog } from './QuiboCloudSessionDialog'
import { QuiboCloudStatusSetup } from './QuiboCloudStatusSetup'
import type { QuiboComputerOption } from './quibo-shell-types'
import type { QuiboSourcedTicket } from './quibo-work-items'

/** Claude's own aliases, which always mean the newest of each. */
const MODELS = [
  { id: 'opus', name: 'Opus' },
  { id: 'sonnet', name: 'Sonnet' },
  { id: 'haiku', name: 'Haiku' }
]

const taskOf = ({ title, body }: QuiboSourcedTicket): string =>
  [title, body.trim()].filter(Boolean).join('\n\n')

export function QuiboNewCloudSessionDialog({
  ticket,
  orgName,
  apps,
  computer,
  ...dialog
}: {
  /** As it was when the dialog opened. */
  ticket: QuiboSourcedTicket
  orgName: string
  /** The computer's projects on GitHub, the likeliest first. */
  apps: readonly Repo[]
  computer: QuiboComputerOption
  onDone: () => void
  onClose: () => void
  onReturnFocus: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const [path, setPath] = useState(apps[0]?.path ?? '')
  const [model, setModel] = useState(MODELS[0].id)
  const [task, setTask] = useState(() => taskOf(ticket))
  const [checked, setChecked] = useState<{ path: string; setup: CloudStatusSetup } | null>(null)
  const [proposing, setProposing] = useState(false)
  const [setupProblem, setSetupProblem] = useState<string | null>(null)
  const { target } = computer

  useEffect(() => {
    let left = false
    if (path) {
      void getCloudStatusSetupRpc(target, path).then((setup) => {
        if (!left) {
          setChecked({ path, setup })
        }
      })
    }
    return () => {
      left = true
    }
  }, [path, target])

  const propose = (): void => {
    setProposing(true)
    setSetupProblem(null)
    proposeCloudStatusSetupRpc(target, path)
      .then(
        (setup) => setChecked({ path, setup }),
        (error: unknown) => setSetupProblem(cloudSessionProblem(error, t))
      )
      .finally(() => setProposing(false))
  }

  return (
    <QuiboCloudSessionDialog
      {...dialog}
      title={t('quibo.shell.cloud.new', 'New cloud session')}
      description={t(
        'quibo.shell.cloud.newHint',
        'Claude works on its own computer, from the branch that is on GitHub. Push local commits first.'
      )}
      action={t('quibo.shell.cloud.launch', 'Launch')}
      busyLabel={t('quibo.shell.cloud.launching', 'Launching…')}
      ready={path !== '' && task.trim() !== '' && !proposing}
      onSubmit={() =>
        launchCloudSessionRpc(target, {
          projectPath: path,
          prompt: task,
          model,
          ticket: ticket.cardId,
          org: orgName,
          title: ticket.title.slice(0, 200)
        })
      }
    >
      {(busy) => (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)_140px] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-app`}>{t('quibo.shell.cloud.app', 'App')}</Label>
              <Select value={path} disabled={busy || proposing} onValueChange={setPath}>
                <SelectTrigger id={`${id}-app`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {apps.map((app) => (
                    <SelectItem key={app.path} value={app.path}>
                      {app.displayName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-model`}>{t('quibo.shell.cloud.model', 'Model')}</Label>
              <Select value={model} disabled={busy} onValueChange={setModel}>
                <SelectTrigger id={`${id}-model`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODELS.map(({ id: value, name }) => (
                    <SelectItem key={value} value={value}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-task`}>{t('quibo.shell.cloud.task', 'Task')}</Label>
            <Textarea
              id={`${id}-task`}
              rows={8}
              maxLength={60_000}
              value={task}
              disabled={busy}
              onChange={(event) => setTask(event.target.value)}
            />
          </div>
          {checked?.path === path ? (
            <QuiboCloudStatusSetup
              key={path}
              setup={checked.setup}
              busy={busy || proposing}
              onPropose={propose}
            />
          ) : null}
          {setupProblem ? (
            <p role="alert" className="text-xs text-destructive">
              {setupProblem}
            </p>
          ) : null}
        </>
      )}
    </QuiboCloudSessionDialog>
  )
}
