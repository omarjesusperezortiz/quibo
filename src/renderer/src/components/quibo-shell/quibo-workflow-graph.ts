import type { QuiboOrgWorkflow } from '../../../../shared/quibo/org-workflows'

export type QuiboWorkflow = QuiboOrgWorkflow
export type QuiboWorkflowStep = QuiboWorkflow['steps'][number]

/** The workflow's own switch, null when it follows the organisation's. */
export const ownSwitch = (workflow: QuiboWorkflow | undefined) =>
  typeof workflow?.autoStart === 'boolean'
    ? ({ status: 'ready', enabled: workflow.autoStart } as const)
    : null

export const NODE_WIDTH = 240
export const NODE_HEIGHT = 108
const GAP = 40
/** From the top of one step to the top of the next. */
export const NODE_PITCH = NODE_HEIGHT + GAP
const ARC_STEP = 20

export type QuiboWorkflowGraph = {
  width: number
  /** The part of the width before the steps, for the lines that go past some. */
  left: number
  height: number
  nodes: { step: QuiboWorkflowStep; key: string; y: number }[]
  /** SVG paths, each ending in an arrow. */
  forward: { key: string; path: string }[]
  /** From a step to one further down than the next. */
  jumps: { key: string; path: string }[]
  returns: { key: string; path: string }[]
}

/** Whether the step after this one can come right after it. */
const goesToNext = ({ kind, goesTo }: QuiboWorkflowStep): boolean =>
  kind === 'decision' || goesTo === undefined

/** The steps from top to bottom, with the way back of each step beside them. */
export function quiboWorkflowGraph(steps: readonly QuiboWorkflowStep[]): QuiboWorkflowGraph {
  const y = (index: number): number => index * NODE_PITCH
  const middle = NODE_WIDTH / 2
  const back = steps
    .map((step, from) => ({ from, to: steps.findIndex(({ name }) => name === step.returnsTo) }))
    .filter(({ from, to }) => to !== -1 && to < from)
    // Shorter ways back run closer to the steps, so none crosses a longer one's line.
    .sort((a, b) => a.from - a.to - (b.from - b.to))
  const jumps = steps
    .map(({ goesTo }, from) => ({ from, to: steps.findIndex(({ name }) => name === goesTo) }))
    .filter(({ from, to }) => to > from)
    .sort((a, b) => a.to - a.from - (b.to - b.from))
  const left = jumps.length > 0 ? (jumps.length + 1) * ARC_STEP : 0
  return {
    left,
    width: left + NODE_WIDTH + (back.length > 0 ? (back.length + 1) * ARC_STEP : 0),
    height: steps.length === 0 ? 0 : y(steps.length - 1) + NODE_HEIGHT,
    nodes: steps.map((step, index) => ({ step, key: `${index}:${step.name}`, y: y(index) })),
    forward: steps.slice(1).flatMap((step, index) =>
      goesToNext(steps[index])
        ? [
            {
              key: `${index}:${step.name}`,
              path: `M ${middle} ${y(index) + NODE_HEIGHT} V ${y(index + 1) - 2}`
            }
          ]
        : []
    ),
    jumps: jumps.map(({ from, to }, order) => {
      const far = (order + 1) * ARC_STEP
      const start = y(from) + NODE_HEIGHT / 2 + 12
      const inside = jumps.slice(0, order).filter((other) => other.to === to).length
      const end = y(to) + NODE_HEIGHT / 2 - 12 + inside * 12
      return {
        key: `${from}:${to}`,
        path: `M 0 ${start} H ${8 - far} q -8 0 -8 8 V ${end - 8} q 0 8 8 8 H -2`
      }
    }),
    returns: back.map(({ from, to }, order) => {
      const far = NODE_WIDTH + (order + 1) * ARC_STEP
      const start = y(from) + NODE_HEIGHT / 2 - 12
      // The longest way back into a step ends highest, outside the shorter ones.
      const inside = back.slice(0, order).filter((other) => other.to === to).length
      const end = y(to) + NODE_HEIGHT / 2 + 12 - inside * 12
      return {
        key: `${from}:${to}`,
        path: `M ${NODE_WIDTH} ${start} H ${far - 8} q 8 0 8 -8 V ${end + 8} q 0 -8 -8 -8 H ${NODE_WIDTH + 2}`
      }
    })
  }
}
