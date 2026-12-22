import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Translate } from '@/i18n/use-translate'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { droppedOrg, droppedSnapshot } from './quibo-affected-computers'
import {
  getQuiboClaudeLimitsRpc,
  getQuiboMachineHealthRpc,
  getQuiboOrgSnapshotRpc,
  listQuiboOrgsRpc
} from './quibo-runtime-client'
import type { QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'
import {
  ALL_MACHINES_ID,
  type QuiboClaudeLimits,
  type QuiboComputerOption,
  type QuiboMachineOverview
} from './quibo-shell-types'

const FLEET_POLL_MS = 12_000

const EMPTY_LIMITS: QuiboClaudeLimits = {
  fiveHourPercent: null,
  fiveHourReset: null,
  weeklyPercent: null,
  weeklyReset: null
}

type MachineStats = Omit<QuiboMachineOverview, 'computer'>

async function fetchMachineStats(
  computer: QuiboComputerOption,
  preferredOrgName: string | null
): Promise<MachineStats> {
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
  return { health, orgs, snapshot, claudeLimits }
}

function dropWorkItems(stats: MachineStats): MachineStats {
  return {
    ...stats,
    orgs: stats.orgs.map(droppedOrg),
    snapshot: stats.snapshot && droppedSnapshot(stats.snapshot)
  }
}

export function useQuiboFleet(
  physicalComputers: readonly QuiboComputerOption[],
  preferredOrgName: string | null
): {
  fleet: readonly QuiboMachineOverview[]
  refreshFleet: () => Promise<void>
  refreshFleetComputer: (computerId: string) => Promise<void>
} {
  const [statsById, setStatsById] = useState<ReadonlyMap<string, MachineStats>>(new Map())

  const requestCountRef = useRef(0)
  const shownRequestRef = useRef(new Map<string, number>())

  // Why: a slow poll that started before an action must not bring the acted-on item back.
  const readComputers = useCallback(
    async (computers: readonly QuiboComputerOption[]) => {
      const request = ++requestCountRef.current
      const next = await Promise.all(
        computers.map(
          async (computer) =>
            [computer.id, await fetchMachineStats(computer, preferredOrgName)] as const
        )
      )
      const fresh = next.filter(([id]) => request > (shownRequestRef.current.get(id) ?? 0))
      for (const [id] of fresh) {
        shownRequestRef.current.set(id, request)
      }
      setStatsById((prev) => new Map([...prev, ...fresh]))
    },
    [preferredOrgName]
  )

  const refreshFleet = useCallback(
    () => readComputers(physicalComputers),
    [readComputers, physicalComputers]
  )

  const refreshFleetComputer = useCallback(
    async (computerId: string) => {
      const computer = physicalComputers.find((c) => c.id === computerId)
      if (computer) {
        await readComputers([computer])
      }
    },
    [physicalComputers, readComputers]
  )

  // Why: forget the items too, so a reconnect does not show them again before fresh ones arrive.
  useEffect(() => {
    const dropped = physicalComputers.filter((c) => c.connection !== 'connected')
    if (dropped.length === 0) {
      return
    }
    setStatsById((prev) => {
      const next = new Map(prev)
      for (const { id } of dropped) {
        const stats = prev.get(id)
        if (stats) {
          next.set(id, dropWorkItems(stats))
        }
      }
      return next
    })
  }, [physicalComputers])

  useEffect(() => {
    void refreshFleet()
    const uninstall = installWindowVisibilityInterval({
      run: () => void refreshFleet(),
      intervalMs: FLEET_POLL_MS,
      slowWhileUnfocused: true
    })
    return () => uninstall()
  }, [refreshFleet])

  // Why: joined at render so connection changes show at once instead of waiting for slow stats.
  const fleet = useMemo(
    () =>
      physicalComputers.flatMap((computer) => {
        const stats = statsById.get(computer.id)
        if (!stats) {
          return []
        }
        const shown = computer.connection === 'connected' ? stats : dropWorkItems(stats)
        return [{ computer, ...shown }]
      }),
    [physicalComputers, statsById]
  )

  return { fleet, refreshFleet, refreshFleetComputer }
}

export function buildAllMachinesOption(
  physicalComputers: readonly QuiboComputerOption[],
  t: Translate
): QuiboComputerOption {
  const primary = physicalComputers.length > 1 ? physicalComputers[1] : physicalComputers[0]
  const anyOnline = physicalComputers.some((c) => c.online)
  const count = physicalComputers.length
  return {
    id: ALL_MACHINES_ID,
    label: t('quibo.shell.computers.allMachines', 'All Machines'),
    subtitle: t('quibo.shell.computers.count', '{{count}} computers', {
      count,
      defaultValue_one: '{{count}} computer'
    }),
    target: primary.target,
    online: anyOnline,
    connection: anyOnline ? 'connected' : 'offline',
    transport: 'network',
    isLocal: false,
    isAllMachines: true,
    address: null
  }
}

export function mergeFleetOrgs(
  orgs: readonly QuiboOrgSummary[],
  fleet: readonly QuiboMachineOverview[]
): QuiboOrgSummary[] {
  const byName = new Map<string, QuiboOrgSummary>()
  for (const org of orgs) {
    byName.set(org.name, org)
  }
  for (const entry of fleet) {
    for (const org of entry.orgs) {
      const known = byName.get(org.name)
      if (!known || (!known.online && org.online)) {
        byName.set(org.name, org)
      }
    }
  }
  return Array.from(byName.values())
}
