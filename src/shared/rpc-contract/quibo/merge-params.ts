import { z } from 'zod'
import { QUIBO_MERGE_METHODS } from '../../quibo/pull-request-merge'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

const prUrl = () => z.string().min(1).max(500)

export const QuiboGetMergeStateParams = lazyZodSchema(() => z.object({ prUrl: prUrl() }))
/** 'now' merges, 'ready' lets GitHub merge once its rules are met, and 'ask' takes that back. */
export const QuiboMergePullRequestParams = lazyZodSchema(() =>
  z.object({
    prUrl: prUrl(),
    headOid: z.string().regex(/^[0-9a-f]{40,64}$/),
    method: z.enum(QUIBO_MERGE_METHODS),
    when: z.enum(['now', 'ready', 'ask'])
  })
)
export type QuiboGetMergeStateArgs = z.infer<typeof QuiboGetMergeStateParams>
export type QuiboMergePullRequestArgs = z.infer<typeof QuiboMergePullRequestParams>
