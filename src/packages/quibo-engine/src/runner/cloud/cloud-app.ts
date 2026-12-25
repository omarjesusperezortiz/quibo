import { z } from 'zod'
import { createLocalSocketOrcaTransport } from '../../orca-adapter/local-socket-transport'
import { ORCA_RPC_METHODS, type OrcaRpcMethod } from '../../orca-adapter/types'

// The app waits up to a minute for Claude's answer.
const TIMEOUT_MS = 90_000

const setup = z.object({ status: z.string() })
const session = z.object({
  id: z.string().regex(/^session_[A-Za-z0-9]{8,64}$/),
  branch: z.string().nullable(),
  /** Null when it does not report what it is doing. */
  live: z
    .object({
      state: z.string(),
      since: z.number(),
      tool: z.string().optional(),
      command: z.string().optional()
    })
    .nullish()
})

export type CloudRun = z.infer<typeof session>

/** The Quibo app on this computer, which launches cloud sessions and knows what they do. */
export type CloudApp = {
  /** 'installed' once the repository's sessions report to Quibo. */
  setup: (projectPath: string) => Promise<string>
  launch: (session: {
    projectPath: string
    prompt: string
    model: string
    ticket: string
    /** The app knows by it which organisation this is. */
    enginePort: number
    title: string
    runId: string
  }) => Promise<void>
  /** The newest session of a run, so one a person launched again is followed; null without one. */
  run: (runId: string) => Promise<CloudRun | null>
}

export function connectCloudApp(userDataPath: string): CloudApp {
  const transport = createLocalSocketOrcaTransport({
    userDataPathForProfile: () => userDataPath,
    timeoutMs: TIMEOUT_MS
  })
  const call = (method: OrcaRpcMethod, params: Record<string, unknown>) =>
    transport.call({ profileId: 'local', method, params })
  return {
    setup: async (projectPath) =>
      setup.parse(await call(ORCA_RPC_METHODS.cloudSetup, { projectPath })).status,
    launch: async (params) => {
      await call(ORCA_RPC_METHODS.launchCloudSession, params)
    },
    run: async (runId) => session.nullable().parse(await call(ORCA_RPC_METHODS.cloudRun, { runId }))
  }
}
