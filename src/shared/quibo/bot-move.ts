import { z } from 'zod'
import { AGENT_CHAT_PERMISSION_MODES } from '../agent-launch/permissions/agent-chat-permission-mode'
import { BotAgentSetupSchema } from '../bots/bot-agent-setup'
import { BOT_AGENTS } from '../bots/bot-agents'
import { BotAvatarColorSchema } from '../bots/bot-avatar-color'
import { BotStoredOutfitSchema } from '../bots/bot-avatar-outfit'
import { BotLaunchSchema } from '../bots/bot-launch'
import { BotNameSchema } from '../bots/bot-record-schemas'
import { SettableBotAvatar } from '../rpc-contract/bot-avatar-params'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

const OWN_FILES = new Set(['SOUL.md', 'MEMORY.md'])
export const BOT_MOVE_FOLDERS = ['memory', 'skills'] as const

/** Only what a bot is and knows, and never a path that leaves its folder. */
export function isMovableBotPath(path: string): boolean {
  const segments = path.split('/')
  return (
    OWN_FILES.has(path) ||
    (segments.length > 1 &&
      BOT_MOVE_FOLDERS.some((folder) => folder === segments[0]) &&
      segments.every(
        (segment) => /^[^\\:\0]+$/.test(segment) && segment !== '.' && segment !== '..'
      ))
  )
}

const BotMoveFileSchema = lazyZodSchema(() =>
  z.object({
    path: z.string().max(1000).refine(isMovableBotPath, 'Not a file that moves with a bot'),
    content: z.string(),
    /** Absent for text. */
    base64: z.literal(true).optional(),
    executable: z.literal(true).optional()
  })
)
export type BotMoveFile = z.infer<typeof BotMoveFileSchema>

const BotMoveAutomationSchema = lazyZodSchema(() =>
  z.object({
    name: z.string().min(1),
    prompt: z.string(),
    rrule: z.string().min(1),
    dtstart: z.number(),
    timezone: z.string().min(1),
    timezoneExplicit: z.boolean().optional(),
    precheck: z.object({ command: z.string(), timeoutSeconds: z.number() }).nullable(),
    missedRunGraceMinutes: z.number(),
    runsIn: z.enum(['new', 'chat']),
    resultsTo: z.enum(['chat', 'none']),
    letBotReact: z.boolean().optional(),
    agentSetup: BotAgentSetupSchema.optional(),
    /** Turned on again once the old bot is paused. */
    enabled: z.boolean()
  })
)
export type BotMoveAutomation = z.infer<typeof BotMoveAutomationSchema>

/** Everything that goes with a bot to another computer of the same owner. */
export const PackedBotSchema = lazyZodSchema(() =>
  z.object({
    name: BotNameSchema,
    agent: z.enum(BOT_AGENTS),
    launch: BotLaunchSchema.optional(),
    permissionMode: z.enum(AGENT_CHAT_PERMISSION_MODES).optional(),
    avatar: SettableBotAvatar.optional(),
    avatarColor: BotAvatarColorSchema.optional(),
    avatarOutfit: BotStoredOutfitSchema.optional(),
    /** Its own picture, as base64. */
    picture: z.string().optional(),
    files: z.array(BotMoveFileSchema).max(5000),
    automations: z.array(BotMoveAutomationSchema).max(500)
  })
)
export type PackedBot = z.infer<typeof PackedBotSchema>

/** What its owner sets up again on the new computer, by hand. */
export const BOT_MOVE_LEFT = [
  'slack',
  'linear',
  'github',
  'discord',
  'telegram',
  'lark',
  'google',
  'tools',
  'skill-projects',
  'project',
  'links'
] as const

export const QuiboPackedBotSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({
      status: z.literal('ready'),
      packed: PackedBotSchema,
      left: z.array(z.enum(BOT_MOVE_LEFT)),
      /** Names of the automations that need something the new computer does not have yet. */
      automationsLeft: z.array(z.string())
    }),
    /** More than one request to the new computer can carry. */
    z.object({ status: z.literal('too-big') }),
    z.object({ status: z.literal('unavailable'), error: z.string() })
  ])
)
export type QuiboPackedBot = z.infer<typeof QuiboPackedBotSchema>

export const QuiboUnpackedBotSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({
      status: z.literal('ready'),
      botId: z.string(),
      /** The automations to turn on once the old bot is paused. */
      automationIds: z.array(z.string())
    }),
    z.object({ status: z.literal('unavailable'), error: z.string() })
  ])
)
export type QuiboUnpackedBot = z.infer<typeof QuiboUnpackedBotSchema>

export const QuiboBotMoveStepSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({ status: z.literal('ready') }),
    z.object({ status: z.literal('unavailable'), error: z.string() })
  ])
)
export type QuiboBotMoveStep = z.infer<typeof QuiboBotMoveStepSchema>
