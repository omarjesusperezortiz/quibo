import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const QuiboCreatedOrganisationSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    /** Made, and kept in the list of organisations of the computer it runs on. */
    z.object({ status: z.literal('saved') }),
    /** Made, but that computer did not keep how to reach it. */
    z.object({ status: z.literal('created'), engineUrl: z.string(), engineTokenFile: z.string() }),
    /** Nothing was made. */
    z.object({
      status: z.literal('refused'),
      problem: z.enum(['name-missing', 'name-taken', 'list-unreadable', 'unavailable'])
    }),
    /** No engine runs as a service on this computer, so there is nothing to make one with. */
    z.object({ status: z.literal('no-engine') }),
    z.object({ status: z.literal('needs-update') }),
    z.object({ status: z.literal('failed'), error: z.string() })
  ])
)
export type QuiboCreatedOrganisation = z.infer<typeof QuiboCreatedOrganisationSchema>
