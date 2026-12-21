import { useCallback, useEffect, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import {
  getQuiboClaudeLimitsRpc,
  getQuiboMachineHealthRpc,
  getQuiboOrgSnapshotRpc,
  listQuiboOrgsRpc
} from './quibo-runtime-client'
import type {
  QuiboClaudeLimits,
  QuiboComputerOption,
  QuiboMachineOverview
} from './quibo-shell-types'

const FLEET_POLL_MS = 12_000

const EMPTY_LIMITS: QuiboClaudeLimits = {
  fiveHourPercent: null,
  fiveHourReset: null,
  weeklyPercent: null,
  weeklyReset: null
}

async function fetchMachineOverview(
  computer: QuiboComputerOption,
  preferredOrgName: string | null
): Promise<QuiboMachineOverview> {
  const [health, orgs, claudeLimits] = await Promise.all([
    getQuiboMachineHealthRpc(computer.target).catch(() => null),
    listQuiboOrgsRpc(computer.target).catch(() => []),
    getQuiboClaudeLimitsRpc(computer.target).catch(() => EMPTY_LIMITS)
  ])
  const chosenOrg =
    (preferredOrgName && orgs.find((o) => o.name === preferredOrgName)?.name) ??
    orgs.find((o) => o.name.toLowerCase().includes('learning heroes'))?.name ??
    orgs[0]?.name ??
    null
  const snapshot = chosenOrg
    ? await getQuiboOrgSnapshotRpc(computer.target, chosenOrg).catch(() => null)
    : null
  return { computer, health, orgs, snapshot, claudeLimits }
}

export function useQuiboFleet(
  physicalComputers: readonly QuiboComputerOption[],
  preferredOrgName: string | null
): {
  fleet: readonly QuiboMachineOverview[]
  refreshFleet: () => Promise<readonly QuiboMachineOverview[]>
} {
  const [fleet, setFleet] = useState<QuiboMachineOverview[]>([])

  const refreshFleet = useCallback(async () => {
    const next = await Promise.all(
      physicalComputers.map((computer) => fetchMachineOverview(computer, preferredOrgName))
    )
    setFleet(next)
    return next
  }, [physicalComputers, preferredOrgName])

  useEffect(() => {
    void refreshFleet()
    const uninstall = installWindowVisibilityInterval({
      run: () => void refreshFleet(),
      intervalMs: FLEET_POLL_MS,
      slowWhileUnfocused: true
    })
    return () => uninstall()
  }, [refreshFleet])

  return { fleet, refreshFleet }
}
