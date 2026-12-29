import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { COLUMNS, pipelinePhases } from './quibo-pipeline-plugin'

/** A step of the ticket's own workflow, or one of the general phases where that is not known. */
export type PipelineTrackStep = { kind: 'step' | 'phase'; name: string }

/** The ticket's way through its steps: what is behind it, where it is, and what is ahead. */
export type PipelineTrack = {
  passed: number
  /** Null once the ticket goes no further. */
  current: PipelineTrackStep | null
  next: PipelineTrackStep | null
  /** Steps after the next one. */
  later: number
  total: number
}

type TrackRow = Pick<
  QuiboPipelineRow,
  'place' | 'phase' | 'workflowName' | 'prState' | 'cancelled' | 'external' | 'section'
>

/** Null when nobody knows how far the ticket is. */
export function pipelineTrack(row: TrackRow): PipelineTrack | null {
  if (row.external?.phase === 'unknown') {
    return null
  }
  const { place } = row
  const known = place && !row.external && place.index < place.steps.length ? place : null
  const phases = known ? [] : pipelinePhases(row)
  const steps: PipelineTrackStep[] = known
    ? known.steps.map(({ name }) => ({ kind: 'step', name }))
    : phases.map(({ id }) => ({ kind: 'phase', name: id }))
  const index = known ? known.index : phases.findIndex((phase) => phase.index === row.phase)
  const total = steps.length
  if (row.section === 'finished') {
    return { passed: row.cancelled ? index : total, current: null, next: null, later: 0, total }
  }
  return {
    passed: index,
    current: steps[index],
    next: steps[index + 1] ?? null,
    later: Math.max(0, total - index - 2),
    total
  }
}

export const PIPELINE_SECTIONS = ['needs-you', 'working', 'not-started', 'finished'] as const
export type PipelineSection = (typeof PIPELINE_SECTIONS)[number]

/** The one place the Board lists the ticket. */
export function pipelineSection({
  kind,
  external,
  card,
  held,
  phase,
  run,
  prState,
  place,
  cloudSession,
  ranBefore
}: Pick<
  QuiboPipelineRow,
  'kind' | 'external' | 'card' | 'held' | 'phase' | 'run' | 'prState' | 'place' | 'cloudSession'
> & {
  /** An agent already worked on it, so a pause does not make it new again. */
  ranBefore: boolean
}): PipelineSection {
  if (kind.state === 'finished') {
    return 'finished'
  }
  if (external) {
    return external.phase === 'queued' ? 'not-started' : 'working'
  }
  if (card.needsHuman) {
    return 'needs-you'
  }
  if (held) {
    return 'not-started'
  }
  if (cloudSession?.live?.state === 'waiting') {
    return 'needs-you'
  }
  // The engine also calls a ticket queued while it waits for GitHub halfway its workflow.
  const queued = COLUMNS[phase].id === 'queued' && !run && prState === null && !place?.index
  return queued && !ranBefore ? 'not-started' : 'working'
}
