import type React from 'react'
import { useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'
import { pipelineComputers } from './quibo-pipeline-computers'
import { QuiboOrgDirectoryPage } from './QuiboOrgDirectoryPage'
import { formatComputerName } from './QuiboTopBar'
import type { QuiboCloudSessionHandlers } from './QuiboCloudSessionActions'
import { QuiboCloudSessionPanel } from './QuiboCloudSessionPanel'
import { ticketName } from './quibo-external-ticket'
import { cloudSessionsByTicketId } from './quibo-pipeline-rows'
import { ticketCloudSessions } from './quibo-ticket-card-id'
import { runsInCloud, stepSession, workflowRuns } from './quibo-workflow-run'
import type { QuiboWorkflow } from './quibo-workflow-graph'
import { QuiboWorkflowCanvas } from './QuiboWorkflowCanvas'
import { QuiboWorkflowInfo } from './QuiboWorkflowInfo'
import { QuiboWorkflowList } from './QuiboWorkflowList'
import type { QuiboCloudSessionsByComputer } from './use-quibo-cloud-sessions'
import { useQuiboOrgFacts } from './use-quibo-org-facts'
import type { QuiboShellState } from './use-quibo-shell-state'

type WorkflowsState = Pick<
  QuiboShellState,
  'activeComputer' | 'activeOrg' | 'snapshot' | 'fleet' | 'workItems'
>
type WorkflowsProps = {
  state: WorkflowsState
  cloudSessions: QuiboCloudSessionsByComputer
  /** The key of the ticket a link came from. */
  focusedTicket: string | null
} & QuiboCloudSessionHandlers

function OrgWorkflows({
  state: { activeComputer, snapshot, fleet, workItems },
  org,
  cloudSessions,
  focusedTicket,
  ...handlers
}: WorkflowsProps & { org: QuiboOrgSummary }): React.JSX.Element {
  const t = useTranslate()
  const computers = useMemo(
    () => pipelineComputers({ activeComputer, activeOrg: org, snapshot, fleet }),
    [activeComputer, org, snapshot, fleet]
  )
  const entry = computers.find((computer) => computer.state === 'ready') ?? computers[0]
  const { directory } = useQuiboOrgFacts(entry, org.name, true)
  const tickets = useMemo(
    () => workItems.tickets.filter(({ source }) => source?.orgName === org.name),
    [workItems, org.name]
  )
  const cloudByTicket = useMemo(
    () => cloudSessionsByTicketId(cloudSessions, fleet, org.name),
    [cloudSessions, fleet, org.name]
  )
  // Undefined until the person picks: a link's ticket opens its workflow, also when it loads late.
  const [picked, setPicked] = useState<string | null>()
  const shownName =
    picked === undefined ? tickets.find(({ key }) => key === focusedTicket)?.workflowName : picked
  const shown =
    directory?.status === 'ready'
      ? directory.workflows?.find(({ name }) => name === shownName)
      : undefined
  const runsOf = (workflow: QuiboWorkflow): ReturnType<typeof workflowRuns> =>
    workflowRuns(workflow, tickets, cloudByTicket)
  const runs = shown ? runsOf(shown) : []
  // Null shows the workflow without a ticket.
  const [shownTicket, setShownTicket] = useState<string | null>()
  const ticketKey = shownTicket === undefined ? focusedTicket : shownTicket
  const run =
    shownTicket === null
      ? null
      : (runs.find(({ ticket }) => ticket.key === ticketKey) ?? runs[0] ?? null)
  // The step, not its session: a relaunch or the next round shows here at once.
  const [opened, setOpened] = useState<{ ticketKey: string; stepName: string } | null>(null)
  const openedTicket = opened && tickets.find(({ key }) => key === opened.ticketKey)
  const openedSession =
    openedTicket &&
    stepSession(
      { name: opened.stepName, runsOn: 'claude-cloud' },
      ticketCloudSessions(openedTicket, cloudByTicket)
    )
  const inCloud =
    directory?.status === 'ready' &&
    directory.workflows?.some(({ steps }) => steps.some(runsInCloud))
  const place = inCloud
    ? t('quibo.shell.workflows.andCloud', '{{computer}} and Claude cloud', {
        computer: formatComputerName(entry.name)
      })
    : formatComputerName(entry.name)
  return (
    <>
      <header className="flex items-center gap-3 border-b border-border px-5 py-4">
        {shown ? (
          <Button
            variant="ghost"
            size="icon-sm"
            data-testid="quibo-workflows-back"
            aria-label={t('quibo.shell.workflows.back', 'All workflows')}
            onClick={() => {
              setPicked(null)
              setShownTicket(undefined)
              setOpened(null)
            }}
          >
            <ArrowLeft />
          </Button>
        ) : null}
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <span className="truncate">
              {shown?.name ?? t('quibo.shell.nav.workflows', 'Workflows')}
            </span>
            {shown?.disabled ? (
              <Badge variant="outline">{t('quibo.shell.orgPages.workflowOff', 'Off')}</Badge>
            ) : null}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {`${org.name} · ${place} · ${t('quibo.shell.workflows.readOnly', 'Read-only')}`}
          </p>
        </div>
      </header>
      {shown ? (
        <div className="flex min-h-0 flex-1">
          <QuiboWorkflowCanvas
            key={shown.name}
            workflow={shown}
            run={run}
            onOpenSession={({ ticket }, stepName) => setOpened({ ticketKey: ticket.key, stepName })}
          />
          {openedTicket && openedSession ? (
            <QuiboCloudSessionPanel
              key={openedSession.session.id}
              cloud={openedSession}
              ticketName={ticketName(openedTicket)}
              onClose={() => setOpened(null)}
              {...handlers}
            />
          ) : (
            <QuiboWorkflowInfo
              workflow={shown}
              runs={runs}
              shown={run}
              onShow={(next) => setShownTicket(next?.ticket.key ?? null)}
            />
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-5 scrollbar-sleek">
          <QuiboOrgDirectoryPage entry={entry} directory={directory} part="workflows">
            {(workflows) => (
              <QuiboWorkflowList workflows={workflows} runsOf={runsOf} onOpen={setPicked} />
            )}
          </QuiboOrgDirectoryPage>
        </div>
      )}
    </>
  )
}

/** The steps every ticket of the organisation goes through, as its engine has them. */
export function QuiboWorkflowsView(props: WorkflowsProps): React.JSX.Element {
  const org = props.state.activeOrg
  return (
    <div
      data-testid="quibo-workflows-view"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background text-foreground"
    >
      {org ? <OrgWorkflows key={org.name} {...props} org={org} /> : null}
    </div>
  )
}
