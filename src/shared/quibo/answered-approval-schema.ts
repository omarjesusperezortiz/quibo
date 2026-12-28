import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** An approval a person gave or refused. */
export const QuiboAnsweredApprovalSchema = lazyZodSchema(() =>
  z.object({
    id: z.string(),
    ticketId: z.string(),
    cardId: z.string(),
    ticketTitle: z.string(),
    step: z.string().nullable(),
    decision: z.enum(['approved', 'rejected']),
    note: z.string().nullable(),
    /** Null when the engine is too old to say. */
    decidedAt: z.string().nullable()
  })
)
