export const QUIBO_SETUP_STEP_IDS = ['host', 'ticket-source', 'ai-accounts', 'workflow'] as const

export type QuiboSetupStepId = (typeof QUIBO_SETUP_STEP_IDS)[number]

export type QuiboSetupSignals = {
  pairedHostCount: number
  ticketSourceConnected: boolean
  aiAccountDetected: boolean
  workflowCount: number
}

export type QuiboSetupPrefs = {
  dismissed: boolean
  skipped: QuiboSetupStepId[]
}

export type QuiboSetupStepStatus = 'done' | 'skipped' | 'todo'

export type QuiboSetupProgress = {
  status: Record<QuiboSetupStepId, QuiboSetupStepStatus>
  doneCount: number
  total: number
  complete: boolean
  firstTodo: QuiboSetupStepId | null
}

const STORAGE_KEY = 'quibo.setup.v1'

export const DEFAULT_QUIBO_SETUP_PREFS: QuiboSetupPrefs = { dismissed: false, skipped: [] }

function isStepId(value: unknown): value is QuiboSetupStepId {
  return QUIBO_SETUP_STEP_IDS.some((id) => id === value)
}

export function parseQuiboSetupPrefs(raw: string | null): QuiboSetupPrefs {
  if (!raw) {
    return DEFAULT_QUIBO_SETUP_PREFS
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') {
      return DEFAULT_QUIBO_SETUP_PREFS
    }
    const skipped = 'skipped' in parsed ? parsed.skipped : undefined
    return {
      dismissed: 'dismissed' in parsed && parsed.dismissed === true,
      skipped: Array.isArray(skipped) ? [...new Set(skipped.filter(isStepId))] : []
    }
  } catch {
    return DEFAULT_QUIBO_SETUP_PREFS
  }
}

export function readQuiboSetupPrefs(): QuiboSetupPrefs {
  try {
    return parseQuiboSetupPrefs(window.localStorage?.getItem(STORAGE_KEY) ?? null)
  } catch {
    return DEFAULT_QUIBO_SETUP_PREFS
  }
}

export function writeQuiboSetupPrefs(prefs: QuiboSetupPrefs): void {
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Storage can be unavailable (private mode, quota); setup still works for this session.
  }
}

function isStepDone(id: QuiboSetupStepId, signals: QuiboSetupSignals): boolean {
  switch (id) {
    case 'host':
      return signals.pairedHostCount > 0
    case 'ticket-source':
      return signals.ticketSourceConnected
    case 'ai-accounts':
      return signals.aiAccountDetected
    case 'workflow':
      return signals.workflowCount > 0
  }
}

export function getQuiboSetupProgress(
  signals: QuiboSetupSignals,
  prefs: QuiboSetupPrefs
): QuiboSetupProgress {
  // Real signals win over a manual skip so the checklist reflects what is actually connected.
  const statusOf = (id: QuiboSetupStepId): QuiboSetupStepStatus =>
    isStepDone(id, signals) ? 'done' : prefs.skipped.includes(id) ? 'skipped' : 'todo'
  const status: Record<QuiboSetupStepId, QuiboSetupStepStatus> = {
    host: statusOf('host'),
    'ticket-source': statusOf('ticket-source'),
    'ai-accounts': statusOf('ai-accounts'),
    workflow: statusOf('workflow')
  }
  const firstTodo = QUIBO_SETUP_STEP_IDS.find((id) => status[id] === 'todo') ?? null
  return {
    status,
    doneCount: QUIBO_SETUP_STEP_IDS.filter((id) => status[id] !== 'todo').length,
    total: QUIBO_SETUP_STEP_IDS.length,
    complete: firstTodo === null,
    firstTodo
  }
}

export function shouldAutoOpenQuiboSetup(
  progress: QuiboSetupProgress,
  prefs: QuiboSetupPrefs,
  signalsReady: boolean
): boolean {
  return signalsReady && !prefs.dismissed && !progress.complete
}
