/**
 * The dispatcher's run cap that the machine `machineId` last reported, read from `machines.list()`.
 * Null when the engine predates the field, the machine never reported it, or the value is malformed.
 */
export function dispatcherCap(
  machines: unknown,
  machineId: string | null | undefined
): number | null {
  if (!machineId || !Array.isArray(machines)) {
    return null
  }
  const machine: unknown = machines.find(
    (entry: unknown) =>
      typeof entry === 'object' && entry !== null && 'id' in entry && entry.id === machineId
  )
  const cap =
    typeof machine === 'object' && machine !== null && 'maxConcurrent' in machine
      ? machine.maxConcurrent
      : null
  return typeof cap === 'number' && Number.isInteger(cap) && cap > 0 ? cap : null
}
