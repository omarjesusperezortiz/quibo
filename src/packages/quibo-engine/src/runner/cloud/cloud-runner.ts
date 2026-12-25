import { setTimeout as delay } from 'node:timers/promises'
import {
  EngineError,
  type EngineContext,
  type RunnerHost,
  type RunOutcome,
  type RunRequest
} from '../../contracts'
import { BrokerWaitsError, WAITS_FOR_APP } from '../../broker/broker-waits-error'
import { prepareWorkspace } from '../orca/launch-ticket'
import { headCommit, pushBranch } from '../orca/git-workspace'
import { execProcess, type Exec } from '../orca/orca-cli'
import { createRunnerTools, type RunnerContext } from '../orca/runner-tools'
import { sessionId, sessionRun } from '../orca/session-id'
import type { SessionRecord } from '../orca/session-records'
import { promptFor, toSession } from '../orca/session-view'
import { keepResult } from '../session-usage'
import { recordCalls } from '../waiting-agent'
import { connectCloudApp, type CloudApp, type CloudRun } from './cloud-app'
import { takeCloudWork } from './cloud-work'

const RUNNER = 'claude-cloud'
const DEFAULT_MODEL = 'sonnet'

const CLOUD_RULE =
  'You work in Claude cloud, on a branch of your own that starts from the ticket branch. Commit ' +
  'your work and push your branch before you finish. Do not open a pull request: Quibo merges ' +
  'your branch into the ticket branch and opens it.'

const urlOf = ({ id }: CloudRun): string => `https://claude.ai/code/${id}`

/** What a session needs from a person before it goes on, or null. */
function needOf(run: CloudRun): string | null {
  const { state, tool, command } = run.live ?? {}
  switch (state) {
    case 'waiting':
      return `Allow ${tool ?? 'a tool'}${command ? `: ${command}` : ''}? Only claude.ai can approve it: ${urlOf(run)}`
    case 'error':
      return `The cloud session stopped with an error. Message it or relaunch it: ${urlOf(run)}`
    case 'never-started':
      return `The cloud session never started. Relaunch it: ${urlOf(run)}`
    case undefined:
    default:
      return null
  }
}

/** Runs a step as a Claude cloud session. The CLI cannot stop one, so stopping only lets go of it. */
export function createCloudRunnerWith(
  context: RunnerContext,
  exec: Exec,
  connect: (userDataPath: string) => CloudApp
): RunnerHost {
  const tools = createRunnerTools(context, exec)
  const { claimChecks, setup, execFor, finish } = tools
  const app = () => connect(setup().userDataPath)
  const host = () => ({
    records: setup().records,
    options: { permissionGraceMs: 0, agent: 'claude' }
  })

  async function save(record: SessionRecord, waiting: SessionRecord['waiting']): Promise<void> {
    record.waiting = waiting
    const latest = await setup().records.read(record.id)
    if (latest) {
      await setup().records.write({ ...latest, waiting })
    }
  }

  async function ask(record: SessionRecord, question: string, since: number): Promise<RunOutcome> {
    const { waiting } = record
    if (waiting?.question !== question || since > waiting.since) {
      await save(record, { question, since: Date.now() })
    }
    return {
      kind: 'blocked',
      cost: 0,
      reason: 'needs input',
      question,
      askedAt: record.waiting!.since
    }
  }

  /** Null while there is nothing to say yet. */
  async function settle(record: SessionRecord): Promise<RunOutcome | null> {
    if (record.finished) {
      return finish(record, record.finished.summary)
    }
    // The app may be closed; the session goes on without it.
    const run = await app()
      .run(record.id)
      .catch(() => null)
    if (!run?.live) {
      return null
    }
    const need = needOf(run)
    if (need) {
      return ask(record, need, run.live.since)
    }
    const request = claimChecks.get(record.id)
    if (run.live.state !== 'idle' || !request || !record.cloud || !record.branch) {
      if (record.waiting) {
        await save(record, undefined)
      }
      return null
    }
    try {
      const taken = await takeCloudWork(await execFor(record.id, request.project, record.branch), {
        workspacePath: record.workspacePath,
        remote: setup().options.remote,
        base: record.cloud.base,
        branch: run.branch
      })
      return 'problem' in taken
        ? await ask(
            record,
            `${taken.problem} Message it or relaunch it: ${urlOf(run)}`,
            run.live.since
          )
        : await finish(record, `Built by a Claude cloud session: ${urlOf(run)}\n\n${taken.commits}`)
    } catch (error) {
      if (!(error instanceof BrokerWaitsError)) {
        throw error
      }
      await request.reportWaiting?.(WAITS_FOR_APP)
      return null
    }
  }

  async function launch(id: string, request: RunRequest): Promise<SessionRecord> {
    const { project, step, ticket } = request
    if (!project.repo) {
      throw new EngineError('invalid', 'a Claude cloud step needs a project with a repository')
    }
    const { workspace } = await prepareWorkspace(id, request, { ...tools, ...setup() })
    const { path, branch } = workspace
    const status = await app().setup(path)
    if (status !== 'installed') {
      throw new EngineError(
        'invalid',
        status === 'unavailable'
          ? 'Quibo could not read the repository on GitHub'
          : 'this repository does not tell Quibo what its cloud sessions do; add that with New cloud session on the ticket'
      )
    }
    if (!branch) {
      throw new EngineError('invalid', 'the ticket has no branch')
    }
    // Claude cloud clones GitHub, so what it starts from has to be there.
    const guarded = await execFor(id, project, branch)
    const pushError = await pushBranch(guarded, path, setup().options.remote, branch)
    const base = await headCommit(exec, path)
    if (pushError !== null || !base) {
      throw new EngineError('invalid', `the ticket branch could not be pushed: ${pushError ?? ''}`)
    }
    if (!(await request.holdsClaim())) {
      throw new EngineError('claim-lost', 'the claim is no longer held')
    }
    // An engine that stopped right after the launch must not start a second session.
    if (!(await app().run(id))) {
      await app().launch({
        projectPath: path,
        prompt: promptFor(request, CLOUD_RULE),
        model: step.model ?? DEFAULT_MODEL,
        ticket: `T-${ticket.number}`,
        enginePort: context.config.port,
        title: step.name,
        runId: id
      })
    }
    return {
      id,
      ticketId: ticket.id,
      run: sessionRun(request),
      kind: 'repo',
      workspacePath: path,
      worktreeId: workspace.selector.replace(/^id:/, ''),
      branch,
      terminalHandle: null,
      paneKey: null,
      cloud: { base },
      startedAt: Date.now()
    }
  }

  const known = async (id: string): Promise<SessionRecord> => {
    const record = await setup().records.read(id)
    if (!record) {
      throw new EngineError('not-found', `unknown session ${id}`)
    }
    return record
  }

  return {
    async start(request) {
      const record = await launch(sessionId('cloud', request), request)
      await setup().records.write(record)
      claimChecks.set(record.id, request)
      return toSession(record)
    },

    async adopt(request) {
      const record = await setup().records.read(sessionId('cloud', request))
      if (!record || record.cleaned) {
        return null
      }
      claimChecks.set(record.id, request)
      return toSession(record)
    },

    async outcome(session) {
      const { records, options } = setup()
      for (;;) {
        const record = await known(session.id)
        const result = record.result ?? (await settle(record))
        if (result) {
          return keepResult(records, record, result, RUNNER, 'claude')
        }
        await delay(options.pollMs)
      }
    },

    ...recordCalls(host, RUNNER, async (record) => {
      const run = await app()
        .run(record.id)
        .catch(() => null)
      if (!run?.live) {
        return 'waiting'
      }
      const { question, since = 0 } = record.waiting ?? {}
      const need = needOf(run)
      const same = need
        ? need === question
        : // It still has to push its work.
          run.live.state === 'idle' && question?.includes(run.id)
      return same && run.live.since <= since ? 'waiting' : 'moved-on'
    }),

    state: async (session) => tools.probe(await known(session.id)),

    inspect: async () => ({ workspace: 'unknown', lastProgressAt: null }),

    tail: async () => null,

    // The runner on this computer keeps both kinds of record.
    sessions: async () => [],

    async stop(session) {
      const stopped: RunOutcome = { kind: 'crash', cost: 0, reason: 'stopped' }
      await keepResult(setup().records, await known(session.id), stopped, RUNNER, 'claude')
    },

    cleanup: async () => null
  }
}

export const createCloudRunner = (context: EngineContext): RunnerHost =>
  createCloudRunnerWith(context, execProcess, connectCloudApp)
