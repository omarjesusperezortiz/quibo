import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** What a person answered an agent's question. */
export const QuiboTicketAnswerSchema = lazyZodSchema(() =>
  z.object({
    id: z.string(),
    ticketId: z.string(),
    ticketNumber: z.number(),
    ticketTitle: z.string(),
    /** Null when the ticket did not say. */
    question: z.string().nullable(),
    answer: z.string(),
    answeredAt: z.string()
  })
)

export const QuiboTicketAnswersSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    /** Newest first. */
    z.object({ status: z.literal('ready'), answers: z.array(QuiboTicketAnswerSchema) }),
    /** The computer or its engine does not have this call yet. */
    z.object({ status: z.literal('needs-update') }),
    z.object({ status: z.literal('unavailable') })
  ])
)

export type QuiboTicketAnswer = z.infer<typeof QuiboTicketAnswerSchema>
export type QuiboTicketAnswers = z.infer<typeof QuiboTicketAnswersSchema>
