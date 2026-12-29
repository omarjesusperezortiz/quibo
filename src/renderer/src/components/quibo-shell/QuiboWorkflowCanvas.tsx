import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import {
  quiboWorkflowGraph,
  type QuiboWorkflow,
  type QuiboWorkflowStep
} from './quibo-workflow-graph'
import type { QuiboWorkflowRun } from './quibo-workflow-run'
import { QuiboWorkflowLane } from './QuiboWorkflowLane'

const MIN_ZOOM = 0.4
const MAX_ZOOM = 1.6
const CANVAS_PADDING = 24

/** A graph's scrolling area, with its zoom. */
export function QuiboWorkflowViewport({
  steps,
  shownRun,
  children
}: React.PropsWithChildren<{
  steps: readonly QuiboWorkflowStep[]
  /** Another one scrolls to the step it is at. */
  shownRun?: string
}>): React.JSX.Element {
  const t = useTranslate()
  const [zoom, setZoom] = useState(1)
  const canvasRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    canvasRef.current
      ?.querySelector('[data-step-phase="current"]')
      ?.scrollIntoView({ block: 'center', inline: 'nearest' })
  }, [shownRun])
  const zoomTo = (next: number): void =>
    setZoom(Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)) * 10) / 10)
  const fit = (): void => {
    const { width, height } = quiboWorkflowGraph(steps)
    const room = canvasRef.current
    if (!room || width === 0) {
      return
    }
    const scale = Math.min(
      1,
      (room.clientWidth - 2 * CANVAS_PADDING) / width,
      (room.clientHeight - 2 * CANVAS_PADDING) / height
    )
    // Rounded down, so the last step never stays cut off.
    zoomTo(Math.floor(scale * 10) / 10)
    canvasRef.current?.scrollTo({ left: 0, top: 0 })
  }
  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={canvasRef}
        role="region"
        aria-label={t('quibo.shell.workflows.canvas', 'Workflow graph')}
        tabIndex={0}
        className="absolute inset-0 overflow-auto bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[20px_20px] outline-none scrollbar-sleek focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div className="mx-auto w-max" style={{ zoom, padding: CANVAS_PADDING }}>
          {children}
        </div>
      </div>
      <div className="absolute right-4 bottom-4 flex items-center rounded-md border border-border bg-card p-0.5">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('quibo.shell.workflows.zoomOut', 'Zoom out')}
          disabled={zoom <= MIN_ZOOM}
          onClick={() => zoomTo(zoom - 0.1)}
        >
          <Minus />
        </Button>
        <span className="w-10 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('quibo.shell.workflows.zoomIn', 'Zoom in')}
          disabled={zoom >= MAX_ZOOM}
          onClick={() => zoomTo(zoom + 0.1)}
        >
          <Plus />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('quibo.shell.workflows.fit', 'Fit to screen')}
          onClick={fit}
        >
          <Maximize />
        </Button>
      </div>
    </div>
  )
}

/** One workflow as a graph, to look at and not to change. */
export function QuiboWorkflowCanvas({
  workflow,
  run,
  onOpenSession
}: {
  workflow: QuiboWorkflow
  run: QuiboWorkflowRun | null
  onOpenSession: (run: QuiboWorkflowRun, stepName: string) => void
}): React.JSX.Element {
  return (
    <QuiboWorkflowViewport steps={workflow.steps} shownRun={run?.ticket.key}>
      <QuiboWorkflowLane workflow={workflow} run={run} onOpenSession={onOpenSession} />
    </QuiboWorkflowViewport>
  )
}
