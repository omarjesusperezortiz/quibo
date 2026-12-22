import type { PluginJsonValue } from '../plugins/workers/plugin-host-api'

type SavedValues = Readonly<Record<string, PluginJsonValue | undefined>>
type SignOutWrite = { key: string; value: PluginJsonValue }
export type SavedConnection = { name: string; engineUrl: string }

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

function hostOf(url: string): string {
  try {
    return new URL(url).host || url
  } catch {
    return url
  }
}

/** Null when the saved list cannot be read, so it is never overwritten. */
function readEntries(saved: PluginJsonValue | undefined): PluginJsonValue[] | null {
  if (typeof saved !== 'string') {
    return Array.isArray(saved) ? saved : saved === undefined || saved === null ? [] : null
  }
  if (!saved.trim()) {
    return []
  }
  try {
    const parsed: PluginJsonValue = JSON.parse(saved)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function readConnection(entry: PluginJsonValue): SavedConnection | null {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    return null
  }
  const engineUrl = text(entry.engineUrl)
  return engineUrl ? { name: text(entry.name) || hostOf(engineUrl), engineUrl } : null
}

/**
 * The settings to write so this computer forgets one organisation, or null when it has none saved
 * for it. Only connections change: token files are the user's own and other entries may share them.
 */
export function planOrganisationSignOut(
  values: SavedValues,
  organisation: SavedConnection
): SignOutWrite[] | null {
  const entries = readEntries(values.organisations)
  if (!entries) {
    return null
  }
  const kept = entries.filter((entry) => {
    const saved = readConnection(entry)
    return saved?.name !== organisation.name || saved.engineUrl !== organisation.engineUrl
  })
  const removesEntry = kept.length < entries.length
  // The single-engine fields bring their organisation back unless a saved entry has the same address.
  const isSingle = text(values.engineUrl) === organisation.engineUrl
  const stillSaved = kept.some(
    (entry) => readConnection(entry)?.engineUrl === organisation.engineUrl
  )
  const clearsSingle = isSingle && !stillSaved
  if (!removesEntry && !clearsSingle) {
    return null
  }
  return [
    ...(clearsSingle
      ? [
          { key: 'engineUrl', value: null },
          { key: 'engineTokenFile', value: null }
        ]
      : []),
    ...(removesEntry
      ? [{ key: 'organisations', value: kept.length ? JSON.stringify(kept, null, 2) : null }]
      : [])
  ]
}
