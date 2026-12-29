import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const QuiboCreatedOrganisationSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({ status: z.literal('created'), engineUrl: z.string(), engineTokenFile: z.string() }),
    /** No engine runs as a service on this computer, so there is nothing to make one with. */
    z.object({ status: z.literal('no-engine') }),
    z.object({ status: z.literal('needs-update') }),
    z.object({ status: z.literal('failed'), error: z.string() })
  ])
)
export type QuiboCreatedOrganisation = z.infer<typeof QuiboCreatedOrganisationSchema>
