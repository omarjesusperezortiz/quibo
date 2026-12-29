import type React from 'react'
import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { moveStep, type QuiboDraftStep, type QuiboStepKind } from './quibo-workflow-draft'
import { NODE_HEIGHT, NODE_PITCH, NODE_WIDTH, quiboWorkflowGraph } from './quibo-workflow-graph'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { STEP_KIND_ICONS, STEP_KINDS, stepKindText } from './quibo-workflow-step-text'
import { QuiboWorkflowWires } from './QuiboWorkflowLane'
import { QuiboWorkflowStepNode } from './QuiboWorkflowStepNode'

const DRAG_DISTANCE = 4
/** Half the space between two steps. */
const HALF_GAP = (NODE_PITCH - NODE_HEIGHT) / 2

type Drag = { id: string; offset: number; index: number }

function AddHere({
  y,
  after,
  onAdd
}: {
  y: number
  after: string
  onAdd: (kind: QuiboStepKind) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t('quibo.shell.workflows.addAfter', 'Add a step after {{step}}', {
            step: after
          })}
          className="absolute flex size-5 -translate-1/2 items-center justify-center rounded-full border border-border bg-card text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          style={{ top: y, left: NODE_WIDTH / 2 }}
        >
          <Plus aria-hidden className="size-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
        {STEP_KINDS.map((kind) => {
          const Icon = STEP_KIND_ICONS[kind]
          return (
            <DropdownMenuItem key={kind} onSelect={() => onAdd(kind)}>
              <Icon />
              {stepKindText(kind, t).label}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The steps of a workflow, to select, drag into another order and add to. */
export function QuiboWorkflowEditLane({
  name,
  steps,
  selected,
  dropIndex,
  onSelect,
  onMove,
  onAdd
}: {
  name: string
  steps: readonly QuiboDraftStep[]
  selected: string | null
  /** Where a new step that is dragged in would go. */
  dropIndex: number | null
  onSelect: (id: string) => void
  onMove: (id: string, index: number) => void
  onAdd: (kind: QuiboStepKind, index: number) => void
}): React.JSX.Element {
  const press = useRef<{ id: string; y: number; from: number; moved: boolean } | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const shown = drag ? moveStep(steps, drag.id, drag.index) : steps
  const graph = quiboWorkflowGraph(shown.map(({ step }) => step))
  const move = (event: React.PointerEvent): void => {
    const start = press.current
    const lane = event.currentTarget.closest('[data-testid="quibo-workflow"]')
    if (!start || !lane || event.buttons === 0) {
      return
    }
    start.moved = start.moved || Math.abs(event.clientY - start.y) > DRAG_DISTANCE
    if (!start.moved) {
      return
    }
    // Not before it moves: with the pointer captured, a plain press would miss the step's button.
    event.currentTarget.setPointerCapture(event.pointerId)
    // The graph may be zoomed; the pointer is not.
    const scale = lane.getBoundingClientRect().height / graph.height
    const offset = start.from * NODE_PITCH + (event.clientY - start.y) / scale
    const index = Math.min(steps.length - 1, Math.max(0, Math.round(offset / NODE_PITCH)))
    setDrag({ id: start.id, offset, index })
  }
  return (
    <section aria-label={name} data-testid="quibo-workflow">
      <div
        className="relative"
        style={{ width: graph.width - graph.left, height: graph.height, marginLeft: graph.left }}
      >
        <QuiboWorkflowWires graph={graph} />
        {/* In the saved order also while one is dragged: moving its element would end the drag. */}
        <ol>
          {steps.map(({ id, step }, index) => {
            const dragged = drag?.id === id ? drag : null
            const place = shown.findIndex((entry) => entry.id === id)
            return (
              <QuiboWorkflowStepNode
                key={id}
                step={step}
                next={shown[place + 1]?.step.name ?? ''}
                y={dragged ? dragged.offset : place * NODE_PITCH}
                run={null}
                selected={selected === id}
                dragging={dragged !== null}
                onPress={() => onSelect(id)}
                onPointerDown={(event) => {
                  if (event.button === 0) {
                    press.current = { id, y: event.clientY, from: index, moved: false }
                  }
                }}
                onPointerMove={move}
                onPointerUp={() => {
                  press.current = null
                  if (drag) {
                    onMove(drag.id, drag.index)
                    setDrag(null)
                  }
                }}
                onPointerCancel={() => {
                  press.current = null
                  setDrag(null)
                }}
              />
            )
          })}
        </ol>
        {drag
          ? null
          : shown.map(({ id, step }, index) => (
              <AddHere
                key={id}
                y={index * NODE_PITCH + NODE_HEIGHT + HALF_GAP}
                after={step.name}
                onAdd={(kind) => onAdd(kind, index + 1)}
              />
            ))}
        {dropIndex === null ? null : (
          <div
            aria-hidden
            className="absolute left-0 h-0.5 rounded-full bg-ring"
            style={{ top: dropIndex * NODE_PITCH - HALF_GAP - 1, width: NODE_WIDTH }}
          />
        )}
      </div>
    </section>
  )
}
