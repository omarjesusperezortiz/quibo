import { z } from 'zod'
import { QuiboWorkflowStepSchema } from '../../quibo/org-workflows'
import { QUIBO_MAX_WORKFLOW_REQUEST_CHARS } from '../../quibo/workflow-request'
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

/** The steps as they are in the editor, saved or not. */
export const QuiboAskWorkflowChangeParams = lazyZodSchema(() =>
  z.object({
    orgName: z.string().min(1),
    name: z.string().max(200),
    steps: z.array(QuiboWorkflowStepSchema).max(100),
    /** The agents that the organisation's workflows use. */
    roles: z.array(z.string()).max(200),
    request: z.string().trim().min(1).max(QUIBO_MAX_WORKFLOW_REQUEST_CHARS)
  })
)

export type QuiboAskWorkflowChangeArgs = z.infer<typeof QuiboAskWorkflowChangeParams>
export type QuiboSaveWorkflowArgs = z.infer<typeof QuiboSaveWorkflowParams>
export type QuiboSetWorkflowOptionsArgs = z.infer<typeof QuiboSetWorkflowOptionsParams>
