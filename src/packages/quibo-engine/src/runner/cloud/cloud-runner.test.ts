import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { RunRequest } from '../../contracts'
import { execProcess, type Exec } from '../orca/orca-cli'
import type { CloudApp, CloudRun } from './cloud-app'
import { createCloudRunnerWith } from './cloud-runner'

const ID = 'session_01AbCdEfGh'
let root: string
let checkout: string
let cloud: string
let run: CloudRun | null
let launched: Parameters<CloudApp['launch']>[0][]
let setup: string

function git(cwd: string, ...args: string[]): string {
  const identity = ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid']
  return execFileSync('git', [...identity, ...args], { cwd, encoding: 'utf8' }).trim()
}

/** Real git; only the Orca CLI is replaced. */
const exec: Exec = async (program, args, cwd) => {
  if (program === 'git') {
    return execProcess(program, args, cwd)
  }
  const worktree = { id: 'w1', path: checkout, branch: 'refs/heads/work' }
  const results: Record<string, unknown> = {
    'repo add': {},
    'worktree list': { worktrees: [] },
    'worktree create': { worktree }
  }
  return {
    code: 0,
    stdout: JSON.stringify({ ok: true, result: results[args.slice(0, 2).join(' ')] })
  }
}

const app: CloudApp = {
  setup: async () => setup,
  launch: async (session) => {
    launched.push(session)
    is('starting', 1)
  },
  run: async () => run
}

function is(state: string, since: number, extra: object = {}): void {
  run = { id: ID, branch: 'claude/work-1', live: { state, since, ...extra } }
}

const runner = () => {
  const options = { orcaRunner: { stateDir: join(root, 'state'), pollMs: 5 } }
  const config = { dsn: '', host: '127.0.0.1', port: 0, runner: 'orca' as const, options }
  return createCloudRunnerWith(
    { config, definitions: { enabled: async () => [] } },
    exec,
    () => app
  )
}

const request: RunRequest = {
  ticket: {
    id: 't1',
    number: 1,
    projectId: 'p1',
    title: 'Add a page',
    body: 'With a title',
    status: 'running',
    priority: 0,
    version: 1,
    workflowName: null,
    reason: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  },
  project: { id: 'p1', name: 'p', repo: '', folder: null },
  step: { name: 'build', needsApproval: false, runsOn: 'claude-cloud' },
  claimNumber: 1,
  holdsClaim: async () => true
}

function pushFromCloud(message: string): void {
  git(cloud, 'commit', '--allow-empty', '-m', message)
  git(cloud, 'push', 'origin', 'HEAD:claude/work-1')
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'cloud-runner-'))
  const repo = join(root, 'repo')
  checkout = join(root, 'checkout')
  cloud = join(root, 'cloud')
  request.project.repo = repo
  git(root, 'init', '--bare', '-b', 'main', 'remote.git')
  git(root, 'clone', join(root, 'remote.git'), repo)
  git(repo, 'config', 'user.name', 't')
  git(repo, 'config', 'user.email', 't@example.invalid')
  git(repo, 'commit', '--allow-empty', '-m', 'first')
  git(repo, 'push', 'origin', 'HEAD:main')
  git(repo, 'worktree', 'add', '-b', 'work', checkout)
  git(checkout, 'commit', '--allow-empty', '-m', 'earlier step')
  run = null
  launched = []
  setup = 'installed'
})

afterEach(() => rm(root, { recursive: true, force: true }))

describe('a Claude cloud step', () => {
  it('starts from the pushed ticket branch and brings the session work back to it', async () => {
    const host = runner()
    const session = await host.start(request)
    expect(launched).toMatchObject([{ ticket: 'T-1' }])
    // The cloud clones GitHub, so the earlier step has to be there already.
    git(root, 'clone', '-b', 'work', join(root, 'remote.git'), cloud)
    expect(git(cloud, 'log', '-1', '--format=%s')).toBe('earlier step')
    pushFromCloud('cloud work')
    is('idle', 2)
    expect(await host.outcome(session)).toMatchObject({
      kind: 'done',
      summary: expect.stringContaining('- cloud work')
    })
    expect(git(checkout, 'log', '-1', '--format=%s', 'origin/work')).toBe('cloud work')
  })

  it('waits for a person, across a restart, and goes on when the session does', async () => {
    const session = await runner().start(request)
    is('waiting', 5, { tool: 'Bash', command: 'touch x' })
    const asked = await runner().outcome(session)
    expect(asked).toMatchObject({
      kind: 'blocked',
      question: expect.stringContaining('Allow Bash: touch x?')
    })
    const host = runner()
    await host.adopt!(request)
    expect(await host.outcome(session)).toMatchObject({
      askedAt: asked.kind === 'blocked' && asked.askedAt
    })
    expect(await host.answer!(session)).toBe('waiting')
    is('running', 6)
    expect(await host.answer!(session)).toBe('moved-on')
  })

  it('asks instead of passing the step when the session pushed nothing', async () => {
    const host = runner()
    const session = await host.start(request)
    is('idle', 2)
    expect(await host.outcome(session)).toMatchObject({
      kind: 'blocked',
      question: expect.stringContaining('without pushing any commits')
    })
    expect(await host.answer!(session)).toBe('waiting')
    // It was messaged and finished between two looks.
    is('idle', Number.MAX_SAFE_INTEGER)
    expect(await host.answer!(session)).toBe('moved-on')
  })

  it('never starts a second session for the same run', async () => {
    is('running', 1)
    await runner().start(request)
    expect(launched).toHaveLength(0)
  })

  it('refuses a repository whose sessions do not report', async () => {
    setup = 'missing'
    await expect(runner().start(request)).rejects.toThrow('does not tell Quibo')
    expect(launched).toHaveLength(0)
  })
})
