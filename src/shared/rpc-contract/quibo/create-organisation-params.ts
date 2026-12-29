import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const QuiboCreateOrganisationParams = lazyZodSchema(() =>
  z.object({ name: z.string().trim().min(1).max(100) })
)
export type QuiboCreateOrganisationArgs = z.infer<typeof QuiboCreateOrganisationParams>
