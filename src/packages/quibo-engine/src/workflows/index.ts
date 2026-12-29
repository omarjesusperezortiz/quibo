import { z } from 'zod'
import {
  DECIDES,
  EngineError,
  STEP_KINDS,
  type Actor,
  type EngineContext,
  type Id,
  type Queryable,
  type RunnerRule,
  type Workflow,
  type WorkflowService
} from '../contracts'
import { sharedPersonStep, stepProblem } from './step-problem'
import { decideEligibility, DEFAULT_RULE, type RunnerCandidate } from './rules'

const runnerRuleSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('local-only') }),
  z.strictObject({ kind: z.literal('cloud-only') }),
  z.strictObject({ kind: z.literal('any') }),
  z.strictObject({ kind: z.literal('machine'), machineId: z.string().min(1) })
])

export { sharedPersonStep, stepProblem }

const nameSchema = z.string().trim().min(1)
const waySchema = nameSchema.max(40)

export const reviewerSchema = z.strictObject({
  login: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]*(?:\[bot\])?$/, 'The name of a GitHub bot'),
  ask: z.string().trim().min(1).max(500),
  waitMinutes: z.number().int().positive().max(1440).optional()
})

/** An alias or a full model id; the app puts it in a command line. */
export const cloudModelSchema = z.string().regex(/^[a-z][a-z0-9.-]{0,60}$/, 'The name of a model')

const stepSchema = z
  .strictObject({
    name: nameSchema,
    needsApproval: z.boolean(),
    kind: z.enum(STEP_KINDS).optional(),
    role: nameSchema.optional(),
    instructions: z.string().optional(),
    team: z
      .array(z.strictObject({ role: nameSchema, instructions: z.string().optional() }))
      .min(1)
      .max(5)
      .optional(),
    together: z.literal(true).optional(),
    returnsTo: nameSchema.optional(),
    verdict: z.literal(true).optional(),
    passesOn: z.literal('merge').optional(),
    requires: z.literal('merge').optional(),
    reviewer: reviewerSchema.optional(),
    runsOn: z.literal('claude-cloud').optional(),
    model: cloudModelSchema.optional(),
    decides: z.enum(DECIDES).optional(),
    ways: z.tuple([waySchema, waySchema]).optional(),
    goesTo: nameSchema.nullable().optional()
  })
  .refine((step) => step.kind !== 'person' || !step.role || step.role === 'owner', {
    message: 'A person step is decided by the owner'
  })
  .transform((step) => (step.kind === 'person' ? { ...step, needsApproval: true } : step))

const workflowSchema = z.object({
  name: nameSchema,
  steps: z
    .array(stepSchema)
    .refine((steps) => !sharedPersonStep(steps), {
      message: 'A person step needs a name no other step has'
    })
    .superRefine((steps, issues) => {
      const message = stepProblem(steps)
      if (message) {
        issues.addIssue({ code: 'custom', message })
      }
    }),
  runner: runnerRuleSchema,
  requiredSecrets: z.array(nameSchema).transform((names) => [...new Set(names)]),
  disabled: z.boolean().optional(),
  autoStart: z.boolean().nullable().optional(),
  editedHere: z.boolean().optional()
})

type WorkflowRow = {
  name: string
  steps: Workflow['steps']
  runner: RunnerRule
  required_secrets: string[]
  disabled: boolean
  auto_start: boolean | null
  edited_here: boolean
}

type MachineRow = {
  id: string
  name: string
  kind: RunnerCandidate['kind']
  run_agents: boolean
  last_seen_at: Date | null
  secret_names: string[]
  blocked_reason: string | null
}

const toWorkflow = (row: WorkflowRow): Workflow => ({
  name: row.name,
  steps: row.steps,
  runner: row.runner,
  requiredSecrets: row.required_secrets,
  disabled: row.disabled,
  autoStart: row.auto_start,
  editedHere: row.edited_here
})

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new EngineError('invalid', z.prettifyError(result.error))
  }
  return result.data
}

// Runner rules decide where code and secrets go, so agents and machines may not change them.
function requireRuleEditor(actor: Actor): void {
  if (
    actor.kind === 'agent' ||
    actor.kind === 'machine' ||
    !['owner', 'admin'].includes(actor.role)
  ) {
    throw new EngineError('forbidden', 'Only an owner or admin can change runner rules')
  }
}

async function requireMachine(db: Queryable, rule: RunnerRule): Promise<void> {
  if (rule.kind !== 'machine') {
    return
  }
  const rows = await db.query('SELECT 1 FROM machines WHERE id = $1 AND removed_at IS NULL', [
    rule.machineId
  ])
  if (rows.length === 0) {
    throw new EngineError('invalid', `Unknown machine ${rule.machineId}`)
  }
}

export function createWorkflowService(context: EngineContext): WorkflowService {
  const find = async (name: string): Promise<Workflow | undefined> => {
    const [row] = await context.db.query<WorkflowRow>('SELECT * FROM workflows WHERE name = $1', [
      name
    ])
    return row && toWorkflow(row)
  }

  const get = async (name: string): Promise<Workflow> => {
    const workflow = await find(name)
    if (!workflow) {
      throw new EngineError('not-found', `Unknown workflow ${name}`)
    }
    return workflow
  }

  return {
    list: async () => {
      const rows = await context.db.query<WorkflowRow>('SELECT * FROM workflows ORDER BY name')
      return rows.map(toWorkflow)
    },

    get: (_actor, name) => get(name),

    save: async (actor, input) => {
      requireRuleEditor(actor)
      const workflow = parse(workflowSchema, input)
      return context.db.transaction(async (tx) => {
        await requireMachine(tx, workflow.runner)
        const [row] = await tx.query<WorkflowRow>(
          `INSERT INTO workflows
             (name, steps, runner, required_secrets, disabled, auto_start, edited_here)
           VALUES ($1, $2, $3, $4, coalesce($5::boolean, false), $6, coalesce($7::boolean, false))
           ON CONFLICT (name) DO UPDATE SET steps = excluded.steps, runner = excluded.runner,
             required_secrets = excluded.required_secrets,
             disabled = coalesce($5::boolean, workflows.disabled),
             auto_start = CASE WHEN $8 THEN excluded.auto_start ELSE workflows.auto_start END,
             edited_here = coalesce($7::boolean, workflows.edited_here)
           RETURNING *`,
          [
            workflow.name,
            JSON.stringify(workflow.steps),
            JSON.stringify(workflow.runner),
            workflow.requiredSecrets,
            workflow.disabled ?? null,
            workflow.autoStart ?? null,
            workflow.editedHere ?? null,
            workflow.autoStart !== undefined
          ]
        )
        const saved = toWorkflow(row)
        await context.events.append(tx, {
          ticketId: null,
          author: actor,
          type: 'workflow-saved',
          data: { workflow: saved }
        })
        return saved
      })
    },

    setOverride: async (actor, ticketId: Id, input) => {
      requireRuleEditor(actor)
      const rule = input === null ? null : parse(runnerRuleSchema, input)
      await context.db.transaction(async (tx) => {
        const tickets = await tx.query('SELECT 1 FROM tickets WHERE id = $1 FOR UPDATE', [ticketId])
        if (tickets.length === 0) {
          throw new EngineError('not-found', `Unknown ticket ${ticketId}`)
        }
        if (rule) {
          await requireMachine(tx, rule)
          await tx.query(
            `INSERT INTO ticket_overrides (ticket_id, runner, set_by) VALUES ($1, $2, $3)
             ON CONFLICT (ticket_id) DO UPDATE SET runner = excluded.runner,
               set_by = excluded.set_by, set_at = now()`,
            [ticketId, JSON.stringify(rule), actor.memberId]
          )
        } else {
          await tx.query('DELETE FROM ticket_overrides WHERE ticket_id = $1', [ticketId])
        }
        await context.events.append(tx, {
          ticketId,
          author: actor,
          type: 'runner-override',
          data: { runner: rule }
        })
      })
    },

    eligibility: async (_actor, ticket, machine) => {
      const workflow = ticket.workflowName ? await get(ticket.workflowName) : undefined
      if (workflow?.disabled) {
        return { kind: 'waiting', reason: `Workflow ${workflow.name} is disabled` }
      }
      const [override] = await context.db.query<{ runner: RunnerRule }>(
        'SELECT runner FROM ticket_overrides WHERE ticket_id = $1',
        [ticket.id]
      )
      const [allowance] = await context.db.query<{ machine_id: string }>(
        'SELECT machine_id FROM machine_allowances WHERE ticket_id = $1 AND used_at IS NULL',
        [ticket.id]
      )
      const machines = await context.db.query<MachineRow>(
        'SELECT * FROM machines WHERE removed_at IS NULL'
      )
      return decideEligibility({
        rule: override?.runner ?? workflow?.runner ?? DEFAULT_RULE,
        requiredSecrets: workflow?.requiredSecrets ?? [],
        allowedMachineId: allowance?.machine_id ?? null,
        machine,
        machines: machines.map((row) => ({
          id: row.id,
          name: row.name,
          kind: row.kind,
          runAgents: row.run_agents,
          lastSeenAt: row.last_seen_at?.toISOString() ?? null,
          secretNames: row.secret_names,
          blockedReason: row.blocked_reason
        })),
        waitingSince: ticket.updatedAt,
        now: context.clock.now()
      })
    }
  }
}
