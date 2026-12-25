import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

/** Whether a repository's cloud sessions report to Quibo. */
export const CloudStatusSetupSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({ status: z.literal('installed') }),
    /** The pull request that adds the hooks waits to be merged. */
    z.object({ status: z.literal('proposed'), pullRequestUrl: z.string() }),
    z.object({ status: z.literal('missing'), repo: z.string(), isPrivate: z.boolean() }),
    /** Quibo only writes hooks into repositories of the signed-in person's own account. */
    z.object({ status: z.literal('not-own') }),
    z.object({ status: z.literal('unavailable') })
  ])
)
export type CloudStatusSetup = z.infer<typeof CloudStatusSetupSchema>
