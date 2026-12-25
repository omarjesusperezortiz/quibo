import type { QuiboMachineHealth } from '../../../../shared/quibo/control-room-types'
import type { QuiboComputerOption, QuiboMachineOverview } from './quibo-shell-types'
import { formatComputerName } from './QuiboTopBar'

/** `health.address` is left out on purpose: it is the engine's host, often another computer. */
export function computerNameAndAddress(
  computer: QuiboComputerOption,
  health: QuiboMachineHealth | null
): { name: string; address: string | null } {
  return {
    name: formatComputerName(health?.hostname || computer.label),
    address: computer.address
  }
}

/** A paired computer's label can be its bare address; lists name the machine instead. */
export function nameByMachine<Tab extends { computerId: string; computerName: string }>(
  tabs: readonly Tab[],
  fleet: readonly QuiboMachineOverview[]
): Tab[] {
  return tabs.map((tab) => {
    const entry = fleet.find(({ computer }) => computer.id === tab.computerId)
    const host = entry?.health?.hostname
    // Another name is an SSH server's, which keeps its own.
    return host && tab.computerName === entry.computer.label
      ? { ...tab, computerName: formatComputerName(host) }
      : tab
  })
}
