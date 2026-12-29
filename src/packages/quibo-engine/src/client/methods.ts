import type { EngineOperations } from '../contracts'

/** What a client can ask an engine; the type fails when a call is missing. */
export const METHODS: { [G in keyof EngineOperations]: Record<keyof EngineOperations[G], true> } = {
  tickets: {
    list: true,
    get: true,
    create: true,
    createInternal: true,
    link: true,
    mirror: true,
    update: true,
    comment: true,
    comments: true,
    answer: true,
    answers: true,
    history: true,
    outcomes: true,
    repeatedFailures: true
  },
  members: {
    list: true,
    add: true,
    setRole: true,
    remove: true,
    createLogin: true,
    projects: true,
    addProject: true
  },
  claims: { claim: true, heartbeat: true, release: true, holds: true, get: true, list: true },
  machines: {
    list: true,
    get: true,
    register: true,
    issueToken: true,
    revokeToken: true,
    setRunAgents: true,
    setOwnerKey: true,
    remove: true,
    seen: true
  },
  workflows: { list: true, get: true, save: true, setOverride: true },
  definitions: { list: true, get: true, save: true, setDisabled: true },
  approvals: { list: true, request: true, decide: true, allowMachineOnce: true },
  autoStart: { get: true, set: true },
  broker: { status: true, take: true, check: true },
  budget: {
    list: true,
    set: true,
    record: true,
    spend: true,
    usage: true,
    sessions: true,
    mayClaim: true
  },
  doctor: { limits: true, setLimits: true },
  goals: {
    list: true,
    create: true,
    addMilestone: true,
    link: true,
    measure: true,
    setClosed: true
  },
  evaluations: { start: true },
  dispatcher: { launch: true, waitingToSync: true },
  recovery: { cancel: true, remove: true },
  reconciler: { run: true },
  orca: {
    status: true,
    listBots: true,
    createBot: true,
    deleteBot: true,
    listAutomations: true,
    createAutomation: true,
    deleteAutomation: true,
    readQuota: true
  }
}
