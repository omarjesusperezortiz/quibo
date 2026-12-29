import { z } from 'zod'
import { QuiboWorkflowStepSchema } from '../../quibo/org-workflows'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const QuiboSaveWorkflowParams = lazyZodSchema(() =>
  z.object({
    orgName: z.string().min(1),
    name: z.string().trim().min(1).max(200),
    steps: z.array(QuiboWorkflowStepSchema).min(1).max(100),
    /** The steps the edit started from, null for a new workflow. */
    base: z.array(QuiboWorkflowStepSchema).nullable()
  })
)

/** Only what is named changes. */
export const QuiboSetWorkflowOptionsParams = lazyZodSchema(() =>
  z.object({
    orgName: z.string().min(1),
    name: z.string().min(1),
    autoStart: z.boolean().optional(),
    disabled: z.boolean().optional(),
    /** False lets the workflow file change it again. */
    editedHere: z.literal(false).optional()
  })
)

export type QuiboSaveWorkflowArgs = z.infer<typeof QuiboSaveWorkflowParams>
export type QuiboSetWorkflowOptionsArgs = z.infer<typeof QuiboSetWorkflowOptionsParams>
