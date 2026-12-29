import { z } from 'zod'
import { PackedBotSchema } from '../../quibo/bot-move'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

const id = () => z.string().min(1).max(200)

export const QuiboPackBotParams = lazyZodSchema(() => z.object({ botId: id() }))
export type QuiboPackBotArgs = z.infer<typeof QuiboPackBotParams>

export const QuiboUnpackBotParams = lazyZodSchema(() => z.object({ packed: PackedBotSchema }))
export type QuiboUnpackBotArgs = z.infer<typeof QuiboUnpackBotParams>

/** On the old computer: the bot there stops, and is remembered as the one that went on elsewhere. */
export const QuiboLeaveBotParams = lazyZodSchema(() => z.object({ botId: id(), newBotId: id() }))
export type QuiboLeaveBotArgs = z.infer<typeof QuiboLeaveBotParams>

/** On the new computer, once the old bot has stopped. */
export const QuiboStartMovedBotParams = lazyZodSchema(() =>
  z.object({ automationIds: z.array(id()).max(500) })
)
export type QuiboStartMovedBotArgs = z.infer<typeof QuiboStartMovedBotParams>
