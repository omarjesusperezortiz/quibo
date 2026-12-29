import type React from 'react'
import { useId } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import {
  quiboWorkflowGraph,
  type QuiboWorkflow,
  type QuiboWorkflowGraph
} from './quibo-workflow-graph'
import { stepRun, type QuiboWorkflowRun } from './quibo-workflow-run'
import { QuiboWorkflowStepNode } from './QuiboWorkflowStepNode'

/** The lines between the steps and the dashed ways back. */
export function QuiboWorkflowWires({ graph }: { graph: QuiboWorkflowGraph }): React.JSX.Element {
  const id = useId()
  return (
    <svg
      aria-hidden
      width={graph.width - graph.left}
      height={graph.height}
      className="absolute inset-0 overflow-visible text-muted-foreground"
      fill="none"
      stroke="currentColor"
    >
      <defs>
        <marker
          id={`${id}-arrow`}
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M1 1 7 4 1 7" fill="none" stroke="currentColor" />
        </marker>
      </defs>
      {[...graph.forward, ...graph.jumps].map(({ path }) => (
        <path key={path} d={path} markerEnd={`url(#${id}-arrow)`} />
      ))}
      {graph.returns.map(({ key, path }) => (
        <path key={key} d={path} strokeDasharray="4 4" markerEnd={`url(#${id}-arrow)`} />
      ))}
    </svg>
  )
}

/** The steps of one workflow, and how far the shown ticket is in them. */
export function QuiboWorkflowLane({
  workflow,
  run,
  onOpenSession
}: {
  workflow: QuiboWorkflow
  run: QuiboWorkflowRun | null
  onOpenSession: (run: QuiboWorkflowRun, stepName: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const graph = quiboWorkflowGraph(workflow.steps)
  return (
    <section aria-label={workflow.name} data-testid="quibo-workflow">
      <div
        className="relative"
        style={{ width: graph.width - graph.left, height: graph.height, marginLeft: graph.left }}
      >
        <QuiboWorkflowWires graph={graph} />
        <ol>
          {graph.nodes.map(({ step, key, y }, index) => {
            const state = run ? stepRun(run, step, index, t) : null
            return (
              <QuiboWorkflowStepNode
                key={key}
                step={step}
                next={workflow.steps[index + 1]?.name ?? ''}
                y={y}
                run={state}
                onPress={run && state?.cloud ? () => onOpenSession(run, step.name) : null}
              />
            )
          })}
        </ol>
      </div>
    </section>
  )
}
