import { useMemo, useSyncExternalStore } from 'react'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { draftSteps, plainSteps, type QuiboDraftStep } from './quibo-workflow-draft'
import type { QuiboWorkflow, QuiboWorkflowStep } from './quibo-workflow-graph'

export type QuiboWorkflowDraft = {
  id: string
  orgName: string
  name: string
  /** The saved steps it started from; null for a new workflow. */
  base: QuiboWorkflowStep[] | null
  steps: QuiboDraftStep[]
  past: QuiboDraftStep[][]
  future: QuiboDraftStep[][]
  /** Edits in a row with the same one undo together, such as typing a name. */
  lastEdit: string | null
}

const HISTORY = 100

// Kept while Quibo is open, so that looking at another screen loses no edit.
let drafts: readonly QuiboWorkflowDraft[] = []
const listeners = new Set<() => void>()

function store(next: readonly QuiboWorkflowDraft[]): void {
  drafts = next
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const isSame =
  ({ id, orgName }: Pick<QuiboWorkflowDraft, 'id' | 'orgName'>) =>
  (draft: QuiboWorkflowDraft): boolean =>
    draft.id === id && draft.orgName === orgName

const put = (draft: QuiboWorkflowDraft): void =>
  store([...drafts.filter((other) => !isSame(draft)(other)), draft])

export const discardWorkflowDraft = (draft: Pick<QuiboWorkflowDraft, 'id' | 'orgName'>): void =>
  store(drafts.filter((other) => !isSame(draft)(other)))

export function startWorkflowDraft(
  orgName: string,
  name: string,
  steps: readonly QuiboWorkflowStep[]
): string {
  // The engine's workflow names have no spaces around them, so none can be this one.
  const id = ` new ${createNonSecureContextUuid()}`
  put({
    id,
    orgName,
    name,
    base: null,
    steps: draftSteps(steps),
    past: [],
    future: [],
    lastEdit: null
  })
  return id
}

export const isUnsaved = ({ base, steps }: QuiboWorkflowDraft): boolean =>
  !base || JSON.stringify(plainSteps(steps)) !== JSON.stringify(base)

/** The organisation's workflows with edits that are not saved, and its new ones. */
export function useQuiboWorkflowDrafts(orgName: string): QuiboWorkflowDraft[] {
  const all = useSyncExternalStore(subscribe, () => drafts)
  return useMemo(
    () => all.filter((draft) => draft.orgName === orgName && isUnsaved(draft)),
    [all, orgName]
  )
}

/** Puts in steps that took a while to make. Answers false when the draft changed since then. */
export function proposeToDraft(from: QuiboWorkflowDraft, steps: QuiboDraftStep[]): boolean {
  const now = drafts.find(isSame(from))
  if (now ? now.steps !== from.steps : from.past.length > 0 || !from.base) {
    return false
  }
  put({
    ...from,
    steps,
    past: [...from.past, from.steps].slice(-HISTORY),
    future: [],
    lastEdit: null
  })
  return true
}

export type QuiboWorkflowEditor = {
  steps: QuiboDraftStep[]
  unsaved: boolean
  canUndo: boolean
  canRedo: boolean
  apply: (steps: QuiboDraftStep[], edit?: string) => void
  undo: () => void
  redo: () => void
}

/** One workflow being edited: a saved one, or a new one that is only a draft. */
export function useQuiboWorkflowEditor(
  orgName: string,
  id: string,
  workflow: QuiboWorkflow | undefined
): { draft: QuiboWorkflowDraft; editor: QuiboWorkflowEditor } {
  const all = useSyncExternalStore(subscribe, () => drafts)
  const untouched = useMemo(
    (): QuiboWorkflowDraft => ({
      id,
      orgName,
      name: workflow?.name ?? '',
      base: workflow?.steps ?? null,
      steps: draftSteps(workflow?.steps ?? []),
      past: [],
      future: [],
      lastEdit: null
    }),
    [id, orgName, workflow]
  )
  const draft = all.find(isSame({ id, orgName })) ?? untouched
  const { steps, past, future } = draft
  return {
    draft,
    editor: {
      steps,
      unsaved: isUnsaved(draft),
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      apply: (next, edit) =>
        put({
          ...draft,
          steps: next,
          past: edit && edit === draft.lastEdit ? past : [...past, steps].slice(-HISTORY),
          future: [],
          lastEdit: edit ?? null
        }),
      undo: () => {
        const last = past.at(-1)
        if (last) {
          put({
            ...draft,
            steps: last,
            past: past.slice(0, -1),
            future: [steps, ...future],
            lastEdit: null
          })
        }
      },
      redo: () => {
        const [next, ...rest] = future
        if (next) {
          put({ ...draft, steps: next, past: [...past, steps], future: rest, lastEdit: null })
        }
      }
    }
  }
}
