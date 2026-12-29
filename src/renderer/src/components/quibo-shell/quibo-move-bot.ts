import type * as z from 'zod'
import { deleteBot, refreshBotHost } from '@/lib/bot-catalog'
import { botHostTarget } from '@/lib/bot-hosts'
import type { Bot } from '../../../../shared/bot-types'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import {
  QuiboBotMoveStepSchema,
  QuiboPackedBotSchema,
  QuiboUnpackedBotSchema,
  type QuiboPackedBot
} from '../../../../shared/quibo/bot-move'
import { hasRuntimeRpcErrorCode } from '../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'
import { placeQuiboBots, rereadBotOrganisations } from './quibo-bot-organisations'

const TIMEOUT = { timeoutMs: 60_000 }

type Packed = Extract<QuiboPackedBot, { status: 'ready' }>

export type MoveBotResult =
  | {
      status: 'moved'
      left: Packed['left']
      automationsLeft: Packed['automationsLeft']
      /** Its automations came along, but could not be turned on. */
      automationsOff: boolean
    }
  | { status: 'too-big' }
  /** Quibo there cannot move bots yet. */
  | { status: 'needs-update'; where: 'old' | 'new' }
  /** The bot stays where it was. */
  | { status: 'failed'; error: string }

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

class NeedsUpdateError extends Error {}

async function call<T>(
  hostId: ExecutionHostId,
  method: string,
  params: unknown,
  answer: z.ZodType<T>
): Promise<T> {
  try {
    return answer.parse(
      await callRuntimeRpc<unknown>(botHostTarget(hostId), method, params, TIMEOUT)
    )
  } catch (error) {
    throw hasRuntimeRpcErrorCode(error, 'method_not_found') ? new NeedsUpdateError() : error
  }
}

/** The old bot stops before the new one's automations start, so nothing ever runs twice. */
export async function moveQuiboBot(
  bot: Bot,
  hostId: ExecutionHostId,
  orgName: string | null
): Promise<MoveBotResult> {
  let where: 'old' | 'new' = 'old'
  try {
    const packed = await call(bot.hostId, 'quibo.packBot', { botId: bot.id }, QuiboPackedBotSchema)
    if (packed.status !== 'ready') {
      return packed.status === 'too-big' ? packed : { status: 'failed', error: packed.error }
    }
    where = 'new'
    const made = await call(
      hostId,
      'quibo.unpackBot',
      { packed: packed.packed },
      QuiboUnpackedBotSchema
    )
    if (made.status !== 'ready') {
      return { status: 'failed', error: made.error }
    }
    const moved = { id: made.botId, hostId }
    if (orgName) {
      // Not saved shows as a bot without an organisation, which Agents asks about.
      await placeQuiboBots([{ bot: moved, orgName }])
    }
    const stopped = await call(
      bot.hostId,
      'quibo.leaveBot',
      { botId: bot.id, newBotId: made.botId },
      QuiboBotMoveStepSchema
    ).catch((error: unknown) => ({ status: 'unavailable' as const, error: message(error) }))
    if (stopped.status !== 'ready') {
      await deleteBot(moved, { deleteFolder: true })
      return { status: 'failed', error: stopped.error }
    }
    const started = await call(
      hostId,
      'quibo.startMovedBot',
      { automationIds: made.automationIds },
      QuiboBotMoveStepSchema
    ).catch(() => null)
    await Promise.allSettled([
      refreshBotHost(hostId),
      refreshBotHost(bot.hostId),
      rereadBotOrganisations(bot.hostId)
    ])
    return {
      status: 'moved',
      left: packed.left,
      automationsLeft: packed.automationsLeft,
      automationsOff: started?.status !== 'ready'
    }
  } catch (error) {
    return error instanceof NeedsUpdateError
      ? { status: 'needs-update', where }
      : { status: 'failed', error: message(error) }
  }
}
