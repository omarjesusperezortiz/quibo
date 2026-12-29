import type { QuiboCreatedOrganisation } from '../../shared/quibo/create-organisation'
import {
  saveOrganisationEntry,
  type OrganisationDraft
} from '../../shared/quibo/organisation-entries'
import type { QuiboCreateOrganisationArgs } from '../../shared/rpc-contract/quibo/create-organisation-params'
import {
  ensurePluginRuntimeForRpc,
  getPluginServiceForRpc
} from '../runtime/rpc/methods/plugins/plugin-rpc-slots'
import { createQuiboOrganisation } from './create-organisation'

const FACTORY = 'quibo.quibo-factory'
// An address and a file that no organisation has, so that only the name can be the problem.
const NOT_MADE_YET = { engineUrl: 'http://new-organisation.invalid', engineTokenFile: '~/new' }

/** This computer's saved organisations, as its own Settings edits them. */
export type OrganisationList = {
  /** Null where they cannot be read. */
  read: () => Record<string, unknown> | null
  write: (organisations: string) => boolean
}

export async function savedOrganisations(): Promise<OrganisationList | null> {
  await ensurePluginRuntimeForRpc()
  const service = getPluginServiceForRpc()
  if (!service) {
    return null
  }
  await service.whenReady()
  // Imported here, so that starting the app does not load the plugin system.
  const { readPluginDeclaredSettings, writePluginDeclaredSetting } =
    await import('../plugins/storage/plugin-declared-settings')
  const host = {
    findValidPlugin: (key: string) => service.findValidPlugin(key),
    userDataPath: service.options.userDataPath,
    dataChanged: (plugin: string, key: string) =>
      service.panelBridge.dataChanged(plugin, 'settings', key)
  }
  return {
    read: () => readPluginDeclaredSettings(host, FACTORY)?.values ?? null,
    write: (organisations) =>
      writePluginDeclaredSetting(host, FACTORY, 'organisations', organisations).ok
  }
}

function entryFor(list: OrganisationList | null, draft: OrganisationDraft) {
  const values = list?.read()
  return values
    ? saveOrganisationEntry(
        { organisations: values.organisations, engineUrl: values.engineUrl },
        draft
      )
    : { problem: 'unavailable' as const }
}

/**
 * Makes an organisation on this computer and keeps it in its list, so that every computer that is
 * connected to this one sees it. Its token stays here.
 */
export async function createAndSaveOrganisation(
  { name }: QuiboCreateOrganisationArgs,
  list: OrganisationList | null,
  create = createQuiboOrganisation
): Promise<QuiboCreatedOrganisation> {
  const checked = entryFor(list, { name, ...NOT_MADE_YET })
  if ('problem' in checked) {
    const { problem } = checked
    const known =
      problem === 'name-missing' || problem === 'name-taken' || problem === 'list-unreadable'
    return { status: 'refused', problem: known ? problem : 'unavailable' }
  }
  const made = await create({ name })
  if (made.status !== 'created') {
    return made
  }
  // Read again: making it takes a while, and the list may have changed.
  const { engineUrl, engineTokenFile } = made
  const next = entryFor(list, { name, engineUrl, engineTokenFile })
  return 'value' in next && list?.write(next.value) ? { status: 'saved' } : made
}
