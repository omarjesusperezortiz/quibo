import type React from 'react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useRequiredField } from '@/components/ui/field-error'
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
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboOrgSnapshot } from '../../../../shared/quibo/control-room-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { ticketName } from './quibo-external-ticket'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import type { QuiboSourcedTicket } from './quibo-work-items'
import { useQuiboRunWorkflow, type QuiboStartedTicket } from './use-quibo-run-workflow'

/** What running a workflow by hand needs. */
export type QuiboRunNow = {
  target: RuntimeClientTarget
  snapshot: QuiboOrgSnapshot
  /** The tickets of the workflow that wait for someone to start them. */
  waiting: readonly QuiboSourcedTicket[]
  onRefresh: () => Promise<void>
}

const MAX_WAITING = 20

/** Starts a workflow by hand, on a new ticket or on one that has not started. */
export function QuiboRunWorkflowDialog({
  workflowName,
  startsAlone,
  runNow,
  onStarted,
  onClose
}: {
  workflowName: string
  startsAlone: boolean
  runNow: QuiboRunNow
  onStarted: (started: QuiboStartedTicket) => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const { projects } = runNow.snapshot
  const [title, setTitle] = useState('')
  const [projectId, setProjectId] = useState(projects.length === 1 ? projects[0].id : '')
  const titleField = useRequiredField(title)
  const projectField = useRequiredField(projectId)
  const { busy, problem, added, runNew, runTicket } = useQuiboRunWorkflow({
    workflowName,
    startsAlone,
    runNow,
    onStarted
  })
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        scrollable
        className="dark"
        style={{ ...QUIBO_SHELL_THEME_VARS }}
        data-testid="quibo-run-workflow"
      >
        <DialogHeader>
          <DialogTitle>
            {t('quibo.shell.runNow.title', 'Run “{{name}}”', { name: workflowName })}
          </DialogTitle>
          <DialogDescription>
            {t('quibo.shell.runNow.description', 'Adds a ticket and starts its first step now.')}
          </DialogDescription>
        </DialogHeader>
        <form
          id={id}
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if ([titleField.validate(), projectField.validate()].every(Boolean)) {
              void runNew(title.trim(), projectId)
            }
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-title`}>
              {t('quibo.shell.runNow.what', 'What should it work on?')}
            </Label>
            <Input
              id={`${id}-title`}
              autoFocus
              autoComplete="off"
              maxLength={300}
              placeholder={t('quibo.shell.runNow.placeholder', 'A short title')}
              value={title}
              disabled={busy || added}
              onChange={(event) => setTitle(event.target.value)}
              {...titleField.props}
            />
            {titleField.hint}
          </div>
          {projects.length > 1 ? (
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-project`}>
                {t('quibo.shell.tasks.newProject', 'Project')}
              </Label>
              <Select value={projectId} onValueChange={setProjectId} disabled={busy || added}>
                <SelectTrigger id={`${id}-project`} className="w-full" {...projectField.props}>
                  <SelectValue
                    placeholder={t('quibo.shell.tasks.newProjectPlaceholder', 'Choose a project')}
                  />
                </SelectTrigger>
                <SelectContent className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {projectField.hint}
            </div>
          ) : null}
        </form>
        {runNow.waiting.length > 0 && !added ? (
          <section
            aria-label={t('quibo.shell.runNow.waiting', 'Or pick a ticket that has not started')}
          >
            <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">
              {t('quibo.shell.runNow.waiting', 'Or pick a ticket that has not started')}
            </h3>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {runNow.waiting.slice(0, MAX_WAITING).map((ticket) => (
                <li key={ticket.key} className="flex items-center gap-3 px-3 py-2">
                  <p className="min-w-0 flex-1 truncate text-[13px]">
                    <span className="font-mono text-xs text-muted-foreground">
                      {ticketName(ticket)}
                    </span>{' '}
                    {ticket.title}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={busy}
                    aria-label={t('quibo.shell.runNow.startTicket', 'Start {{ticket}}', {
                      ticket: ticketName(ticket)
                    })}
                    onClick={() => void runTicket(ticket)}
                  >
                    {t('quibo.shell.runNow.start', 'Start')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {problem ? (
          <p role="alert" className="text-xs text-destructive">
            {problem}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
            {t('quibo.shell.tasks.newCancel', 'Cancel')}
          </Button>
          <Button type="submit" form={id} disabled={busy}>
            {busy ? <LoadingSpinner className="size-3.5" /> : null}
            {t('quibo.shell.runNow.run', 'Run')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
