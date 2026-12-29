import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** An agent session the engine recorded when it finished. */
export const QuiboAgentSessionSchema = lazyZodSchema(() =>
  z.object({
    id: z.string(),
    ticketId: z.string(),
    ticketNumber: z.number(),
    ticketTitle: z.string(),
    machineName: z.string(),
    // A newer engine may name a kind this version does not know.
    machineKind: z.enum(['computer', 'cloud']).nullable().catch(null),
    step: z.string(),
    agent: z.string(),
    /** The agent's own id for it, which names its transcript. */
    agentSessionId: z.string().nullable(),
    models: z.array(z.string()),
    startedAt: z.string().nullable(),
    endedAt: z.string()
  })
)

export const QuiboAgentSessionsSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    /** Newest first. */
    z.object({ status: z.literal('ready'), sessions: z.array(QuiboAgentSessionSchema) }),
    /** The computer or its engine does not have this call yet. */
    z.object({ status: z.literal('needs-update') }),
    z.object({ status: z.literal('unavailable') })
  ])
)

export type QuiboAgentSession = z.infer<typeof QuiboAgentSessionSchema>
export type QuiboAgentSessions = z.infer<typeof QuiboAgentSessionsSchema>
