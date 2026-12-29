import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { QuiboOrgWorkflowSchema, type QuiboWorkflowChange } from '../../shared/quibo/org-workflows'
import type {
  QuiboSaveWorkflowArgs,
  QuiboSetWorkflowOptionsArgs
} from '../../shared/rpc-contract/quibo/workflow-params'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { friendlyEngineError, resolveOrg } from './control-room-service'
import { engineRpc } from './engine-http-client'
import { readOrgEngineToken } from './org-registry'

/** With the rules that a save has to repeat, so that an edit never resets them. */
const StoredWorkflowSchema = lazyZodSchema(() =>
  QuiboOrgWorkflowSchema.extend({
    runner: z.looseObject({ kind: z.string() }),
    requiredSecrets: z.array(z.string())
  })
)
type StoredWorkflow = z.infer<typeof StoredWorkflowSchema>

/** Reads the workflow, asks what to save, and saves that; `next` may also answer at once. */
async function changeWorkflow(
  orgName: string,
  name: string,
  next: (stored: StoredWorkflow | undefined) => StoredWorkflow | QuiboWorkflowChange,
  userDataPath?: string
): Promise<QuiboWorkflowChange> {
  const org = await resolveOrg(orgName, userDataPath)
  if (!org) {
    return { status: 'unavailable', error: 'Organisation not found on this computer.' }
  }
  const token = await readOrgEngineToken(org.engineTokenFile)
  if (!token) {
    return { status: 'unavailable', error: 'This organisation engine is not connected yet.' }
  }
  try {
    const list = await engineRpc(
      org.engineUrl,
      token,
      'workflows.list',
      z.array(StoredWorkflowSchema)
    )
    // An older engine drops what it does not know without a word.
    if (list.some(({ editedHere }) => editedHere === undefined)) {
      return { status: 'needs-update', part: 'engine' }
    }
    const change = next(list.find((workflow) => workflow.name === name))
    if ('status' in change) {
      return change
    }
    const workflow = await engineRpc(
      org.engineUrl,
      token,
      'workflows.save',
      QuiboOrgWorkflowSchema,
      [change]
    )
    return { status: 'saved', workflow }
  } catch (error) {
    return { status: 'unavailable', error: friendlyEngineError(error) }
  }
}

export const saveQuiboWorkflow = (
  { orgName, name, steps, base }: QuiboSaveWorkflowArgs,
  userDataPath?: string
): Promise<QuiboWorkflowChange> =>
  changeWorkflow(
    orgName,
    name,
    (stored) => {
      if (!base && stored) {
        return { status: 'name-taken' }
      }
      if (base && !isDeepStrictEqual(stored?.steps, base)) {
        return { status: 'changed-elsewhere' }
      }
      return {
        runner: { kind: 'any' },
        requiredSecrets: [],
        ...stored,
        name,
        steps: steps.map((step) => ({ ...step, needsApproval: step.needsApproval ?? false })),
        editedHere: true
      }
    },
    userDataPath
  )

export const setQuiboWorkflowOptions = (
  { orgName, name, ...options }: QuiboSetWorkflowOptionsArgs,
  userDataPath?: string
): Promise<QuiboWorkflowChange> =>
  changeWorkflow(
    orgName,
    name,
    (stored) => (stored ? { ...stored, ...options } : { status: 'changed-elsewhere' }),
    userDataPath
  )
