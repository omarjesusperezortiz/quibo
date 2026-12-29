import { join } from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import type { QuiboBotOrganisations } from '../../shared/quibo/bot-organisations'
import type { QuiboSetBotOrganisationsArgs } from '../../shared/rpc-contract/quibo/bot-organisation-params'
import { changeBotRecord, readBotRecord } from './bot-record-file'

export type BotRecordFiles = { organisations: string; moved: string }

const defaultFiles = (): BotRecordFiles => {
  const folder = getAppEnvironment().getPath('userData')
  return {
    organisations: join(folder, 'quibo-bot-organisations.json'),
    moved: join(folder, 'quibo-moved-bots.json')
  }
}

const unavailable = (error: unknown): QuiboBotOrganisations => ({
  status: 'unavailable',
  error: error instanceof Error ? error.message : String(error)
})

export async function getQuiboBotOrganisations(
  files = defaultFiles()
): Promise<QuiboBotOrganisations> {
  try {
    const [organisations, moved] = await Promise.all([
      readBotRecord(files.organisations),
      readBotRecord(files.moved)
    ])
    return { status: 'ready', organisations, moved }
  } catch (error) {
    return unavailable(error)
  }
}

export async function setQuiboBotOrganisations(
  { organisations }: QuiboSetBotOrganisationsArgs,
  files = defaultFiles()
): Promise<QuiboBotOrganisations> {
  try {
    await changeBotRecord(files.organisations, organisations)
  } catch (error) {
    return unavailable(error)
  }
  return getQuiboBotOrganisations(files)
}

/** Remembers that a bot of this computer goes on as another one, on another computer. */
export const markBotMoved = (
  botId: string,
  newBotId: string,
  files = defaultFiles()
): Promise<unknown> => changeBotRecord(files.moved, { [botId]: newBotId })
