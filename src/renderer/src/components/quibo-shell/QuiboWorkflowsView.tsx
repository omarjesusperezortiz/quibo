import type React from 'react'
import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'
import { waitsForLaunch } from './quibo-held-ticket'
import { newTicketBlocker } from './QuiboNewTicketDialog'
import { pipelineComputers } from './quibo-pipeline-computers'
import { QuiboOrgDirectoryPage } from './QuiboOrgDirectoryPage'
import { formatComputerName } from './QuiboTopBar'
import type { QuiboCloudSessionHandlers } from './QuiboCloudSessionActions'
import { cloudSessionsByTicketId } from './quibo-pipeline-rows'
import { runsInCloud, workflowRuns } from './quibo-workflow-run'
import type { QuiboWorkflow } from './quibo-workflow-graph'
import { askQuiboWorkflowChangeRpc } from './quibo-workflow-client'
import { QuiboNewWorkflowDialog } from './QuiboNewWorkflowDialog'
import { QuiboWorkflowList } from './QuiboWorkflowList'
import { QuiboWorkflowPage } from './QuiboWorkflowPage'
import { useQuiboAutoStart } from './use-quibo-auto-start'
import type { QuiboCloudSessionsByComputer } from './use-quibo-cloud-sessions'
import { useQuiboOrgFacts } from './use-quibo-org-facts'
import type { QuiboShellState } from './use-quibo-shell-state'
import { useQuiboWorkflowChanges, workflowsLocked } from './use-quibo-workflow-changes'
import { startWorkflowDraft, useQuiboWorkflowDrafts } from './use-quibo-workflow-drafts'

type WorkflowsState = Pick<
  QuiboShellState,
  'activeComputer' | 'activeOrg' | 'snapshot' | 'fleet' | 'workItems' | 'refreshAll'
>
type WorkflowsProps = {
  state: WorkflowsState
  cloudSessions: QuiboCloudSessionsByComputer
  /** The key of the ticket a link came from. */
  focusedTicket: string | null
} & QuiboCloudSessionHandlers

const NO_WORKFLOWS: QuiboWorkflow[] = []

/** Each role the workflows use, with its instructions, and the usual ones without. */
function knownRoles(workflows: readonly QuiboWorkflow[]): Map<string, string> {
  const roles = new Map(['architect', 'worker', 'tester', 'reviewer'].map((role) => [role, '']))
  for (const { role, instructions, kind } of workflows.flatMap(({ steps }) => steps)) {
    if (role && kind !== 'person' && !roles.get(role)) {
      roles.set(role, instructions ?? '')
    }
  }
  return roles
}

function OrgWorkflows({
  state: { activeComputer, snapshot, fleet, workItems, refreshAll },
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
  const { target } = entry.computer
  const { directory, reload } = useQuiboOrgFacts(entry, org.name, true)
  const { saved: autoStart } = useQuiboAutoStart(target, org.name, entry.state === 'ready')
  const ready = directory?.status === 'ready' ? directory : null
  const changes = useQuiboWorkflowChanges(
    target,
    org.name,
    ready?.workflows ?? NO_WORKFLOWS,
    reload
  )
  const { workflows } = changes
  const drafts = useQuiboWorkflowDrafts(org.name)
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
  const [creating, setCreating] = useState(false)
  const shownId =
    picked === undefined ? tickets.find(({ key }) => key === focusedTicket)?.workflowName : picked
  const shown = workflows.find(({ name }) => name === shownId)
  const locked = ready ? workflowsLocked(ready, t) : null
  const startsAlone = (workflow: QuiboWorkflow | undefined): boolean =>
    workflow?.autoStart ?? (autoStart?.status === 'ready' && autoStart.enabled)
  const runsOf = (workflow: QuiboWorkflow): ReturnType<typeof workflowRuns> =>
    workflowRuns(workflow, tickets, cloudByTicket)
  const roles = knownRoles(workflows)
  if (shownId && (shown || drafts.some(({ id }) => id === shownId))) {
    return (
      <QuiboWorkflowPage
        key={shownId}
        orgName={org.name}
        id={shownId}
        workflow={shown}
        runs={shown ? runsOf(shown) : []}
        focusedTicket={focusedTicket}
        changes={changes}
        locked={locked}
        startsAlone={startsAlone(shown)}
        roles={roles}
        ask={(question) =>
          askQuiboWorkflowChangeRpc(target, {
            ...question,
            orgName: org.name,
            roles: [...roles.keys()]
          })
        }
        runNow={
          entry.snapshot && newTicketBlocker(entry.snapshot, t) === null
            ? {
                target,
                snapshot: entry.snapshot,
                waiting: tickets.filter(
                  (ticket) => ticket.workflowName === shownId && waitsForLaunch(ticket)
                ),
                onRefresh: refreshAll
              }
            : null
        }
        onOpen={setPicked}
        {...handlers}
      />
    )
  }
  const place = workflows.some(({ steps }) => steps.some(runsInCloud))
    ? t('quibo.shell.workflows.andCloud', '{{computer}} and Claude cloud', {
        computer: formatComputerName(entry.name)
      })
    : formatComputerName(entry.name)
  return (
    <>
      <header className="flex items-center gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">
            {t('quibo.shell.nav.workflows', 'Workflows')}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {`${org.name} · ${place} · ${
              locked ??
              t('quibo.shell.workflows.openHint', 'Open one to see it as a graph and change it')
            }`}
          </p>
        </div>
        {ready?.workflows && !locked ? (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus />
            {t('quibo.shell.workflows.new', 'New workflow')}
          </Button>
        ) : null}
      </header>
      {changes.problem ? (
        <p role="alert" className="border-b border-border px-5 py-2 text-xs text-destructive">
          {changes.problem.text}
        </p>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto p-5 scrollbar-sleek">
        <QuiboOrgDirectoryPage entry={entry} directory={directory} part="workflows">
          {() => (
            <QuiboWorkflowList
              workflows={workflows}
              drafts={drafts}
              runsOf={runsOf}
              startsAlone={startsAlone}
              locked={locked !== null}
              saving={changes.saving}
              onStartsAlone={(name, on) => void changes.setOptions(name, { autoStart: on })}
              onOpen={setPicked}
            />
          )}
        </QuiboOrgDirectoryPage>
      </div>
      {creating ? (
        <QuiboNewWorkflowDialog
          workflows={workflows}
          takenNames={[...workflows, ...drafts].map(({ name }) => name)}
          onCreate={(name, steps) => {
            setCreating(false)
            setPicked(startWorkflowDraft(org.name, name, steps))
          }}
          onClose={() => setCreating(false)}
        />
      ) : null}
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
