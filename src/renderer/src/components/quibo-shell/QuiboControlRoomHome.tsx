import type React from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  QuiboMachineHealth,
  QuiboOrgSnapshot,
  QuiboOrgSummary
} from '../../../../shared/quibo/control-room-types'
import { ControlRoomBottomCards } from './ControlRoomBottomCards'
import { computerNameAndAddress } from './quibo-computer-name-address'
import { QuiboHomeAgents, type QuiboHomeSession } from './QuiboHomeAgents'
import { QuiboHomeNeedsYou } from './QuiboHomeNeedsYou'
import { countNeedsYou, type QuiboSourcedApproval, type QuiboWorkItems } from './quibo-work-items'
import type { QuiboBotQuestion } from './quibo-bot-questions'
import type {
  QuiboComputerOption,
  QuiboMachineOverview,
  QuiboSectionId,
  QuiboSprintCounts
} from './quibo-shell-types'
import type { QuiboComputerAgents } from './quibo-computer-agents'
import type { QuiboOrgAutomations } from './use-quibo-org-automations'

type QuiboControlRoomHomeProps = {
  activeComputer: QuiboComputerOption
  activeOrg: QuiboOrgSummary | null
  snapshot: QuiboOrgSnapshot | null
  workItems: QuiboWorkItems
  questions: readonly QuiboBotQuestion[]
  sprintCounts: QuiboSprintCounts
  health: QuiboMachineHealth | null
  healthChecking?: boolean
  fleet?: readonly QuiboMachineOverview[]
  onSelectComputer?: (hostId: string) => void
  automations: QuiboOrgAutomations
  computerAgents: ReadonlyMap<string, QuiboComputerAgents>
  runningSessions: readonly QuiboHomeSession[]
  /** Same live count as the Agents badge (engine or open sessions). */
  liveAgentCount: number
  /** Agents that wait for a person, which the live count leaves out. */
  waitingAgentCount?: number
  busyActionId: string | null
  actionNotice: string | null
  onNavigate: (section: QuiboSectionId) => void
  onApprove: (approval: QuiboSourcedApproval) => void
  onRefresh: () => void
}

export function QuiboControlRoomHome({
  activeComputer,
  activeOrg,
  snapshot,
  workItems,
  questions,
  sprintCounts,
  health,
  healthChecking,
  fleet,
  onSelectComputer,
  automations,
  computerAgents,
  runningSessions,
  liveAgentCount,
  waitingAgentCount = 0,
  busyActionId,
  actionNotice,
  onNavigate,
  onApprove,
  onRefresh
}: QuiboControlRoomHomeProps): React.JSX.Element {
  const t = useTranslate()
  const { approvals, needsHumanTickets } = workItems
  const showComputer = Boolean(activeComputer.isAllMachines) && (fleet?.length ?? 0) > 1
  const needsYouCount = activeComputer.isAllMachines
    ? countNeedsYou(workItems)
    : Math.max(approvals.length, needsHumanTickets.length)
  const itemsRead =
    snapshot?.online === true &&
    !snapshot.error &&
    !snapshot.unread?.some((part) => part === 'approvals' || part === 'tickets')
  const agentsKnown = snapshot?.online === true || liveAgentCount > 0 || runningSessions.length > 0
  const { name, address } = computerNameAndAddress(activeComputer, health)
  const hostDisplay = activeComputer.isAllMachines
    ? t('quibo.shell.computers.allMachinesCount', 'All Machines ({{value}})', {
        value: fleet?.length ?? 1
      })
    : address
      ? `${name} (${address})`
      : name

  return (
    <div
      data-testid="quibo-control-room-home"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto scrollbar-sleek bg-[#0b0b0c] p-5 text-[#ececef]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-[18px] font-semibold tracking-[-0.02em] text-[#ececef]">
            {t('quibo.shell.nav.home', 'Home')}
          </h1>
          <span className="text-[12.5px] text-(--quibo-faint)">
            {activeOrg?.name ?? t('quibo.shell.home.selectOrganisation', 'Select an organisation')}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11.5px] text-(--quibo-faint)">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={
                snapshot?.online
                  ? 'size-[7px] rounded-full bg-[#34d399]'
                  : 'size-[7px] rounded-full bg-[#71717a]'
              }
            />
            <span>
              {hostDisplay} ·{' '}
              {snapshot?.online
                ? t('quibo.shell.engine.synced', 'Engine synced')
                : t('quibo.shell.engine.waiting', 'Waiting for engine')}
            </span>
          </span>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1 rounded border border-[#232327] bg-[#131316] px-2 py-1 text-[11px] text-[#a1a1aa] transition-colors hover:border-[#2f2f36] hover:text-[#ececef]"
          >
            <RefreshCw className="size-3" />
            {t('quibo.shell.refresh', 'Refresh')}
          </button>
          <Button variant="outline" size="xs" onClick={() => onNavigate('machines')}>
            {t('quibo.shell.home.allMachines', 'All machines')}
          </Button>
        </div>
      </div>

      {actionNotice ? (
        <div className="rounded-lg border border-[#2f2f36] bg-[#131316] px-3.5 py-2 text-[12px] text-[#ececef]">
          {actionNotice}
        </div>
      ) : null}

      {snapshot?.error ? (
        <div className="rounded-lg border border-[#f59e0b]/30 bg-[#f59e0b]/10 px-3.5 py-2.5 text-[12.5px] text-[#ececef]">
          {snapshot.error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <QuiboHomeNeedsYou
          workItems={workItems}
          questions={questions}
          count={needsYouCount + questions.length}
          read={itemsRead}
          snapshot={snapshot}
          showComputer={showComputer}
          busyActionId={busyActionId}
          onApprove={onApprove}
          onOpen={() => onNavigate('needs-you')}
        />
        <QuiboHomeAgents
          sessions={runningSessions}
          liveCount={liveAgentCount}
          waitingCount={waitingAgentCount}
          known={agentsKnown}
          loading={snapshot === null}
          onOpenAll={() => onNavigate('agents')}
        />
      </div>

      <ControlRoomBottomCards
        sprintCounts={sprintCounts}
        tasksRead={sprintCounts.fromNotion || sprintCounts.total > 0 || itemsRead}
        automations={automations}
        health={health}
        healthChecking={healthChecking}
        orgName={activeOrg?.name ?? null}
        agents={computerAgents}
        activeComputer={activeComputer}
        fleet={fleet}
        onSelectComputer={onSelectComputer}
        onNavigate={onNavigate}
      />
    </div>
  )
}
