import type React from 'react'
import { useState } from 'react'
import { ArrowLeft, Play, Redo2, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboCloudSessionHandlers } from './QuiboCloudSessionActions'
import { QuiboCloudSessionPanel } from './QuiboCloudSessionPanel'
import { ticketName } from './quibo-external-ticket'
import { draftProblems, plainSteps } from './quibo-workflow-draft'
import type { QuiboWorkflow } from './quibo-workflow-graph'
import { stepSession, type QuiboWorkflowRun } from './quibo-workflow-run'
import { QuiboRunWorkflowDialog, type QuiboRunNow } from './QuiboRunWorkflowDialog'
import { QuiboSaveWorkflowDialog, saveConsequences } from './QuiboSaveWorkflowDialog'
import { QuiboWorkflowAsk, type AskWorkflowChange } from './QuiboWorkflowAsk'
import { QuiboWorkflowCanvas } from './QuiboWorkflowCanvas'
import { QuiboWorkflowEditCanvas } from './QuiboWorkflowEditCanvas'
import { QuiboWorkflowInfo } from './QuiboWorkflowInfo'
import { QuiboWorkflowPill } from './QuiboWorkflowList'
import { QuiboWorkflowStepPanel } from './QuiboWorkflowStepPanel'
import type { QuiboStartedTicket } from './use-quibo-run-workflow'
import type { QuiboWorkflowChanges } from './use-quibo-workflow-changes'
import { discardWorkflowDraft, useQuiboWorkflowEditor } from './use-quibo-workflow-drafts'

/** One workflow: the way of a ticket through it, or its steps to change. */
export function QuiboWorkflowPage({
  orgName,
  id,
  workflow,
  runs,
  focusedTicket,
  changes,
  locked,
  startsAlone,
  roles,
  ask,
  runNow,
  onOpen,
  ...handlers
}: {
  orgName: string
  /** The name of a saved workflow, or the id of a new one. */
  id: string
  /** Undefined while it is only a draft. */
  workflow: QuiboWorkflow | undefined
  runs: readonly QuiboWorkflowRun[]
  /** The key of the ticket a link came from. */
  focusedTicket: string | null
  changes: QuiboWorkflowChanges
  /** Why it cannot be changed, null when it can. */
  locked: string | null
  startsAlone: boolean
  roles: ReadonlyMap<string, string>
  ask: AskWorkflowChange
  /** Null when a ticket cannot be added here. */
  runNow: QuiboRunNow | null
  /** Null goes back to the list. */
  onOpen: (id: string | null) => void
} & QuiboCloudSessionHandlers): React.JSX.Element {
  const t = useTranslate()
  const { draft, editor } = useQuiboWorkflowEditor(orgName, id, workflow)
  // Undefined until the person picks one; null shows the steps without a ticket.
  const [shownTicket, setShownTicket] = useState<string | null>()
  const [selected, setSelected] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [runningNow, setRunningNow] = useState(false)
  const [started, setStarted] = useState<QuiboStartedTicket | null>(null)
  // The step, not its session: a relaunch or the next round shows here at once.
  const [openedStep, setOpenedStep] = useState<string | null>(null)
  const ticketKey = shownTicket === undefined ? focusedTicket : shownTicket
  const run =
    shownTicket === null
      ? null
      : (runs.find(({ ticket }) => ticketKey === ticket.key || ticketKey === ticket.id) ??
        (locked ? runs[0] : null) ??
        null)
  const session =
    run && openedStep && stepSession({ name: openedStep, runsOn: 'claude-cloud' }, run.sessions)
  const editing = !run && !locked
  const entry = editing && editor.steps.find((step) => step.id === selected)
  const saving = changes.saving === id
  const problem = changes.problem?.id === id ? changes.problem.text : null
  const consequences = saveConsequences(draft, runs)
  const save = (): void => {
    setConfirming(false)
    void changes.save(draft).then((saved) => {
      if (saved) {
        setSelected(null)
        onOpen(draft.name)
      }
    })
  }
  const shown = workflow ?? { name: draft.name, steps: plainSteps(draft.steps) }
  return (
    <>
      <header className="flex items-center gap-3 border-b border-border px-5 py-3">
        <Button
          variant="ghost"
          size="icon-sm"
          data-testid="quibo-workflows-back"
          aria-label={t('quibo.shell.workflows.back', 'All workflows')}
          onClick={() => onOpen(null)}
        >
          <ArrowLeft />
        </Button>
        <h1 className="flex min-w-0 flex-1 items-center gap-2 text-lg font-semibold">
          <span className="truncate">{draft.name}</span>
          <QuiboWorkflowPill
            workflow={workflow}
            unsaved={editor.unsaved}
            startsAlone={startsAlone}
          />
        </h1>
        {locked ? <p className="text-xs text-muted-foreground">{locked}</p> : null}
        {run && !locked ? (
          <Button variant="outline" size="sm" onClick={() => setShownTicket(null)}>
            {t('quibo.shell.workflows.edit', 'Edit the workflow')}
          </Button>
        ) : null}
        {workflow && runNow && !editor.unsaved ? (
          <Button
            variant="outline"
            size="sm"
            data-testid="quibo-workflow-run"
            onClick={() => setRunningNow(true)}
          >
            <Play />
            {t('quibo.shell.runNow.button', 'Run now')}
          </Button>
        ) : null}
        {editing ? (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('quibo.shell.workflows.undo', 'Undo')}
              disabled={!editor.canUndo || saving}
              onClick={editor.undo}
            >
              <Undo2 />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('quibo.shell.workflows.redo', 'Redo')}
              disabled={!editor.canRedo || saving}
              onClick={editor.redo}
            >
              <Redo2 />
            </Button>
            {editor.unsaved ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => {
                    discardWorkflowDraft(draft)
                    changes.clearProblem()
                    setSelected(null)
                    if (!workflow) {
                      onOpen(null)
                    }
                  }}
                >
                  {t('quibo.shell.workflows.discard', 'Discard')}
                </Button>
                <Button
                  size="sm"
                  data-testid="quibo-workflow-save"
                  disabled={saving || draftProblems(editor.steps).length > 0}
                  onClick={() => (consequences.length > 0 ? setConfirming(true) : save())}
                >
                  {saving ? <LoadingSpinner className="size-3.5" /> : null}
                  {workflow
                    ? t('quibo.shell.workflows.save', 'Save')
                    : t('quibo.shell.workflows.activate', 'Activate')}
                </Button>
              </>
            ) : null}
          </>
        ) : null}
      </header>
      {problem ? (
        <p role="alert" className="border-b border-border px-5 py-2 text-xs text-destructive">
          {problem}
        </p>
      ) : null}
      {started && (started.waitsFor || run?.ticket.id !== started.ticketId) ? (
        <p role="status" className="border-b border-border px-5 py-2 text-xs text-muted-foreground">
          {started.waitsFor ??
            t(
              'quibo.shell.runNow.started',
              'Started. The ticket shows here as soon as an agent takes it.'
            )}
        </p>
      ) : null}
      <div className="flex min-h-0 flex-1">
        {editing ? (
          <div className="flex min-w-0 flex-1 flex-col">
            <QuiboWorkflowEditCanvas
              name={draft.name}
              editor={editor}
              selected={selected}
              onSelect={setSelected}
            />
            <QuiboWorkflowAsk
              draft={draft}
              ask={ask}
              onUndo={editor.canUndo ? editor.undo : null}
            />
          </div>
        ) : (
          <QuiboWorkflowCanvas
            workflow={shown}
            run={run}
            onOpenSession={(_run, stepName) => setOpenedStep(stepName)}
          />
        )}
        {run && session ? (
          <QuiboCloudSessionPanel
            key={session.session.id}
            cloud={session}
            ticketName={ticketName(run.ticket)}
            onClose={() => setOpenedStep(null)}
            {...handlers}
          />
        ) : entry ? (
          <QuiboWorkflowStepPanel
            key={entry.id}
            entry={entry}
            editor={editor}
            roles={roles}
            onSelect={setSelected}
          />
        ) : (
          <QuiboWorkflowInfo
            workflow={shown}
            runs={runs}
            shown={run}
            settings={
              workflow && !locked
                ? {
                    startsAlone,
                    saving,
                    onChange: (options) => void changes.setOptions(workflow.name, options)
                  }
                : null
            }
            onShow={(next) => {
              setOpenedStep(null)
              setShownTicket(next?.ticket.key ?? null)
              setStarted(null)
            }}
          />
        )}
      </div>
      {runningNow && workflow && runNow ? (
        <QuiboRunWorkflowDialog
          workflowName={workflow.name}
          startsAlone={startsAlone}
          runNow={runNow}
          onStarted={(ticket) => {
            setRunningNow(false)
            setStarted(ticket)
            setShownTicket(ticket.ticketId)
          }}
          onClose={() => setRunningNow(false)}
        />
      ) : null}
      {confirming ? (
        <QuiboSaveWorkflowDialog
          consequences={consequences}
          onConfirm={save}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </>
  )
}
