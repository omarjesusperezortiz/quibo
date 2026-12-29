import { useEffect, useSyncExternalStore } from 'react'
import { readBots } from '@/lib/bot-catalog'
import { botHostTarget } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import {
  QuiboBotOrganisationsSchema,
  type QuiboBotOrganisations
} from '../../../../shared/quibo/bot-organisations'
import { hasRuntimeRpcErrorCode } from '../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import type { QuiboSetBotOrganisationsArgs } from '../../../../shared/rpc-contract/quibo/bot-organisation-params'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'

const TIMEOUT = { timeoutMs: 12_000 }

export type QuiboBotRef = Pick<Bot, 'id'> & { hostId: ExecutionHostId }
export const botKey = ({ hostId, id }: QuiboBotRef): string => `${hostId}:${id}`

type ByHost = ReadonlyMap<ExecutionHostId, QuiboBotOrganisations>

// One copy for every screen, so that a choice made on one shows on all.
let byHost: ByHost = new Map()
const listeners = new Set<() => void>()
const reading = new Set<ExecutionHostId>()

function keep(hostId: ExecutionHostId, answer: QuiboBotOrganisations): void {
  byHost = new Map(byHost).set(hostId, answer)
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

async function call(
  hostId: ExecutionHostId,
  ...rest:
    | ['quibo.getBotOrganisations']
    | ['quibo.setBotOrganisations', QuiboSetBotOrganisationsArgs]
): Promise<QuiboBotOrganisations> {
  const [method, params] = rest
  try {
    return QuiboBotOrganisationsSchema.parse(
      await callRuntimeRpc<unknown>(botHostTarget(hostId), method, params, TIMEOUT)
    )
  } catch (error) {
    return hasRuntimeRpcErrorCode(error, 'method_not_found')
      ? { status: 'needs-update' }
      : { status: 'unavailable', error: '' }
  }
}

async function read(hostId: ExecutionHostId): Promise<void> {
  if (reading.has(hostId)) {
    return
  }
  reading.add(hostId)
  keep(hostId, await call(hostId, 'quibo.getBotOrganisations'))
  reading.delete(hostId)
}

/** After a bot of that computer moved away. */
export const rereadBotOrganisations = (hostId: ExecutionHostId): Promise<void> => read(hostId)

/** What each computer with a bot answered. It is read again when a screen that shows bots opens. */
export function useQuiboBotOrganisations(hostIds: readonly ExecutionHostId[]): ByHost {
  const key = [...new Set(hostIds)].sort().join('\n')
  useEffect(() => {
    for (const bot of readBots()) {
      if (key.split('\n').includes(bot.hostId)) {
        void read(bot.hostId)
      }
    }
  }, [key])
  return useSyncExternalStore(subscribe, () => byHost)
}

/** Answers the computers that did not save it. */
export async function placeQuiboBots(
  choices: readonly { bot: QuiboBotRef; orgName: string }[]
): Promise<{ hostId: ExecutionHostId; needsUpdate: boolean }[]> {
  const failed = await Promise.all(
    [...Map.groupBy(choices, ({ bot }) => bot.hostId)].map(async ([hostId, own]) => {
      const organisations = Object.fromEntries(own.map(({ bot, orgName }) => [bot.id, orgName]))
      const answer = await call(hostId, 'quibo.setBotOrganisations', { organisations })
      if (answer.status === 'ready') {
        keep(hostId, answer)
        return []
      }
      return [{ hostId, needsUpdate: answer.status === 'needs-update' }]
    })
  )
  return failed.flat()
}

export type QuiboBotPlace =
  | { kind: 'org'; name: string }
  /** Nobody chose one yet. */
  | { kind: 'none' }
  /** Its computer has not answered yet. */
  | { kind: 'loading' }
  /** Its computer cannot say. */
  | { kind: 'unknown' }

export function botPlace(bot: QuiboBotRef, organisations: ByHost): QuiboBotPlace {
  const answer = organisations.get(bot.hostId)
  if (!answer) {
    return { kind: 'loading' }
  }
  if (answer.status !== 'ready') {
    return { kind: 'unknown' }
  }
  const name = answer.organisations[bot.id]
  return name ? { kind: 'org', name } : { kind: 'none' }
}

/** The bots that went on as another one, by the id they have now; only where that one is known. */
export function movedBots<T extends QuiboBotRef>(
  bots: readonly T[],
  organisations: ByHost
): ReadonlyMap<string, T> {
  const ids = new Set(bots.map(({ id }) => id))
  return new Map(
    bots.flatMap((bot) => {
      const answer = organisations.get(bot.hostId)
      const now = answer?.status === 'ready' ? answer.moved?.[bot.id] : undefined
      return now && ids.has(now) ? [[now, bot]] : []
    })
  )
}

/** A bot is hidden only where it is known to be another organisation's. */
export function showsIn(
  place: QuiboBotPlace,
  orgName: string | null,
  orgNames: readonly string[]
): boolean {
  if (orgName === null || orgNames.length < 2) {
    return true
  }
  return place.kind === 'org'
    ? place.name === orgName || !orgNames.includes(place.name)
    : place.kind !== 'loading'
}
