import type { QuiboBotMoveStep, QuiboPackedBot } from '../../../../../shared/quibo/bot-move'
import {
  QuiboLeaveBotParams,
  QuiboPackBotParams,
  QuiboStartMovedBotParams,
  QuiboUnpackBotParams
} from '../../../../../shared/rpc-contract/quibo/bot-move-params'
import { botHomeFolder } from '../../../../bots/bot-home'
import { readBotToolServers } from '../../../../bots/bot-tools-file'
import { markBotMoved } from '../../../../quibo-control-room/bot-organisations'
import { packBot } from '../../../../quibo-control-room/move-bot/pack-bot'
import { unpackBot } from '../../../../quibo-control-room/move-bot/unpack-bot'
import { defineMethod, type RpcContext } from '../../core'
import { ownerOnly } from '../bots-caller-gates'

function gate(context: RpcContext): void {
  context.runtime.bots.assertEnabled()
  ownerOnly(context, 'Only the owner moves a bot, in Quibo.')
}

const unavailable = (error: unknown) => ({
  status: 'unavailable' as const,
  error: error instanceof Error ? error.message : String(error)
})

const step = (run: () => Promise<unknown>): Promise<QuiboBotMoveStep> =>
  run().then(() => ({ status: 'ready' as const }), unavailable)

/** The four steps that take a bot to another computer; the app calls each on the right one. */
export const QUIBO_BOT_MOVE_METHODS = [
  defineMethod({
    name: 'quibo.packBot',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboPackBotParams,
    handler: async ({ botId }, context): Promise<QuiboPackedBot> => {
      gate(context)
      const bot = context.runtime.bots.list().find(({ id }) => id === botId)
      if (!bot) {
        return unavailable('This bot is gone.')
      }
      try {
        const home = botHomeFolder(bot)
        const hasTools = (await readBotToolServers(home)).length > 0
        const automations = context.runtime.listAutomations()
        return await packBot({ bot, home, automations, hasTools })
      } catch (error) {
        return unavailable(error)
      }
    }
  }),
  defineMethod({
    name: 'quibo.unpackBot',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboUnpackBotParams,
    handler: async ({ packed }, context) => {
      gate(context)
      const { runtime } = context
      return unpackBot(
        {
          bots: runtime.bots,
          homeOf: (bot) => botHomeFolder(bot),
          createAutomation: async (bot, automation) => {
            const { runsIn, resultsTo, letBotReact, agentSetup, ...rest } = automation
            const created = await runtime.createAutomation({
              ...rest,
              agentId: bot.agent,
              bot: { botId: bot.id, runsIn, resultsTo, letBotReact, agentSetup },
              enabled: false
            })
            return created.id
          }
        },
        packed
      )
    }
  }),
  defineMethod({
    name: 'quibo.leaveBot',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboLeaveBotParams,
    handler: async ({ botId, newBotId }, context) => {
      gate(context)
      return step(async () => {
        // A paused bot starts nothing, its automations included.
        await context.runtime.bots.update(botId, { paused: true })
        await markBotMoved(botId, newBotId)
      })
    }
  }),
  defineMethod({
    name: 'quibo.startMovedBot',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboStartMovedBotParams,
    handler: async ({ automationIds }, context) => {
      gate(context)
      return step(async () => {
        for (const id of automationIds) {
          await context.runtime.updateAutomation(id, { enabled: true })
        }
      })
    }
  })
]
