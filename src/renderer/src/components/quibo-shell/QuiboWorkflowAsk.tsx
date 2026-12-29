import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import {
  QUIBO_MAX_WORKFLOW_REQUEST_CHARS,
  type QuiboWorkflowRequestAnswer
} from '../../../../shared/quibo/workflow-request'
import { plainSteps, proposedSteps } from './quibo-workflow-draft'
import type { QuiboWorkflowStep } from './quibo-workflow-graph'
import { proposeToDraft, type QuiboWorkflowDraft } from './use-quibo-workflow-drafts'

export type AskWorkflowChange = (question: {
  name: string
  steps: QuiboWorkflowStep[]
  request: string
}) => Promise<QuiboWorkflowRequestAnswer>

type Reply = { text: string; kind: 'changed' | 'said' | 'failed' }

function replyOf(
  answer: QuiboWorkflowRequestAnswer,
  draft: QuiboWorkflowDraft,
  t: Translate
): Reply {
  if (answer.status === 'needs-update') {
    return {
      kind: 'failed',
      text: t(
        'quibo.shell.workflows.askNeedsUpdate',
        'Quibo on that computer needs a newer version for this.'
      )
    }
  }
  if (answer.status === 'unavailable') {
    return {
      kind: 'failed',
      text: t('quibo.shell.workflows.askFailed', 'The Lead could not answer. {{reason}}', {
        reason: answer.error
      })
    }
  }
  const steps = answer.steps && proposedSteps(draft.steps, answer.steps)
  if (!steps || JSON.stringify(plainSteps(steps)) === JSON.stringify(plainSteps(draft.steps))) {
    return { kind: 'said', text: answer.text }
  }
  return proposeToDraft(draft, steps)
    ? { kind: 'changed', text: answer.text }
    : {
        kind: 'failed',
        text: t(
          'quibo.shell.workflows.askChangedMeanwhile',
          'You changed the workflow meanwhile, so nothing was replaced. Ask again.'
        )
      }
}

/** Asks an agent to change the steps. What it proposes goes into the draft, for a person to save. */
export function QuiboWorkflowAsk({
  draft,
  ask,
  onUndo
}: {
  draft: QuiboWorkflowDraft
  ask: AskWorkflowChange
  /** Null when there is nothing to undo. */
  onUndo: (() => void) | null
}): React.JSX.Element {
  const t = useTranslate()
  const [text, setText] = useState('')
  const [asking, setAsking] = useState(false)
  const [reply, setReply] = useState<(Reply & { steps: QuiboWorkflowDraft['steps'] }) | null>(null)
  const label = t('quibo.shell.workflows.askLead', 'Ask the Lead to change it')
  const hints = [
    t('quibo.shell.workflows.askRemoveApproval', 'Remove my approval'),
    t('quibo.shell.workflows.askBeforeLast', 'Ask me before the last step'),
    t('quibo.shell.workflows.askShorter', 'Shorter instructions')
  ]
  const send = async (request: string): Promise<void> => {
    setAsking(true)
    setReply(null)
    const { name, steps } = draft
    const answer = await ask({ name, steps: plainSteps(steps), request })
    const next = replyOf(answer, draft, t)
    setReply({ ...next, steps })
    setAsking(false)
    if (next.kind !== 'failed') {
      setText('')
    }
  }
  return (
    <div data-testid="quibo-workflow-ask" className="border-t border-border px-4 py-2.5 text-xs">
      <div aria-live="polite">
        {asking ? (
          <p className="mb-2 flex items-center gap-2 text-muted-foreground">
            <LoadingSpinner className="size-3.5" />
            {t('quibo.shell.workflows.asking', 'The Lead is reading the workflow…')}
          </p>
        ) : reply ? (
          <p className="mb-2 flex items-center gap-2">
            <span className={reply.kind === 'failed' ? 'text-destructive' : undefined}>
              {reply.text}
              {reply.kind === 'changed' ? (
                <span className="text-muted-foreground">
                  {` ${t('quibo.shell.workflows.askNotSaved', 'It is not saved until you save it.')}`}
                </span>
              ) : null}
            </span>
            {reply.kind === 'changed' && onUndo && draft.past.at(-1) === reply.steps ? (
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  onUndo()
                  setReply(null)
                }}
              >
                {t('quibo.shell.workflows.undo', 'Undo')}
              </Button>
            ) : null}
          </p>
        ) : null}
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (text.trim() && !asking) {
            void send(text.trim())
          }
        }}
      >
        <span
          aria-hidden
          className="flex size-6 shrink-0 items-center justify-center rounded-md bg-secondary text-[11px] font-medium"
        >
          L
        </span>
        <Input
          className="h-7 min-w-48 flex-1"
          aria-label={label}
          placeholder={label}
          maxLength={QUIBO_MAX_WORKFLOW_REQUEST_CHARS}
          value={text}
          readOnly={asking}
          onChange={(event) => setText(event.target.value)}
        />
        {draft.steps.length > 1
          ? hints.map((hint) => (
              <Button
                key={hint}
                type="button"
                variant="outline"
                size="xs"
                disabled={asking}
                onClick={() => void send(hint)}
              >
                {hint}
              </Button>
            ))
          : null}
        <Button type="submit" size="xs" disabled={asking || !text.trim()}>
          {t('quibo.shell.workflows.ask', 'Ask')}
        </Button>
      </form>
    </div>
  )
}
