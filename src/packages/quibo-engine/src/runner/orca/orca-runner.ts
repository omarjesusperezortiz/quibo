import { setTimeout as delay } from 'node:timers/promises'
import { EngineError, type RunnerHost, type RunOutcome } from '../../contracts'
import { stopSessionLeftovers } from '../leftover-processes'
import { keepResult } from '../session-usage'
import { askOwner, endWaits, recordCalls } from '../waiting-agent'
import { answerOf } from './agent-answer'
import { cleanupSession } from './cleanup-session'
import { createAppCheck } from './app-open'
import type { Exec } from './orca-cli'
import { rememberPaneSession, type FindPaneSession } from './pane-session'
import { launchTicket } from './launch-ticket'
import { createRunnerTools, type RunnerContext } from './runner-tools'
import type { SessionRecord } from './session-records'
import { agentRows, inspect, readTail, type SilentSince } from './session-inspection'
import { sessionId } from './session-id'
import { agentOf, toSession } from './session-view'
import { crashedRun, interruptedRun, waitingRun } from './agent-question'
import { usageLimitOutcome } from './usage-limit-message'

export function createOrcaRunnerWith(
  context: RunnerContext,
  exec: Exec,
  findPaneSession: FindPaneSession = async () => null
): RunnerHost {
  const silentSince: SilentSince = new Map()
  const settling = new Map<string, Promise<RunOutcome | null>>()
  const { claimChecks, setup, probe, close, releaseEarlier, execFor, finish } = createRunnerTools(
    context,
    exec
  )

  const rememberSession = (record: SessionRecord) =>
    rememberPaneSession(setup(), record, findPaneSession)

  const stopLeftovers = (record: SessionRecord | null) =>
    stopSessionLeftovers(record, { exec, records: setup().records, probe })

  /** Null while the run is still going, or while nothing can be proven. */
  async function settle(record: SessionRecord): Promise<RunOutcome | null> {
    if (record.finished) {
      return finish(record, record.finished.summary)
    }
    const state = await probe(record)
    const worktrees = await agentRows(setup().cli)
    if (!worktrees) {
      return null
    }
    const agent = agentOf(worktrees, record)
    const limited = usageLimitOutcome(
      agent?.lastAssistantMessage ?? '',
      new Date(),
      setup().options.hostTimeZone
    )
    if (limited && ['done', 'blocked', 'waiting'].includes(agent!.state)) {
      return limited
    }
    if (agent?.state === 'done' && (agent.prompt || agent.lastAssistantMessage)) {
      return agent.interrupted
        ? interruptedRun(agent)
        : finish(record, agent.lastAssistantMessage ?? '')
    }
    if (agent?.state === 'blocked' || agent?.state === 'waiting') {
      // Nothing can answer an exited terminal.
      return state === 'dead' ? waitingRun(agent) : askOwner(setup(), record, agent)
    }
    if (agent) {
      await endWaits(setup(), record)
    }
    return state === 'dead' ? crashedRun(agent) : null
  }

  /** Concurrent callers share one settle so the branch is pushed once. */
  function settleOnce(record: SessionRecord): Promise<RunOutcome | null> {
    const running = settling.get(record.id)
    if (running) {
      return running
    }
    const { records, options } = setup()
    const attempt = rememberSession(record)
      .then(() => settle(record))
      .then((result) => result && keepResult(records, record, result, 'orca', options.agent))
      .finally(() => settling.delete(record.id))
    settling.set(record.id, attempt)
    return attempt
  }

  return {
    canStart: createAppCheck(() => setup().cli),

    async start(request) {
      const { records } = setup()
      if (!(await request.holdsClaim())) {
        throw new EngineError('claim-lost', 'the claim is no longer held')
      }
      const startedAt = Date.now()
      const record = {
        ...(await launchTicket(request, { context, exec, execFor, releaseEarlier, ...setup() })),
        startedAt
      }
      await records.write(record)
      claimChecks.set(record.id, request)
      return toSession(record)
    },

    async adopt(request) {
      const record = await setup().records.read(sessionId('orca', request))
      if (!record || record.cleaned) {
        return null
      }
      // Held in memory only, and without it finished work is never pushed.
      claimChecks.set(record.id, request)
      return toSession(record)
    },

    async outcome(session) {
      const { records, options } = setup()
      for (;;) {
        const record = await records.read(session.id)
        if (!record) {
          throw new EngineError('not-found', `unknown session ${session.id}`)
        }
        if (record.result) {
          return record.result
        }
        const result = await settleOnce(record)
        if (result) {
          return result
        }
        await delay(options.pollMs)
      }
    },

    ...recordCalls(setup, 'orca', async (record) =>
      answerOf(await probe(record), await agentRows(setup().cli), record)
    ),

    async state(session) {
      const record = await setup().records.read(session.id)
      return record ? probe(record) : 'cannot-tell'
    },

    async inspect(session) {
      const record = await setup().records.read(session.id)
      return record
        ? inspect(setup().cli, record, silentSince)
        : { workspace: 'unknown', lastProgressAt: null }
    },

    async tail(session) {
      return readTail(setup().cli, await setup().records.read(session.id))
    },

    async sessions() {
      return (await setup().records.all()).filter((record) => !record.cleaned).map(toSession)
    },

    async stopLeftovers(session) {
      await stopLeftovers(await setup().records.read(session.id))
    },

    async stop(session) {
      const { records, options } = setup()
      const record = await records.read(session.id)
      if (!record) {
        throw new EngineError('not-found', `unknown session ${session.id}`)
      }
      await rememberSession(record)
      if ((await probe(record)) !== 'dead') {
        if (!record.terminalHandle) {
          throw new EngineError('offline', 'cannot confirm the agent stopped')
        }
        await close(record)
      }
      const stopped: RunOutcome = { kind: 'crash', cost: 0, reason: 'stopped' }
      await keepResult(records, record, stopped, 'orca', options.agent)
      await stopLeftovers(record)
    },

    cleanup: (session) => cleanupSession(session, { ...setup(), exec, probe, close })
  }
}
