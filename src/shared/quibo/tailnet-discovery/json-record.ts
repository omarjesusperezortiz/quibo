/** Narrows parsed JSON to an object without a type assertion; anything else is null. */
export function asJsonRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null
}
