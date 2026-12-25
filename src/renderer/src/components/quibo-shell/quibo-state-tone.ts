import type { QuiboExternalPhase } from '../../../../shared/quibo/external-ticket-schema'
import type { NormalizedStatusCategory } from '../task-page/split-list/types'
import { COLUMNS } from './quibo-pipeline-plugin'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import type { PipelineGroup } from './quibo-pipeline-status'

/** What a state means to the person looking at it; one colour each. */
export type QuiboStateTone =
  | 'active'
  | 'waiting'
  | 'problem'
  | 'elsewhere'
  | 'background'
  | 'neutral'

export const STATE_TEXT: Record<QuiboStateTone, string> = {
  active: 'text-[#34d399]',
  waiting: 'text-[#fbbf24]',
  problem: 'text-[#f87171]',
  elsewhere: 'text-[#60a5fa]',
  background: 'text-[#a78bfa]',
  neutral: 'text-[#a1a1aa]'
}

export function phaseTone(id: string): QuiboStateTone {
  switch (id) {
    case 'spec':
    case 'in-progress':
    case 'done':
      return 'active'
    case 'review':
      return 'waiting'
    default:
      return 'neutral'
  }
}

export function externalPhaseTone(phase: QuiboExternalPhase): QuiboStateTone {
  switch (phase) {
    case 'spec':
    case 'implementation':
      return 'elsewhere'
    case 'verification':
    case 'review':
    case 'merge':
    case 'deploy':
      return 'waiting'
    case 'done':
      return 'active'
    case 'queued':
    case 'unknown':
      return 'neutral'
  }
}

const GROUP_TONES: Record<PipelineGroup, QuiboStateTone> = {
  running: 'active',
  'needs-review': 'waiting',
  stuck: 'problem',
  merged: 'active'
}

type StateRow = Pick<
  QuiboPipelineRow,
  'phase' | 'group' | 'cancelled' | 'held' | 'waiting' | 'external'
>

export function pipelineRowTone({
  phase,
  group,
  cancelled,
  held,
  waiting,
  external
}: StateRow): QuiboStateTone {
  if (cancelled) {
    return 'neutral'
  }
  if (external) {
    return externalPhaseTone(external.phase)
  }
  if (held || (waiting && group !== 'stuck')) {
    return 'waiting'
  }
  return group ? GROUP_TONES[group] : phaseTone(COLUMNS[phase].id)
}

/** The status an engine gives an agent; it may be one this build does not know. */
export function agentStatusTone(status: string): QuiboStateTone {
  switch (status) {
    case 'running':
    case 'dispatched':
      return 'active'
    case 'paused':
    case 'blocked-quota':
      return 'waiting'
    case 'error':
      return 'problem'
    default:
      return 'neutral'
  }
}

/** A Notion card's own status. */
export function cardStatusTone(
  category: NormalizedStatusCategory,
  blocked: boolean
): QuiboStateTone {
  if (blocked) {
    return 'problem'
  }
  switch (category) {
    case 'in_progress':
      return 'elsewhere'
    case 'in_review':
      return 'waiting'
    case 'done':
      return 'active'
    case 'todo':
    case 'cancelled':
    case 'other':
      return 'neutral'
  }
}
