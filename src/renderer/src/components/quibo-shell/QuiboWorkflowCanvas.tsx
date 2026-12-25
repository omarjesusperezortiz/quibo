import type React from 'react'
import { useRef, useState } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { quiboWorkflowGraph, type QuiboWorkflow } from './quibo-workflow-graph'
import type { QuiboWorkflowRun } from './quibo-workflow-run'
import { QuiboWorkflowLane } from './QuiboWorkflowLane'

const MIN_ZOOM = 0.4
const MAX_ZOOM = 1.6
const CANVAS_PADDING = 24

/** Every workflow of the organisation on one canvas, to look at and not to change. */
export function QuiboWorkflowCanvas({
  workflows,
  runsOf,
  focusedTicket = null,
  onOpenSession
}: {
  workflows: readonly QuiboWorkflow[]
  runsOf: (workflow: QuiboWorkflow) => readonly QuiboWorkflowRun[]
  focusedTicket?: string | null
  onOpenSession: (run: QuiboWorkflowRun, stepName: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [zoom, setZoom] = useState(1)
  const canvasRef = useRef<HTMLDivElement>(null)
  const zoomTo = (next: number): void =>
    setZoom(Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)) * 10) / 10)
  const fit = (): void => {
    const width = Math.max(...workflows.map(({ steps }) => quiboWorkflowGraph(steps).width), 1)
    const room = (canvasRef.current?.clientWidth ?? 0) - 2 * CANVAS_PADDING
    // Rounded down, so the last step never stays cut off.
    zoomTo(Math.min(1, Math.floor((room / width) * 10) / 10))
    canvasRef.current?.scrollTo({ left: 0, top: 0 })
  }
  if (workflows.length === 0) {
    return (
      <p role="status" className="p-5 text-xs text-muted-foreground">
        {t('quibo.shell.orgPages.noWorkflows', 'The engine has no workflows.')}
      </p>
    )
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
        <div className="flex w-max flex-col gap-10" style={{ zoom, padding: CANVAS_PADDING }}>
          {workflows.map((workflow) => (
            <QuiboWorkflowLane
              key={workflow.name}
              workflow={workflow}
              runs={runsOf(workflow)}
              focusedTicket={focusedTicket}
              onOpenSession={onOpenSession}
            />
          ))}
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
          aria-label={t('quibo.shell.workflows.fit', 'Fit to width')}
          onClick={fit}
        >
          <Maximize />
        </Button>
      </div>
    </div>
  )
}
