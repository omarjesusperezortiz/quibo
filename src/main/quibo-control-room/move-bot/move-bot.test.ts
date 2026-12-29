import { chmod, mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Automation } from '../../../shared/automations/automation-definition'
import { BotSchema } from '../../../shared/bot-types'
import { isMovableBotPath, PackedBotSchema } from '../../../shared/quibo/bot-move'
import { packBot } from './pack-bot'
import { unpackBot, type UnpackBotDeps } from './unpack-bot'

const bot = BotSchema.parse({
  id: 'old',
  name: 'Lead',
  hostId: 'local',
  folder: 'lead',
  folderWorkspaceId: 'w',
  agent: 'claude',
  avatar: null,
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: { appId: 'A1', teamId: 'T1' },
  createdAt: 1,
  updatedAt: 1
})
const automation = (id: string, change: Partial<Automation> = {}): Automation => ({
  id,
  name: id,
  prompt: 'Look at the board',
  precheck: null,
  agentId: 'claude',
  bot: { botId: 'old', runsIn: 'new', resultsTo: 'chat' },
  projectId: '',
  executionTargetType: 'local',
  executionTargetId: 'local',
  schedulerOwner: 'local_host_service',
  workspaceMode: 'existing',
  workspaceId: null,
  baseBranch: null,
  reuseSession: false,
  timezone: 'Europe/Madrid',
  rrule: 'FREQ=DAILY;BYHOUR=9',
  dtstart: 1,
  enabled: true,
  nextRunAt: 1,
  missedRunPolicy: 'run_once_within_grace',
  missedRunGraceMinutes: 60,
  createdAt: 1,
  updatedAt: 1,
  ...change
})
const automations = [
  automation('daily'),
  automation('off', { enabled: false }),
  automation('to Slack', { bot: { botId: 'old', runsIn: 'new', resultsTo: { channel: 'C1' } } }),
  automation('of another bot', { bot: { botId: 'x', runsIn: 'new', resultsTo: 'chat' } })
]
const BINARY = Buffer.from([0, 255, 128, 10])

let root: string
let from: string
let to: string
let deps: UnpackBotDeps
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'move-bot-'))
  from = join(root, 'from')
  to = join(root, 'to')
  await mkdir(join(from, 'skills/release/scripts'), { recursive: true })
  await mkdir(join(from, 'memory'))
  await mkdir(join(from, '.orca'))
  await mkdir(to)
  await writeFile(join(from, 'SOUL.md'), 'I am the Lead. ñ')
  await writeFile(join(from, 'bot.json'), '{"id":"old"}')
  await writeFile(join(from, '.orca/bot-tools.json'), 'a secret')
  await writeFile(join(from, 'memory/team.md'), 'Ana reviews')
  await writeFile(join(from, 'skills/release/scripts/go'), BINARY)
  await chmod(join(from, 'skills/release/scripts/go'), 0o755)
  await symlink('/etc', join(from, 'skills/linked'))
  deps = {
    bots: {
      create: vi.fn(async () => ({ ...bot, id: 'new' })),
      delete: vi.fn(async () => ({ deleted: true })),
      endFirstRun: vi.fn(async () => undefined),
      setAvatarImage: vi.fn(async () => bot)
    },
    homeOf: () => to,
    createAutomation: vi.fn(async (_bot, { name }) => `new ${name}`)
  }
})
afterEach(() => rm(root, { recursive: true, force: true }))

const pack = () => packBot({ bot, home: from, automations, hasTools: true })

it('takes what the bot is and knows, and says what stays', async () => {
  const answer = await pack()
  if (answer.status !== 'ready') {
    throw new Error(answer.status)
  }
  expect(answer.left).toEqual(['slack', 'tools', 'links'])
  expect(answer.automationsLeft).toEqual(['to Slack'])
  expect(JSON.stringify(answer)).not.toContain('a secret')

  const packed = PackedBotSchema.parse(JSON.parse(JSON.stringify(answer.packed)))
  expect(await unpackBot(deps, packed)).toEqual({
    status: 'ready',
    botId: 'new',
    automationIds: ['new daily']
  })
  expect(deps.createAutomation).toHaveBeenCalledTimes(2)
  expect(await readFile(join(to, 'SOUL.md'), 'utf8')).toBe('I am the Lead. ñ')
  expect(await readFile(join(to, 'memory/team.md'), 'utf8')).toBe('Ana reviews')
  const script = join(to, 'skills/release/scripts/go')
  expect((await readFile(script)).equals(BINARY)).toBe(true)
  expect((await stat(script)).mode & 0o100).toBe(0o100)
})

it('leaves no half-made bot behind', async () => {
  const answer = await pack()
  if (answer.status !== 'ready') {
    throw new Error(answer.status)
  }
  deps.createAutomation = () => Promise.reject(new Error('no such agent'))
  expect(await unpackBot(deps, answer.packed)).toEqual({
    status: 'unavailable',
    error: 'no such agent'
  })
  expect(deps.bots.delete).toHaveBeenCalledWith({ botId: 'new', deleteFolder: true })
})

it('refuses a bot that is too big, and paths outside its folder', async () => {
  expect(await packBot({ bot, home: from, automations, hasTools: false, maxBytes: 100 })).toEqual({
    status: 'too-big'
  })
  const refused = ['../SOUL.md', 'skills/../../x', '/SOUL.md', 'skills', '.orca/x', 'skills\\..\\x']
  expect(refused.filter(isMovableBotPath)).toEqual([])
})
