import type React from 'react'
import { useState } from 'react'
import { ArrowRight, LoaderCircle, Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboOrgSnapshot } from '../../../../shared/quibo/control-room-types'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import type { useQuiboOrgWorkflows } from './QuiboWorkflowField'

/** Marks a task the Pipeline has, and shows it there. */
export function QuiboInPipelineButton({
  tabIndex,
  onOpen
}: {
  tabIndex: number
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Button
      variant="outline"
      size="xs"
      tabIndex={tabIndex}
      title={t('quibo.shell.tasks.showInPipeline', 'Show it in the Pipeline')}
      onClick={onOpen}
    >
      <Workflow className="size-3" />
      {t('quibo.shell.tasks.inPipeline', 'In Pipeline')}
    </Button>
  )
}

export type QuiboSendChoice = { projectId: string; workflowName: string }

/** Starts a card that has no ticket yet: at once when there is one way to, else after a choice. */
export function QuiboSendToPipelineButton({
  organisationName,
  projects,
  workflows: { loading, unread, workflows },
  sending,
  blocked,
  tabIndex,
  onSend,
  onOpenWorkflows
}: {
  organisationName: string
  projects: QuiboOrgSnapshot['projects']
  workflows: ReturnType<typeof useQuiboOrgWorkflows>
  /** This one is on its way. */
  sending: boolean
  /** Why it cannot be sent now; null when it can. */
  blocked: string | null
  tabIndex: number
  onSend: (choice: QuiboSendChoice) => void
  onOpenWorkflows: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '')
  const direct = projects.length === 1 && workflows.length === 1
  const disabled = sending || blocked !== null
  const button = (
    <Button
      variant="outline"
      size="xs"
      tabIndex={tabIndex}
      aria-disabled={disabled || undefined}
      title={blocked ?? undefined}
      onClick={
        direct && !disabled
          ? () => onSend({ projectId: projects[0].id, workflowName: workflows[0].name })
          : undefined
      }
    >
      {sending ? (
        <LoaderCircle className="size-3 animate-spin" />
      ) : (
        <ArrowRight className="size-3" />
      )}
      {sending
        ? t('quibo.shell.tasks.sending', 'Sending…')
        : t('quibo.shell.tasks.sendToPipeline', 'Send to Pipeline')}
    </Button>
  )
  if (direct || disabled) {
    return button
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="dark w-72"
        style={{ ...QUIBO_SHELL_THEME_VARS }}
        data-testid="quibo-send-to-pipeline"
      >
        {projects.length > 1 && workflows.length > 0 ? (
          <>
            <DropdownMenuLabel>{t('quibo.shell.tasks.newProject', 'Project')}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={projectId} onValueChange={setProjectId}>
              {projects.map(({ id, name }) => (
                <DropdownMenuRadioItem
                  key={id}
                  value={id}
                  onSelect={(event) => event.preventDefault()}
                >
                  {name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        ) : null}
        {workflows.length > 0 ? (
          <>
            <DropdownMenuLabel>
              {t('quibo.shell.tasks.sendWith', 'Send to Pipeline with')}
            </DropdownMenuLabel>
            {workflows.map(({ name, steps }) => (
              <DropdownMenuItem
                key={name}
                onSelect={() => onSend({ projectId, workflowName: name })}
              >
                <Workflow />
                <span className="flex min-w-0 flex-col">
                  <span>{name}</span>
                  <span className="truncate text-2xs text-muted-foreground">
                    {steps.map((step) => step.name).join(' › ')}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}
          </>
        ) : (
          <>
            <p className="px-2 py-1.5 text-xs text-muted-foreground">
              {loading
                ? t(
                    'quibo.shell.tasks.newWorkflowsReading',
                    'Reading the workflows of this organisation…'
                  )
                : unread
                  ? t(
                      'quibo.shell.tasks.sendWorkflowsUnread',
                      'Could not read the workflows of this organisation.'
                    )
                  : t(
                      'quibo.shell.tasks.sendNoWorkflows',
                      '{{organisation}} has no workflow for tickets yet.',
                      { organisation: organisationName }
                    )}
            </p>
            {loading ? null : (
              <DropdownMenuItem onSelect={onOpenWorkflows}>
                {t('quibo.shell.tasks.openWorkflows', 'Open Workflows')}
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
