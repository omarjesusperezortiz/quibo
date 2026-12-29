import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

/** Only the bots that are named change. */
export const QuiboSetBotOrganisationsParams = lazyZodSchema(() =>
  z.object({
    organisations: z.record(z.string().min(1).max(200), z.string().trim().min(1).max(200))
  })
)
export type QuiboSetBotOrganisationsArgs = z.infer<typeof QuiboSetBotOrganisationsParams>
