import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

const NEVER_STARTED_AFTER_MS = 2 * 60_000
/** A stop hook can start the agent again right after a Stop. */
const IDLE_AFTER_MS = 15_000
const MAX_TEXT = 200

export const CloudSessionEventSchema = lazyZodSchema(() =>
  z.object({
    event: z.string().max(40),
    /** Milliseconds since 1970, by the cloud computer's clock. */
    at: z.number().int().nonnegative(),
    tool: z.string().max(MAX_TEXT).optional().catch(undefined),
    /** The start of the command, with secrets taken out. */
    command: z.string().max(MAX_TEXT).optional().catch(undefined),
    /** On Stop: something still runs in the background. */
    background: z.boolean().optional().catch(undefined)
  })
)
export type CloudSessionEvent = z.infer<typeof CloudSessionEventSchema>

export const CLOUD_SESSION_STATES = [
  'starting',
  'never-started',
  'running',
  'background',
  'idle',
  'waiting',
  'error'
] as const
export type CloudSessionState = (typeof CLOUD_SESSION_STATES)[number]

export const CloudSessionLiveSchema = lazyZodSchema(() =>
  z.object({
    state: z.enum(CLOUD_SESSION_STATES),
    /** When it got into this state. */
    since: z.number(),
    tool: z.string().optional(),
    command: z.string().optional(),
    /** Newest last. */
    events: z.array(CloudSessionEventSchema)
  })
)
export type CloudSessionLive = z.infer<typeof CloudSessionLiveSchema>

const WORKING = new Set([
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'PermissionDenied'
])

function stateOf(event: CloudSessionEvent, now: number): CloudSessionState | null {
  switch (event.event) {
    case 'SessionStart':
      return 'starting'
    case 'PermissionRequest':
      return 'waiting'
    case 'StopFailure':
      return 'error'
    case 'Stop':
      return event.background ? 'background' : now - event.at < IDLE_AFTER_MS ? 'running' : 'idle'
    default:
      // SubagentStop and Notification say nothing about the session itself.
      return WORKING.has(event.event) ? 'running' : null
  }
}

/** What a session does now, from the events its hooks reported. */
export function cloudSessionLive(
  reported: readonly CloudSessionEvent[],
  launchedAt: number,
  now: number
): CloudSessionLive {
  const events = reported.toSorted((a, b) => a.at - b.at)
  const states = events.flatMap((event) => {
    const state = stateOf(event, now)
    return state ? [{ state, event }] : []
  })
  const last = states.at(-1)
  if (!last) {
    const late = now - launchedAt > NEVER_STARTED_AFTER_MS
    return { state: late ? 'never-started' : 'starting', since: launchedAt, events }
  }
  const before = states.findLastIndex(({ state }) => state !== last.state)
  const { tool, command } = last.event
  return {
    state: last.state,
    since: states[before + 1].event.at,
    ...(tool ? { tool } : {}),
    ...(command ? { command } : {}),
    events
  }
}
