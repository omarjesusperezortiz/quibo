import {
  EngineError,
  type EngineContext,
  type RunOutcome,
  type RunRequest,
  type SessionState
} from '../../contracts'
import type { Broker } from '../../broker'
import { BrokerWaitsError, WAITS_FOR_APP } from '../../broker/broker-waits-error'
import { deliverRun, unconfirmedRun } from './deliver-branch'
import { headCommit } from './git-workspace'
import { createOrcaCli, defaultOrcaCli, defaultQuiboUserDataPath, type Exec } from './orca-cli'
import { orcaRunnerOptions } from './runner-options'
import { probeTerminal } from './session-inspection'
import { createSessionRecords, type SessionRecord } from './session-records'

export type RunnerContext = Pick<EngineContext, 'config'> & {
  definitions: Pick<EngineContext['definitions'], 'enabled'>
  /** Filled in after this factory ran. */
  broker?: Broker
}

/** What agents in a terminal and in Claude cloud share: records, workspaces and delivery. */
export function createRunnerTools(context: RunnerContext, exec: Exec) {
  // Claim checks cannot be persisted, so only this process's own runs can push.
  const claimChecks = new Map<string, RunRequest>()

  function setup() {
    const options = orcaRunnerOptions.parse(context.config.options.orcaRunner)
    const userDataPath =
      options.userDataPath || process.env.ORCA_USER_DATA_PATH || defaultQuiboUserDataPath()
    return {
      options,
      userDataPath,
      records: createSessionRecords(options.stateDir),
      cli: createOrcaCli(options.cliPath ?? defaultOrcaCli(), exec, userDataPath)
    }
  }

  async function probe(record: SessionRecord): Promise<SessionState> {
    if (record.closed) {
      return 'dead'
    }
    if (record.cloud) {
      // Nothing here runs it: it ends when the engine has its result.
      return record.result ? 'dead' : 'live'
    }
    try {
      return await probeTerminal(setup().cli, record)
    } catch {
      return 'cannot-tell'
    }
  }

  async function close(record: SessionRecord): Promise<void> {
    const { cli, records } = setup()
    if (!record.closed && record.terminalHandle) {
      await cli.closeTerminal(record.terminalHandle)
      record.closed = true
      await records.write(record)
    }
  }

  /** Refuses unless any earlier agent in this ticket's workspace is finished or proven gone. */
  async function releaseEarlier(ticketId: string): Promise<SessionRecord | null> {
    let reusable: SessionRecord | null = null
    for (const record of await setup().records.all()) {
      if (record.ticketId !== ticketId || record.cleaned) {
        continue
      }
      const state = await probe(record)
      if (state !== 'dead') {
        if (!record.result) {
          throw new EngineError('invalid', `an earlier agent for this ticket is ${state}`)
        }
        await close(record)
      }
      reusable = record
    }
    return reusable
  }

  /** `exec`, or while the organisation's switch is on, one that reaches GitHub through Quibo. */
  const execFor = async (
    who: string,
    { repo }: RunRequest['project'],
    branch: string | null
  ): Promise<Exec> => {
    const scope = { who, repository: repo, workspacePath: null, branch }
    return (await context.broker?.execFor(exec, scope)) ?? exec
  }

  /** Null while the work waits for Quibo to be open; the next look tries again. */
  async function finish(record: SessionRecord, summary: string): Promise<RunOutcome | null> {
    const request = claimChecks.get(record.id)
    if (record.kind === 'folder' || !record.branch) {
      return { kind: 'done', cost: 0, summary }
    }
    if (!request || !(await request.holdsClaim())) {
      return unconfirmedRun(summary, 0)
    }
    const guarded = await execFor(record.id, request.project, record.branch)
    // Kept before anything is sent: a try that is cut short may already have merged the base in.
    if (guarded !== exec && !record.finished) {
      const commit = await headCommit(exec, record.workspacePath)
      record.finished = { summary, commit }
      await setup().records.write(record)
    }
    const delivery = deliverRun(guarded, {
      workspacePath: record.workspacePath,
      branch: record.branch,
      options: setup().options,
      ticket: request.ticket,
      step: request.step,
      summary,
      cost: 0,
      ...(record.finished ? { endedAt: record.finished.commit } : {})
    })
    return delivery.catch(async (error: unknown) => {
      if (!(error instanceof BrokerWaitsError)) {
        throw error
      }
      await request.reportWaiting?.(WAITS_FOR_APP)
      return null
    })
  }

  return { context, exec, claimChecks, setup, probe, close, releaseEarlier, execFor, finish }
}

export type RunnerTools = ReturnType<typeof createRunnerTools>
