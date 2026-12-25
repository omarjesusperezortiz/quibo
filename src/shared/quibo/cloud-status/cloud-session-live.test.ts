import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cloudSessionLive, CloudSessionEventSchema } from './cloud-session-live'

/** Real hook events of two cloud sessions, cut down to what Quibo's reporter sends. */
const reported = readFileSync(
  join(import.meta.dirname, 'cloud-session-events.fixture.jsonl'),
  'utf8'
)
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
const eventsOf = (session: string) =>
  reported.filter((e) => e.session === session).map((e) => CloudSessionEventSchema.parse(e))

const work = eventsOf('work')
const asks = eventsOf('asks')
const LAUNCHED = Date.UTC(2026, 11, 25, 9, 28, 40)
const at = (time: string): number => Date.parse(`2026-12-25T${time}Z`)
/** The state as it was seen at a time of that day. */
const seenAt = (events: typeof work, time: string) =>
  cloudSessionLive(
    events.filter((event) => event.at <= at(time)),
    LAUNCHED,
    at(time)
  )

describe('cloudSessionLive', () => {
  it('follows a real session through its work', () => {
    expect(seenAt(work, '09:28:45').state).toBe('starting')
    expect(seenAt(work, '09:28:50').state).toBe('starting')
    expect(seenAt(work, '09:28:58')).toMatchObject({
      state: 'running',
      since: work[1].at,
      tool: 'Bash',
      command: 'git status -sb && ls -la && (git checkout claude/hello-txt-c'
    })
    // Right after a stop a hook may start it again.
    expect(seenAt(work, '09:29:05').state).toBe('running')
    expect(seenAt(work, '09:29:30').state).toBe('idle')
    // It stopped while a command it left behind still ran.
    expect(seenAt(work, '09:34:30').state).toBe('background')
    expect(seenAt(work, '09:35:44').state).toBe('running')
    expect(seenAt(work, '09:36:30').state).toBe('idle')
    // The stop hook at 09:38:05 made it go on.
    expect(seenAt(work, '09:38:12').state).toBe('running')
    expect(seenAt(work, '09:39:00').state).toBe('idle')
  })

  it('waits for the owner until the next tool or stop, whatever else is reported', () => {
    const waiting = { state: 'waiting', tool: 'Bash', command: 'touch ask-me.txt' }
    expect(seenAt(asks, '09:46:41')).toMatchObject(waiting)
    // Its permission_prompt notification came six seconds later.
    expect(seenAt(asks, '12:00:00')).toMatchObject(waiting)
    const answered = { event: 'PostToolUse', at: at('12:00:01'), tool: 'Bash' }
    expect(seenAt([...asks, answered], '12:00:02').state).toBe('running')
  })

  it('says a session never started two minutes after its launch', () => {
    expect(cloudSessionLive([], LAUNCHED, LAUNCHED + 119_000).state).toBe('starting')
    expect(cloudSessionLive([], LAUNCHED, LAUNCHED + 121_000).state).toBe('never-started')
  })

  it('reports a failed turn, and orders events that arrive out of order', () => {
    const failed = { event: 'StopFailure', at: at('09:40:00') }
    expect(seenAt([failed, ...work], '09:41:00').state).toBe('error')
  })
})
