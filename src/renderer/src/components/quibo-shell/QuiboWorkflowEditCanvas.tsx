import type React from 'react'
import { useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { draftProblems, insertStep, moveStep, type QuiboStepKind } from './quibo-workflow-draft'
import { NODE_PITCH, quiboWorkflowGraph } from './quibo-workflow-graph'
import { newStep, stepProblemText } from './quibo-workflow-step-text'
import { QuiboWorkflowViewport } from './QuiboWorkflowCanvas'
import { QuiboWorkflowEditLane } from './QuiboWorkflowEditLane'
import { QuiboWorkflowPalette } from './QuiboWorkflowPalette'
import type { QuiboWorkflowEditor } from './use-quibo-workflow-drafts'

const SHOWN_PROBLEMS = 3

/** One workflow as a graph that can be changed. */
export function QuiboWorkflowEditCanvas({
  name,
  editor: { steps, apply },
  selected,
  onSelect
}: {
  name: string
  editor: QuiboWorkflowEditor
  selected: string | null
  onSelect: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const areaRef = useRef<HTMLDivElement>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const problems = draftProblems(steps)
  const add = (kind: QuiboStepKind, index: number): void => {
    const { list, id } = insertStep(steps, index, newStep(kind))
    apply(list)
    onSelect(id)
  }
  /** The place between two steps under the pointer, null outside the graph's area. */
  const placeAt = ({ x, y }: { x: number; y: number }): number | null => {
    const area = areaRef.current?.getBoundingClientRect()
    const lane = areaRef.current
      ?.querySelector('[data-testid="quibo-workflow"]')
      ?.getBoundingClientRect()
    if (!area || !lane || x < area.left || x > area.right || y < area.top || y > area.bottom) {
      return null
    }
    const { height } = quiboWorkflowGraph(steps.map(({ step }) => step))
    const place = Math.round((y - lane.top) / (lane.height / height) / NODE_PITCH)
    return Math.min(steps.length, Math.max(0, place))
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <QuiboWorkflowPalette
        onAdd={(kind) => {
          const at = steps.findIndex(({ id }) => id === selected)
          add(kind, at === -1 ? steps.length : at + 1)
        }}
        onDrag={(at) => setDropIndex(at && placeAt(at))}
        onDrop={(kind, at) => {
          const index = placeAt(at)
          if (index !== null) {
            add(kind, index)
          }
        }}
      />
      <div ref={areaRef} className="relative flex min-h-0 flex-1">
        <QuiboWorkflowViewport steps={steps.map(({ step }) => step)}>
          <QuiboWorkflowEditLane
            name={name}
            steps={steps}
            selected={selected}
            dropIndex={dropIndex}
            onSelect={onSelect}
            onMove={(id, index) => {
              if (steps[index]?.id !== id) {
                apply(moveStep(steps, id, index))
              }
            }}
            onAdd={add}
          />
        </QuiboWorkflowViewport>
        {problems.length > 0 ? (
          <ul
            role="status"
            className="absolute top-3 left-3 max-w-xs space-y-1 rounded-md border border-border bg-card p-3 text-xs"
          >
            {problems.slice(0, SHOWN_PROBLEMS).map((problem) => (
              <li key={problem.id}>
                <button
                  type="button"
                  className="text-left underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => onSelect(problem.id)}
                >
                  {stepProblemText(problem, t)}
                </button>
              </li>
            ))}
            {problems.length > SHOWN_PROBLEMS ? (
              <li className="text-muted-foreground">
                {t('quibo.shell.workflows.moreProblems', 'and {{number}} more', {
                  number: problems.length - SHOWN_PROBLEMS
                })}
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>
    </div>
  )
}
