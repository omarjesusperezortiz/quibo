import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const QUIBO_MERGE_METHODS = ['merge', 'squash', 'rebase'] as const
export type QuiboMergeMethod = (typeof QUIBO_MERGE_METHODS)[number]

/** What GitHub says about merging one pull request, read just now. */
export const QuiboMergeStateSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({
      status: z.literal('ready'),
      title: z.string(),
      base: z.string(),
      /** The commit a merge is about: with a newer one, GitHub refuses. */
      headOid: z.string(),
      state: z.enum(['open', 'draft', 'merged', 'closed']),
      /** 'warns' when it can be merged although a check failed or still runs. */
      now: z.enum(['yes', 'warns', 'no']),
      conflicts: z.boolean(),
      checks: z.enum(['passing', 'failing', 'pending']).nullable(),
      review: z.enum(['approved', 'changes', 'required']).nullable(),
      methods: z.array(z.enum(QUIBO_MERGE_METHODS)),
      /** GitHub merges it by itself once its rules are met. */
      whenReady: z.boolean(),
      /** The repository lets GitHub do that, and something still holds this one. */
      canWait: z.boolean(),
      /** This GitHub login may merge here. */
      mayMerge: z.boolean()
    }),
    z.object({ status: z.literal('needs-update') }),
    z.object({ status: z.literal('unavailable'), error: z.string() })
  ])
)
export type QuiboMergeState = z.infer<typeof QuiboMergeStateSchema>

export const QuiboMergeResultSchema = lazyZodSchema(() =>
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true) }),
    z.object({ ok: z.literal(false), error: z.string() })
  ])
)
export type QuiboMergeResult = z.infer<typeof QuiboMergeResultSchema>
