import type React from 'react'
import { useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'
import { pipelineComputers } from './quibo-pipeline-computers'
import { QuiboOrgDirectoryPage } from './QuiboOrgDirectoryPage'
import { formatComputerName } from './QuiboTopBar'
import type { QuiboCloudSessionHandlers } from './QuiboCloudSessionActions'
import { QuiboCloudSessionPanel } from './QuiboCloudSessionPanel'
import { ticketName } from './quibo-external-ticket'
import { cloudSessionsByTicketId, ticketCloudSessions } from './quibo-pipeline-rows'
import { runsInCloud, stepSession, workflowRuns } from './quibo-workflow-run'
import { QuiboWorkflowCanvas } from './QuiboWorkflowCanvas'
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
  const listed = directory?.status === 'ready' && directory.workflows !== null
  const tickets = useMemo(
    () => workItems.tickets.filter(({ source }) => source?.orgName === org.name),
    [workItems, org.name]
  )
  const cloudByTicket = useMemo(
    () => cloudSessionsByTicketId(cloudSessions, fleet, org.name),
    [cloudSessions, fleet, org.name]
  )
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
  const page = (
    <QuiboOrgDirectoryPage entry={entry} directory={directory} part="workflows">
      {(workflows) => (
        <QuiboWorkflowCanvas
          workflows={workflows}
          runsOf={(workflow) => workflowRuns(workflow, tickets, cloudByTicket)}
          focusedTicket={focusedTicket}
          onOpenSession={({ ticket }, stepName) => setOpened({ ticketKey: ticket.key, stepName })}
        />
      )}
    </QuiboOrgDirectoryPage>
  )
  return (
    <>
      <header className="border-b border-border px-5 py-4">
        <h1 className="text-lg font-semibold">{t('quibo.shell.nav.workflows', 'Workflows')}</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {`${org.name} · ${place} · ${t('quibo.shell.workflows.readOnly', 'Read-only')}`}
        </p>
      </header>
      {listed ? (
        <div className="flex min-h-0 flex-1">
          {page}
          {openedTicket && openedSession ? (
            <QuiboCloudSessionPanel
              key={openedSession.session.id}
              cloud={openedSession}
              ticketName={ticketName(openedTicket)}
              onClose={() => setOpened(null)}
              {...handlers}
            />
          ) : null}
        </div>
      ) : (
        <div className="p-5">{page}</div>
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
