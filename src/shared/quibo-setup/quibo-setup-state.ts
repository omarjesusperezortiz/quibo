/** First-run Quibo setup: the four steps a new install needs before the factory can run tickets. */

export const QUIBO_SETUP_STEP_IDS = [
  'pair-host',
  'ticket-source',
  'ai-accounts',
  'first-workflow'
] as const

export type QuiboSetupStepId = (typeof QUIBO_SETUP_STEP_IDS)[number]

export type QuiboTicketSourceChoice = 'notion' | 'github' | 'jira' | 'linear'

export type QuiboSetupState = {
  /** The wizard opened once on its own; later it opens only on request. */
  wizardShown: boolean
  /** The sidebar checklist is hidden; the wizard stays reachable from the Help menu. */
  dismissed: boolean
  skipped: QuiboSetupStepId[]
  /** Steps the user marked done where Quibo cannot see the result (remote accounts, engine workflows). */
  confirmed: QuiboSetupStepId[]
  ticketSource: QuiboTicketSourceChoice | null
}

export const DEFAULT_QUIBO_SETUP_STATE: QuiboSetupState = {
  wizardShown: false,
  dismissed: false,
  skipped: [],
  confirmed: [],
  ticketSource: null
}

const TICKET_SOURCES: readonly QuiboTicketSourceChoice[] = ['notion', 'github', 'jira', 'linear']

function stepIdsOf(value: unknown): QuiboSetupStepId[] {
  if (!Array.isArray(value)) {
    return []
  }
  return QUIBO_SETUP_STEP_IDS.filter((id) => value.includes(id))
}

export function normalizeQuiboSetupState(value: unknown): QuiboSetupState {
  if (typeof value !== 'object' || value === null) {
    return DEFAULT_QUIBO_SETUP_STATE
  }
  const raw = value as Record<string, unknown>
  return {
    wizardShown: raw.wizardShown === true,
    dismissed: raw.dismissed === true,
    skipped: stepIdsOf(raw.skipped),
    confirmed: stepIdsOf(raw.confirmed),
    ticketSource: TICKET_SOURCES.find((source) => source === raw.ticketSource) ?? null
  }
}

export type QuiboSetupSignals = {
  pairedHostCount: number
  notionMapped: boolean
  githubConnected: boolean
  jiraConnected: boolean
  linearConnected: boolean
  managedAccountCount: number
}

export type QuiboSetupProgress = {
  done: Record<QuiboSetupStepId, boolean>
  doneCount: number
  total: number
  /** First step neither done nor skipped; null once every step is settled. */
  nextStepId: QuiboSetupStepId | null
}

export function computeQuiboSetupProgress(
  state: QuiboSetupState,
  signals: QuiboSetupSignals
): QuiboSetupProgress {
  const confirmed = (id: QuiboSetupStepId): boolean => state.confirmed.includes(id)
  // GitHub counts only when chosen: gh is signed in on most dev machines without meaning "my tickets live there".
  const githubChosen = state.ticketSource === 'github' && signals.githubConnected
  const done: Record<QuiboSetupStepId, boolean> = {
    'pair-host': signals.pairedHostCount > 0 || confirmed('pair-host'),
    'ticket-source':
      signals.notionMapped || signals.jiraConnected || signals.linearConnected || githubChosen,
    'ai-accounts': signals.managedAccountCount > 0 || confirmed('ai-accounts'),
    'first-workflow': confirmed('first-workflow')
  }
  const doneCount = QUIBO_SETUP_STEP_IDS.filter((id) => done[id]).length
  const nextStepId =
    QUIBO_SETUP_STEP_IDS.find((id) => !done[id] && !state.skipped.includes(id)) ?? null
  return { done, doneCount, total: QUIBO_SETUP_STEP_IDS.length, nextStepId }
}
