import { lstat, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import type { Automation } from '../../../shared/automations/automation-definition'
import { BOT_AVATAR_FILE, isUploadAvatar } from '../../../shared/bot-avatar'
import {
  botDiscordServers,
  botLarkApps,
  botLinearWorkspaces,
  botSlackApps,
  botTelegramBots,
  type Bot
} from '../../../shared/bot-types'
import {
  BOT_MOVE_FOLDERS,
  isMovableBotPath,
  type BotMoveAutomation,
  type BotMoveFile,
  type PackedBot,
  type QuiboPackedBot
} from '../../../shared/quibo/bot-move'
import {
  REMOTE_RUNTIME_MAX_INBOUND_REQUEST_JSON_BYTES,
  REMOTE_RUNTIME_REQUEST_ENVELOPE_RESERVE_BYTES
} from '../../../shared/remote-runtime/remote-runtime-memory-limits'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import { botToolsPath } from '../../bots/bot-tools-path'

/** The new computer refuses a larger request. */
const MAX_BYTES =
  REMOTE_RUNTIME_MAX_INBOUND_REQUEST_JSON_BYTES - 2 * REMOTE_RUNTIME_REQUEST_ENVELOPE_RESERVE_BYTES

const at = (home: string, path: string): string => join(home, ...path.split('/'))

async function packFile(home: string, path: string): Promise<{ file: BotMoveFile; size: number }> {
  const [data, { mode }] = await Promise.all([readFile(at(home, path)), lstat(at(home, path))])
  const text = data.toString('utf8')
  const isText = Buffer.from(text, 'utf8').equals(data)
  return {
    file: {
      path,
      content: isText ? text : data.toString('base64'),
      ...(isText ? {} : { base64: true }),
      ...(mode & 0o100 ? { executable: true } : {})
    },
    size: data.length
  }
}

type Found = { files: string[]; links: number }

/** A link can point at anything on this computer, so it stays here. */
async function findFiles(home: string, path: string, found: Found): Promise<void> {
  const entry = await lstat(at(home, path)).catch(() => null)
  if (!entry) {
    return
  }
  if (entry.isDirectory()) {
    for (const name of (await readdir(at(home, path))).sort()) {
      if (name !== '.DS_Store') {
        await findFiles(home, `${path}/${name}`, found)
      }
    }
  } else if (entry.isFile() && isMovableBotPath(path)) {
    found.files.push(path)
  } else {
    found.links += 1
  }
}

function packAutomation(automation: Automation): BotMoveAutomation | null {
  const { bot, name, prompt, rrule, dtstart, timezone, timezoneExplicit, precheck } = automation
  // An event, a teammate, an old chat or an account is not on the new computer.
  if (
    !bot ||
    automation.on?.length ||
    bot.home ||
    bot.chat ||
    (bot.resultsTo !== 'chat' && bot.resultsTo !== 'none')
  ) {
    return null
  }
  return {
    name,
    prompt,
    rrule,
    dtstart,
    timezone,
    timezoneExplicit,
    precheck,
    missedRunGraceMinutes: automation.missedRunGraceMinutes,
    runsIn: bot.runsIn,
    resultsTo: bot.resultsTo,
    letBotReact: bot.letBotReact,
    agentSetup: bot.agentSetup,
    enabled: automation.enabled
  }
}

const ToolsFile = lazyZodSchema(() => z.object({ servers: z.array(z.unknown()) }))

/** A tools file that cannot be read counts, so the owner is told to look at them. */
export async function hasOwnTools(home: string): Promise<boolean> {
  const text = await readFile(botToolsPath(home), 'utf8').catch(() => null)
  if (text === null) {
    return false
  }
  try {
    return ToolsFile.parse(JSON.parse(text)).servers.length > 0
  } catch {
    return true
  }
}

type Left = Extract<QuiboPackedBot, { status: 'ready' }>['left']

function whatStays(bot: Bot, links: number, hasTools: boolean): Left {
  const parts: [boolean, Left[number]][] = [
    [botSlackApps(bot).length > 0, 'slack'],
    [botLinearWorkspaces(bot).length > 0, 'linear'],
    [bot.github !== null, 'github'],
    [botDiscordServers(bot).length > 0, 'discord'],
    [botTelegramBots(bot).length > 0, 'telegram'],
    [botLarkApps(bot).length > 0, 'lark'],
    [bot.google === true, 'google'],
    [hasTools || bot.hostMcpServers === true, 'tools'],
    [Boolean(bot.skillProjects?.length), 'skill-projects'],
    [Boolean(bot.projectId), 'project'],
    [links > 0, 'links']
  ]
  return parts.flatMap(([stays, part]) => (stays ? [part] : []))
}

/** Reads what goes with the bot. Nothing changes on this computer. */
export async function packBot({
  bot,
  home,
  automations,
  hasTools,
  maxBytes = MAX_BYTES
}: {
  bot: Bot
  home: string
  automations: readonly Automation[]
  hasTools: boolean
  maxBytes?: number
}): Promise<QuiboPackedBot> {
  const found: Found = { files: [], links: 0 }
  for (const path of ['SOUL.md', 'MEMORY.md', ...BOT_MOVE_FOLDERS]) {
    await findFiles(home, path, found)
  }
  const files: BotMoveFile[] = []
  let read = 0
  for (const path of found.files) {
    const { file, size } = await packFile(home, path)
    files.push(file)
    read += size
    // Too much already, so the rest need not be read into memory.
    if (read > maxBytes) {
      return { status: 'too-big' }
    }
  }
  const picture = isUploadAvatar(bot.avatar)
    ? await readFile(join(home, BOT_AVATAR_FILE)).catch(() => null)
    : null
  // A wait is about something in one of the old chats.
  const own = automations.filter((entry) => entry.bot?.botId === bot.id && !entry.once)
  const packed: PackedBot = {
    name: bot.name,
    agent: bot.agent,
    launch: bot.launch,
    permissionMode: bot.permissionMode,
    ...(bot.avatar && !isUploadAvatar(bot.avatar) ? { avatar: bot.avatar } : {}),
    ...(bot.avatarColor ? { avatarColor: bot.avatarColor } : {}),
    ...(bot.avatarOutfit ? { avatarOutfit: bot.avatarOutfit } : {}),
    ...(picture ? { picture: picture.toString('base64') } : {}),
    files,
    automations: own.flatMap((entry) => packAutomation(entry) ?? [])
  }
  if (Buffer.byteLength(JSON.stringify(packed)) > maxBytes) {
    return { status: 'too-big' }
  }
  return {
    status: 'ready',
    packed,
    left: whatStays(bot, found.links, hasTools),
    automationsLeft: own.filter((entry) => !packAutomation(entry)).map(({ name }) => name)
  }
}
