import type React from 'react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboStepKind } from './quibo-workflow-draft'
import { STEP_KIND_ICONS, STEP_KINDS, stepKindText } from './quibo-workflow-step-text'

const DRAG_DISTANCE = 4

/** The kinds of steps, to press or to drag into the graph. */
export function QuiboWorkflowPalette({
  onAdd,
  onDrag,
  onDrop
}: {
  onAdd: (kind: QuiboStepKind) => void
  /** Where the pointer is, or null once the drag is over. */
  onDrag: (at: { x: number; y: number } | null) => void
  onDrop: (kind: QuiboStepKind, at: { x: number; y: number }) => void
}): React.JSX.Element {
  const t = useTranslate()
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const move = (event: React.PointerEvent): void => {
    const start = press.current
    if (!start || event.buttons === 0) {
      return
    }
    const { clientX: x, clientY: y } = event
    start.moved = start.moved || Math.hypot(x - start.x, y - start.y) > DRAG_DISTANCE
    if (start.moved) {
      onDrag({ x, y })
    }
  }
  return (
    <div
      role="toolbar"
      aria-label={t('quibo.shell.workflows.addStep', 'Add a step')}
      className="flex items-center gap-1.5 border-b border-border px-4 py-1.5 text-xs text-muted-foreground"
    >
      <span className="mr-1">{t('quibo.shell.workflows.add', 'Add')}</span>
      {STEP_KINDS.map((kind) => {
        const Icon = STEP_KIND_ICONS[kind]
        const { label, hint } = stepKindText(kind, t)
        return (
          <Button
            key={kind}
            variant="outline"
            size="xs"
            title={hint}
            className="cursor-grab touch-none"
            onPointerDown={(event) => {
              if (event.button === 0) {
                event.currentTarget.setPointerCapture(event.pointerId)
                press.current = { x: event.clientX, y: event.clientY, moved: false }
              }
            }}
            onPointerMove={move}
            onPointerUp={(event) => {
              if (press.current?.moved) {
                onDrop(kind, { x: event.clientX, y: event.clientY })
                onDrag(null)
              }
            }}
            onPointerCancel={() => {
              press.current = null
              onDrag(null)
            }}
            onClick={() => {
              const dragged = press.current?.moved
              press.current = null
              if (!dragged) {
                onAdd(kind)
              }
            }}
          >
            <Icon />
            {label}
          </Button>
        )
      })}
      <span className="ml-auto truncate">
        {t('quibo.shell.workflows.dragHint', 'Drag a step to move it, or drag a new one in.')}
      </span>
    </div>
  )
}
