import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** Loose: what a newer engine keeps on a step must survive an edit here. */
export const QuiboWorkflowStepSchema = lazyZodSchema(() =>
  z.looseObject({
    name: z.string(),
    // A step without a kind is an agent's.
    kind: z.string().optional(),
    needsApproval: z.boolean().optional(),
    role: z.string().optional(),
    /** The prompt of the role. */
    instructions: z.string().optional(),
    /** The agents beside `role`, and whether they all work at the same time. */
    team: z.array(z.object({ role: z.string(), instructions: z.string().optional() })).optional(),
    together: z.boolean().optional(),
    // The earlier step a rejected or failed one goes back to.
    returnsTo: z.string().optional(),
    verdict: z.boolean().optional(),
    passesOn: z.string().optional(),
    /** What a decision looks at, and the names of its two ways; the first goes to the next step. */
    decides: z.string().optional(),
    ways: z.tuple([z.string(), z.string()]).optional(),
    // The later step it goes on to, null for the end. On a decision, where its second way leads.
    goesTo: z.string().nullable().optional(),
    // 'claude-cloud' for a Claude cloud session, else this computer.
    runsOn: z.string().optional()
  })
)

export const QuiboOrgWorkflowSchema = lazyZodSchema(() =>
  z.object({
    name: z.string(),
    disabled: z.boolean().optional(),
    steps: z.array(QuiboWorkflowStepSchema),
    /** Whether its new tickets start by themselves; null follows the organisation's Auto-start. */
    autoStart: z.boolean().nullable().optional(),
    /** Its steps come from Quibo and not from a file. Missing on an engine that cannot tell. */
    editedHere: z.boolean().optional()
  })
)

export const QuiboOrgWorkflowsSchema = lazyZodSchema(() => z.array(QuiboOrgWorkflowSchema))

/** What came of a change to a workflow. */
export const QuiboWorkflowChangeSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({ status: z.literal('saved'), workflow: QuiboOrgWorkflowSchema }),
    /** A new workflow has the name of one that exists. */
    z.object({ status: z.literal('name-taken') }),
    /** Someone, or its file, changed the steps since the edit began. */
    z.object({ status: z.literal('changed-elsewhere') }),
    /** The engine or the computer cannot do this yet. */
    z.object({ status: z.literal('needs-update'), part: z.enum(['engine', 'computer']) }),
    z.object({ status: z.literal('unavailable'), error: z.string() })
  ])
)

export type QuiboOrgWorkflow = z.infer<typeof QuiboOrgWorkflowSchema>
export type QuiboWorkflowChange = z.infer<typeof QuiboWorkflowChangeSchema>
