/** Workflows name steps like `approve-spec`; a name someone wrote out stays as it is. */
export function stepName(name: string): string {
  const words = /^[a-z0-9-]+$/.test(name) ? name.replaceAll('-', ' ') : name
  return words.charAt(0).toUpperCase() + words.slice(1)
}
