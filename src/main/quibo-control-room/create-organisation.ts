import { access, readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { runProcess } from '@orca/process-host'
import { z } from 'zod'
import type { QuiboCreatedOrganisation } from '../../shared/quibo/create-organisation'
import type { QuiboCreateOrganisationArgs } from '../../shared/rpc-contract/quibo/create-organisation-params'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

const SERVICE_FILE = /^com\.quibo\.engine.*\.plist$/
// Longer than the engine waits for the new one, so that it can still undo what it made.
const CREATE_TIMEOUT_MS = 170_000

const created = lazyZodSchema(() => z.object({ url: z.string(), tokenFile: z.string() }))

type InstalledEngine = { node: string; entryPoint: string; searchPath: string | undefined }

const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false
  )

const unescapeXml = (text: string): string =>
  text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')

function readService(plist: string): InstalledEngine | null {
  const list = /<key>ProgramArguments<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(plist)?.[1] ?? ''
  const [node, entryPoint] = [...list.matchAll(/<string>([\s\S]*?)<\/string>/g)].map(([, text]) =>
    unescapeXml(text)
  )
  const searchPath = /<key>PATH<\/key>\s*<string>([\s\S]*?)<\/string>/.exec(plist)?.[1]
  return node && entryPoint
    ? { node, entryPoint, searchPath: searchPath && unescapeXml(searchPath) }
    : null
}

/** The engine that was installed as a service on this computer; the first one is the main one. */
async function findEngine(home: string): Promise<InstalledEngine | null> {
  const folder = join(home, 'Library', 'LaunchAgents')
  const files = await readdir(folder).catch(() => [])
  for (const file of files.filter((name) => SERVICE_FILE.test(name)).sort()) {
    const service = readService(await readFile(join(folder, file), 'utf8'))
    if (service && (await exists(service.node)) && (await exists(service.entryPoint))) {
      return service
    }
  }
  return null
}

/** Asks the engine on this computer to make another one, with its own database. */
export async function createQuiboOrganisation(
  { name }: QuiboCreateOrganisationArgs,
  home = homedir()
): Promise<QuiboCreatedOrganisation> {
  try {
    const engine = await findEngine(home)
    if (!engine) {
      return { status: 'no-engine' }
    }
    if (!(await exists(join(dirname(engine.entryPoint), 'create-organisation.js')))) {
      return { status: 'needs-update' }
    }
    const { code, stdout, stderr } = await runProcess({
      program: engine.node,
      // One argument, so that a name that starts with a dash is not read as an option.
      args: [engine.entryPoint, 'create-organisation', `--name=${name}`],
      // The new service keeps this PATH, and an app opened from the Dock has a short one.
      env: { ...process.env, ...(engine.searchPath ? { PATH: engine.searchPath } : {}) },
      timeoutMs: CREATE_TIMEOUT_MS
    })
    if (code !== 0) {
      return { status: 'failed', error: stderr.trim().split('\n').at(-1) ?? '' }
    }
    const answer = created.parse(JSON.parse(stdout.trim().split('\n').at(-1) ?? ''))
    return { status: 'created', engineUrl: answer.url, engineTokenFile: answer.tokenFile }
  } catch (error) {
    return { status: 'failed', error: error instanceof Error ? error.message : String(error) }
  }
}
