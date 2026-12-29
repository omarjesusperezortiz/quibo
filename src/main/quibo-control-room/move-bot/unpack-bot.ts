import { chmod, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Bot } from '../../../shared/bot-types'
import type { BotMoveAutomation, PackedBot, QuiboUnpackedBot } from '../../../shared/quibo/bot-move'
import type { BotController } from '../../bots/bot-controller'

export type UnpackBotDeps = {
  bots: Pick<BotController, 'create' | 'delete' | 'endFirstRun' | 'setAvatarImage'>
  homeOf: (bot: Bot) => string
  /** Turned off, whatever it was; answers its id. */
  createAutomation: (bot: Bot, automation: BotMoveAutomation) => Promise<string>
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** Makes the bot here with its automations off, or nothing at all. */
export async function unpackBot(deps: UnpackBotDeps, packed: PackedBot): Promise<QuiboUnpackedBot> {
  const { files, automations, picture, ...record } = packed
  let bot: Bot | null = null
  try {
    bot = await deps.bots.create(record)
    const home = deps.homeOf(bot)
    for (const { path, content, base64, executable } of files) {
      const target = join(home, ...path.split('/'))
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, content, base64 ? 'base64' : 'utf8')
      if (executable) {
        await chmod(target, 0o755)
      }
    }
    if (picture) {
      await deps.bots.setAvatarImage(bot.id, Buffer.from(picture, 'base64'))
    }
    // It knows who it is already, so its first chat must not ask.
    await deps.bots.endFirstRun(bot.id)
    const automationIds: string[] = []
    for (const automation of automations) {
      const id = await deps.createAutomation(bot, automation)
      if (automation.enabled) {
        automationIds.push(id)
      }
    }
    return { status: 'ready', botId: bot.id, automationIds }
  } catch (error) {
    if (!bot) {
      return { status: 'unavailable', error: message(error) }
    }
    const left = await deps.bots.delete({ botId: bot.id, deleteFolder: true }).then(
      () => '',
      (cleanup: unknown) => ` A half-made “${packed.name}” stays there: ${message(cleanup)}`
    )
    return { status: 'unavailable', error: `${message(error)}${left}` }
  }
}
