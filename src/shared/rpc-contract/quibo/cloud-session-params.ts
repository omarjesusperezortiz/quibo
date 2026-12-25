import { z } from 'zod'
import { isCloudSessionId } from '../../quibo/cloud-session'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

const id = () => z.string().refine(isCloudSessionId)

export const QuiboLaunchCloudSessionParams = lazyZodSchema(() =>
  z.object({
    projectPath: z.string().min(1),
    prompt: z.string().trim().min(1).max(60_000),
    /** An alias or a full model id; it goes into a command line. */
    model: z.string().regex(/^[a-z][a-z0-9.-]{0,60}$/),
    ticket: z.string().max(200).nullish(),
    org: z.string().max(200).optional(),
    /** An engine on this computer knows its port, not what the organisation is called here. */
    enginePort: z.number().int().positive().optional(),
    title: z.string().max(200).optional(),
    /** The engine's run that waits for it. */
    runId: z.string().max(200).optional()
  })
)
export type QuiboLaunchCloudSessionArgs = z.infer<typeof QuiboLaunchCloudSessionParams>

export const QuiboCloudSessionIdParams = lazyZodSchema(() => z.object({ id: id() }))
export const QuiboMessageCloudSessionParams = lazyZodSchema(() =>
  z.object({ id: id(), message: z.string().trim().min(1).max(20_000) })
)
export const QuiboCloudRunParams = lazyZodSchema(() =>
  z.object({ runId: z.string().min(1).max(200) })
)
export const QuiboCloudProjectParams = lazyZodSchema(() =>
  z.object({ projectPath: z.string().min(1) })
)
