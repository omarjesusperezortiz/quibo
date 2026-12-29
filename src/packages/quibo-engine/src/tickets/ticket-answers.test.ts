import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TEST_DSN_ENV, type Actor, type EngineContext } from '../contracts'
import { createDatabase } from '../db'
import {
  createTemporaryDatabase,
  type TemporaryDatabase
} from '../db/__fixtures__/temporary-database'
import { createEventStore, createTicketService } from '.'

const PERSON: Actor = { kind: 'person', memberId: 'owner', machineId: null, role: 'owner' }
const VIEWER: Actor = { ...PERSON, role: 'viewer' }
const CLOUD: Actor = { kind: 'machine', memberId: null, machineId: 'm', role: 'cloud-runner' }

describe.skipIf(!process.env[TEST_DSN_ENV])('answers to agents', () => {
  let temp: TemporaryDatabase
  let context: EngineContext

  beforeEach(async () => {
    temp = await createTemporaryDatabase()
    await temp.db.migrate()
    await temp.db.query(`
      INSERT INTO members (id, name, role) VALUES ('owner', 'Owner', 'owner');
      INSERT INTO projects (id, name) VALUES ('web', 'Web'), ('api', 'API');
      INSERT INTO tickets (id, project_id, title) VALUES
        ('a', 'web', 'A'), ('b', 'api', 'B');
      UPDATE tickets SET status = 'needs-owner', reason = 'Which price?' WHERE id = 'a'`)
    const partial = {
      config: { dsn: temp.dsn, host: '127.0.0.1', port: 0, runner: 'fake', options: {} },
      clock: { now: () => new Date('2026-01-01T00:00:00Z') }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the rest is assigned below
    context = partial as unknown as EngineContext
    context.db = createDatabase(context)
    context.events = createEventStore(context)
    context.tickets = createTicketService(context)
  })

  afterEach(async () => {
    await context.db.close()
    await temp.drop()
  })

  it('keeps each answer with its question, the newest first, apart from comments', async () => {
    const { tickets } = context
    await tickets.comment(PERSON, 'a', 'Just a note')
    const first = await tickets.answer(PERSON, 'a', 'The old one')
    await tickets.answer(PERSON, 'b', 'Nobody asked')
    expect(await tickets.answers(PERSON)).toMatchObject([
      { ticketId: 'b', question: null, answer: 'Nobody asked' },
      { id: first.id, ticketTitle: 'A', question: 'Which price?', answer: 'The old one' }
    ])
    // The next agent reads the answer among the comments.
    const comments = (await tickets.comments(PERSON, 'a')).map(({ body }) => body)
    expect(comments.sort()).toEqual(['Just a note', 'The old one'])
    await expect(tickets.answer(VIEWER, 'a', 'No')).rejects.toMatchObject({ code: 'forbidden' })
    await expect(tickets.answers(CLOUD)).rejects.toMatchObject({ code: 'forbidden' })
    expect(await tickets.answers(PERSON)).toHaveLength(2)
  })
})
