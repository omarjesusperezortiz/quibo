import { useState } from 'react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { QuiboOrgDirectory } from '../../../../shared/quibo/control-room-types'
import type { QuiboWorkflowChange } from '../../../../shared/quibo/org-workflows'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { QuiboSetWorkflowOptionsArgs } from '../../../../shared/rpc-contract/quibo/workflow-params'
import { saveQuiboWorkflowRpc, setQuiboWorkflowOptionsRpc } from './quibo-workflow-client'
import { plainSteps } from './quibo-workflow-draft'
import type { QuiboWorkflow } from './quibo-workflow-graph'
import { discardWorkflowDraft, type QuiboWorkflowDraft } from './use-quibo-workflow-drafts'

type ReadyDirectory = Extract<QuiboOrgDirectory, { status: 'ready' }>
type WorkflowOptions = Omit<QuiboSetWorkflowOptionsArgs, 'orgName' | 'name'>

const MANAGERS = new Set(['owner', 'admin'])

/** Why workflows cannot be changed here, or null when they can. */
export function workflowsLocked(
  { identity, workflows }: Pick<ReadyDirectory, 'identity' | 'workflows'>,
  t: Translate
): string | null {
  if (!MANAGERS.has(identity?.role ?? '')) {
    return t('quibo.shell.workflows.managersOnly', 'Only an owner or admin can change them')
  }
  // Agents there can read its token, and must not be able to take out a step that asks a person.
  if (identity?.kind !== 'person' && identity?.kind !== 'engine') {
    return t(
      'quibo.shell.workflows.agentComputer',
      'A computer that runs agents cannot change them, so that no agent can. Use one that does not'
    )
  }
  return workflows?.some(({ editedHere }) => editedHere === undefined)
    ? t(
        'quibo.shell.workflows.engineTooOld',
        'The Quibo Engine needs a newer version to change them'
      )
    : null
}

function problemText(
  change: Exclude<QuiboWorkflowChange, { status: 'saved' }>,
  t: Translate
): string {
  switch (change.status) {
    case 'name-taken':
      return t('quibo.shell.workflows.nameTaken', 'There is already a workflow with this name.')
    case 'changed-elsewhere':
      return t(
        'quibo.shell.workflows.changedElsewhere',
        'It was changed somewhere else since you started. Discard your changes to see the newer version.'
      )
    case 'needs-update':
      return change.part === 'engine'
        ? t(
            'quibo.shell.workflows.engineNeedsUpdate',
            'Not saved: the Quibo Engine needs a newer version for this.'
          )
        : t(
            'quibo.shell.workflows.computerNeedsUpdate',
            'Not saved: Quibo on that computer needs a newer version for this.'
          )
    case 'unavailable':
      return t('quibo.shell.workflows.notConfirmed', 'The engine did not confirm it. {{reason}}', {
        reason: change.error
      })
  }
}

/** Saves workflows, and shows them as the engine answered until the list is read again. */
export function useQuiboWorkflowChanges(
  target: RuntimeClientTarget,
  orgName: string,
  listed: readonly QuiboWorkflow[],
  reload: () => void
) {
  const t = useTranslate()
  const [saved, setSaved] = useState<{ listed: object; workflows: QuiboWorkflow[] } | null>(null)
  /** The workflow or draft being saved. */
  const [saving, setSaving] = useState<string | null>(null)
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null)
  const newer = saved?.listed === listed ? saved.workflows : []
  const workflows = [
    ...listed.filter(({ name }) => !newer.some((workflow) => workflow.name === name)),
    ...newer
  ].sort((a, b) => a.name.localeCompare(b.name))

  const settle = async (id: string, work: Promise<QuiboWorkflowChange>): Promise<boolean> => {
    setSaving(id)
    setProblem(null)
    const change = await work
    setSaving(null)
    if (change.status !== 'saved') {
      setProblem({ id, text: problemText(change, t) })
      if (change.status === 'changed-elsewhere') {
        reload()
      }
      return false
    }
    const { workflow } = change
    setSaved((before) => ({
      listed,
      workflows: [
        ...(before?.listed === listed ? before.workflows : []).filter(
          ({ name }) => name !== workflow.name
        ),
        workflow
      ]
    }))
    return true
  }
  return {
    workflows,
    saving,
    problem,
    clearProblem: () => setProblem(null),
    /** Answers whether it was saved. */
    save: async (draft: QuiboWorkflowDraft): Promise<boolean> => {
      const { id, name, base } = draft
      const steps = plainSteps(draft.steps)
      const done = await settle(id, saveQuiboWorkflowRpc(target, { orgName, name, steps, base }))
      if (done) {
        discardWorkflowDraft(draft)
      }
      return done
    },
    setOptions: (name: string, options: WorkflowOptions): Promise<boolean> =>
      settle(name, setQuiboWorkflowOptionsRpc(target, { orgName, name, ...options }))
  }
}
export type QuiboWorkflowChanges = ReturnType<typeof useQuiboWorkflowChanges>
