import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** The organisation's name of each bot on one computer, by the bot's id. */
export const QuiboBotOrganisationsSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({
      status: z.literal('ready'),
      organisations: z.record(z.string(), z.string())
    }),
    /** Quibo on that computer cannot keep them yet. */
    z.object({ status: z.literal('needs-update') }),
    z.object({ status: z.literal('unavailable'), error: z.string() })
  ])
)
export type QuiboBotOrganisations = z.infer<typeof QuiboBotOrganisationsSchema>
