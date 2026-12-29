import type React from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { MachineHealthCard } from './MachineHealthCard'
import type { QuiboComputerAgents } from './quibo-computer-agents'
import type { QuiboMachineOverview } from './quibo-shell-types'

/** Every computer of the person, also the offline ones, whichever is selected. */
export function QuiboMachinesView({
  fleet,
  orgName,
  agents,
  onSelectComputer,
  onOpenRemoteHosts
}: {
  fleet: readonly QuiboMachineOverview[]
  orgName: string | null
  agents: ReadonlyMap<string, QuiboComputerAgents>
  /** Shows the app as that computer sees it. */
  onSelectComputer: (computerId: string) => void
  onOpenRemoteHosts: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      data-testid="quibo-machines-view"
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-background p-5 text-foreground scrollbar-sleek"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">{t('quibo.shell.nav.machines', 'Machines')}</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t('quibo.shell.machines.hint', 'Your computers and what runs on them.')}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onOpenRemoteHosts}>
          {t('quibo.shell.machines.remoteHosts', 'Remote hosts')}
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2 2xl:grid-cols-3">
        {fleet.map(({ computer, health, healthChecking, claudeLimits }) => (
          <MachineHealthCard
            key={computer.id}
            computer={computer}
            health={health}
            healthChecking={healthChecking}
            orgName={orgName}
            agents={agents.get(computer.id)}
            claudeLimits={claudeLimits}
            onSelectMachine={fleet.length > 1 ? () => onSelectComputer(computer.id) : undefined}
          />
        ))}
      </div>
    </div>
  )
}
