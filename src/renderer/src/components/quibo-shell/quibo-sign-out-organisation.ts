import { QUIBO_FACTORY_PLUGIN_KEY } from '@/components/factory-page/quibo-factory-view'
import {
  planOrganisationSignOut,
  type SavedConnection
} from '../../../../shared/quibo/organisation-sign-out'

/** Why it failed, or null once the connection is gone from this computer. */
export async function signOutOfOrganisation(organisation: SavedConnection): Promise<string | null> {
  const { getSettings, setSetting } = window.api.plugins
  const pluginKey = QUIBO_FACTORY_PLUGIN_KEY
  try {
    // Read again: the list may have changed since the window opened.
    const saved = await getSettings?.({ pluginKey })
    const writes = saved ? planOrganisationSignOut(saved.values, organisation) : null
    if (!writes || !setSetting) {
      return ''
    }
    for (const { key, value } of writes) {
      const result = await setSetting({ pluginKey, key, value })
      if (!result.ok) {
        return result.error
      }
    }
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}
