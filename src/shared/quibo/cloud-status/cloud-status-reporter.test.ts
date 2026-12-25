import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  CLOUD_STATUS_SCRIPT,
  CloudStatusFileSchema,
  cloudStatusFile,
  withCloudStatusHooks
} from './cloud-status-reporter'

const SESSION = '01AbCdEfGhJkMnPqRsTuVwXy'
const FAKE_TOKEN = `ghp_${'a1B2'.repeat(9)}`

// The script only ever runs in Claude's Linux containers.
describe.skipIf(process.platform === 'win32')('the reporter script', () => {
  let dir: string
  let checkout: string
  const git = (...args: string[]): string =>
    execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim()

  const hook = (input: object, session = SESSION, env: Record<string, string> = {}): void => {
    execFileSync('python3', [join(dir, 'reporter.py')], {
      input: JSON.stringify(input),
      env: {
        PATH: process.env.PATH,
        TMPDIR: dir,
        CLAUDE_PROJECT_DIR: checkout,
        CLAUDE_CODE_REMOTE: 'true',
        CLAUDE_CODE_REMOTE_SESSION_ID: `cse_${session}`,
        ...env
      }
    })
  }
  const reported = (session = SESSION) =>
    CloudStatusFileSchema.parse(
      JSON.parse(
        git(
          '--git-dir',
          join(dir, 'origin.git'),
          'show',
          `hook-status:${cloudStatusFile(`session_${session}`)}`
        )
      )
    )

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'quibo-cloud-reporter-'))
    checkout = join(dir, 'checkout')
    mkdirSync(checkout)
    writeFileSync(join(dir, 'reporter.py'), CLOUD_STATUS_SCRIPT)
    execFileSync('git', ['init', '-q', '--bare', join(dir, 'origin.git')])
    git('init', '-q', '-b', 'claude/task-a')
    git('remote', 'add', 'origin', join(dir, 'origin.git'))
    writeFileSync(join(checkout, 'draft.txt'), 'not committed')
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('publishes only the event, the tool and the start of the command, without secrets', () => {
    hook({
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: {
        command: `GH_TOKEN=${FAKE_TOKEN} curl https://sam:hunter2@example.com --password hunter2\nsecond line`
      }
    })
    hook({ hook_event_name: 'UserPromptSubmit', prompt: 'a private prompt' })
    hook({
      hook_event_name: 'Stop',
      last_assistant_message: 'a private answer',
      background_tasks: [{ type: 'shell', status: 'running' }]
    })
    const { branch, events } = reported()
    expect(branch).toBe('claude/task-a')
    expect(events.map(({ at: _at, ...event }) => event)).toEqual([
      {
        event: 'PreToolUse',
        tool: 'Bash',
        command: 'GH_TOKEN=[redacted] curl https://[redacted]@example.com --password [redacted]'
      },
      { event: 'UserPromptSubmit' },
      { event: 'Stop', background: true }
    ])
    expect(git('status', '--porcelain')).toBe('?? draft.txt')
  })

  it('keeps the files of other sessions on the branch', () => {
    const other = '01ZyXwVuTsRqPnMkJhGfEdCb'
    hook({ hook_event_name: 'Stop', background_tasks: [] }, other)
    expect(reported(other).events).toMatchObject([{ event: 'Stop', background: false }])
    expect(reported().events).toHaveLength(3)
  })

  it('does nothing outside a cloud session, or for an id it does not know', () => {
    const before = git('ls-remote', 'origin')
    hook({ hook_event_name: 'Stop' }, SESSION, { CLAUDE_CODE_REMOTE: '' })
    hook({ hook_event_name: 'Stop' }, '../../escape')
    expect(git('ls-remote', 'origin')).toBe(before)
  })
})

describe('withCloudStatusHooks', () => {
  it('keeps the settings and hooks that are there, and adds its own once', () => {
    const mine = { hooks: [{ type: 'command', command: 'echo mine' }] }
    const once = withCloudStatusHooks(
      JSON.stringify({ permissions: { ask: ['Bash(touch:*)'] }, hooks: { Stop: [mine] } })
    )
    const settings = JSON.parse(once)
    expect(settings.permissions).toEqual({ ask: ['Bash(touch:*)'] })
    expect(settings.hooks.Stop).toHaveLength(2)
    expect(settings.hooks.Stop[0]).toEqual(mine)
    expect(withCloudStatusHooks(once)).toBe(once)
    expect(JSON.parse(withCloudStatusHooks(null)).hooks.PermissionRequest).toHaveLength(1)
  })

  it('refuses settings it cannot read', () => {
    expect(() => withCloudStatusHooks('{ // comment\n}')).toThrow()
    expect(() => withCloudStatusHooks('{"hooks": []}')).toThrow()
  })
})
