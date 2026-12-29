import { useMemo, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { botErrorMessage } from '@/components/bots/bot-presentation'
import { useTranslate } from '@/i18n/use-translate'
import {
  openBotHomeTab,
  subscribeToBotCatalog,
  useBotHomeWorkspaces,
  useBots,
  useBotsEnabled
} from '@/lib/bot-catalog'
import {
  readBotHostIds,
  readBotHostListed,
  readBotHostListFailed,
  readBotHostState,
  readHasBot,
  readKnownNoBot,
  readUpdateNeededBotHosts
} from '@/lib/bot-catalog-snapshot'
import { selectExecutionHostDisplayLabel } from '@/runtime/hosts/display/execution-host-display-label'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../shared/bot-types'
import { isBotHome } from '../../../../shared/bots/bot-homes'
import { normalizeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import {
  botKey,
  botPlace,
  movedBots,
  showsIn,
  useQuiboBotOrganisations,
  type QuiboBotPlace
} from './quibo-bot-organisations'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'

const NO_GROUPS: never[] = []

/** Computers whose bots are not known: the read failed, or they are away or too old to answer. */
const readUnreadHosts = (): string =>
  [
    ...readBotHostIds().filter(
      (id) =>
        !readBotHostListed(id) && (readBotHostListFailed(id) || readBotHostState(id) !== 'live')
    ),
    ...readUpdateNeededBotHosts()
  ].join('\n')
const readKnownNone = (): boolean => readBotHostIds().length > 0 && readKnownNoBot()

export type QuiboStandingBot = {
  key: string
  bot: Bot
  /** Null while its folder is not loaded: nothing is known then about what it does. */
  home: FolderWorkspace | null
  place: QuiboBotPlace
  /** The bot it was before it moved to this computer. */
  old: Bot | null
}

/** The selected organisation, and every one that a bot can be in. */
export type QuiboBotScope = { orgName: string | null; orgNames: readonly string[] }

/** Orca's bots on every computer that show in the organisation, and whether that list is complete. */
export function useQuiboStandingBots(
  { orgName, orgNames }: QuiboBotScope,
  onOpened: () => void
): {
  enabled: boolean
  /** Every organisation's, the ones without one first. */
  all: readonly QuiboStandingBot[]
  /** How many have no organisation yet, while there is more than one to choose from. */
  unplacedCount: number
  bots: readonly QuiboStandingBot[]
  knownNone: boolean
  pending: boolean
  /** Names of the computers whose bots could not be read. */
  unreadNames: readonly string[]
  open: (bot: Bot) => void
} {
  const t = useTranslate()
  const enabled = useBotsEnabled()
  const catalog = useBots(enabled)
  const homes = useBotHomeWorkspaces(catalog, NO_GROUPS)
  const knownNone = useSyncExternalStore(subscribeToBotCatalog, readKnownNone)
  const pending = useSyncExternalStore(subscribeToBotCatalog, readHasBot) === null
  const unread = useSyncExternalStore(subscribeToBotCatalog, readUnreadHosts)
  const organisations = useQuiboBotOrganisations(catalog.map(({ hostId }) => hostId))
  const all = useMemo(() => {
    const oldBots = movedBots(catalog, organisations)
    const hidden = new Set(oldBots.values())
    return catalog
      .filter((bot) => !hidden.has(bot))
      .map((bot) => ({
        key: botKey(bot),
        bot,
        home: homes.find((folder) => isBotHome(folder, bot)) ?? null,
        place: botPlace(bot, organisations),
        old: oldBots.get(bot.id) ?? null
      }))
      .sort((a, b) => Number(b.place.kind === 'none') - Number(a.place.kind === 'none'))
  }, [catalog, homes, organisations])
  const bots = all.filter(({ place }) => showsIn(place, orgName, orgNames))
  return {
    enabled,
    all,
    unplacedCount:
      orgNames.length < 2 ? 0 : all.filter(({ place }) => place.kind === 'none').length,
    bots,
    knownNone: knownNone || (all.length > 0 && bots.length === 0),
    pending: pending || all.some(({ place }) => place.kind === 'loading'),
    unreadNames: unread
      .split('\n')
      .flatMap((id) => normalizeExecutionHostId(id) ?? [])
      .map((id) => selectExecutionHostDisplayLabel(useAppStore.getState(), id, { t })),
    open: (bot) => {
      void openBotHomeTab(bot)
        .then((opened) => opened && onOpened())
        .catch((error: unknown) => toast.error(botErrorMessage(error)))
    }
  }
}
