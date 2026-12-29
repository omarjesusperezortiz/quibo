import { randomUUID } from 'node:crypto'
import {
  EngineError,
  type Actor,
  type EngineContext,
  type Id,
  type Message,
  type Queryable,
  type Ticket,
  type TicketService
} from '../contracts'
import { redactSecrets } from '../redaction'
import { forbid, requireMultiLine, requireText, requireWrite } from './access'
import { ANSWERED, ticketAnswers } from './ticket-answers'

type MessageRow = {
  id: string
  ticket_id: string
  author_id: string | null
  body: string
  created_at: Date
}

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    authorId: row.author_id,
    body: row.body,
    createdAt: row.created_at.toISOString()
  }
}

/** What people and agents wrote on a ticket, and which of it answers a question. */
export function createTicketMessages(
  context: EngineContext,
  readable: (actor: Actor, ticketId: Id) => Promise<Ticket>
): Pick<TicketService, 'comment' | 'comments' | 'answer' | 'answers'> {
  async function add(
    tx: Queryable,
    actor: Actor,
    ticketId: Id,
    body: string,
    id: Id
  ): Promise<{ message: Message; question: string | null }> {
    requireMultiLine(requireText(body, 'body'), 'body')
    const now = context.clock.now()
    await requireWrite(tx, actor, ticketId, now)
    const [ticket] = await tx.query<{ status: Ticket['status']; reason: string | null }>(
      'SELECT status, reason FROM tickets WHERE id = $1',
      [ticketId]
    )
    if (!ticket) {
      throw new EngineError('not-found', 'No such ticket')
    }
    const question = ticket.status === 'needs-owner' ? ticket.reason : null
    const [row] = await tx.query<MessageRow>(
      `INSERT INTO messages (id, ticket_id, author_id, body, created_at)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING RETURNING *`,
      [id, ticketId, actor.memberId, redactSecrets(body), now]
    )
    if (!row) {
      const [first] = await tx.query<MessageRow>('SELECT * FROM messages WHERE id = $1', [id])
      return { message: toMessage(first), question }
    }
    const message = toMessage(row)
    await context.events.append(tx, {
      ticketId,
      author: actor,
      type: 'ticket.commented',
      data: { messageId: message.id }
    })
    return { message, question }
  }

  return {
    comment: (actor, ticketId, body, id = randomUUID()) =>
      context.db.transaction(async (tx) => (await add(tx, actor, ticketId, body, id)).message),
    answer: (actor, ticketId, body) =>
      context.db.transaction(async (tx) => {
        const { message, question } = await add(tx, actor, ticketId, body, randomUUID())
        await context.events.append(tx, {
          ticketId,
          author: actor,
          type: ANSWERED,
          data: { messageId: message.id, question }
        })
        return message
      }),
    async answers(actor) {
      if (actor.role === 'cloud-runner') {
        forbid('A cloud runner only sees its own tickets')
      }
      return ticketAnswers(context.db)
    },
    async comments(actor, ticketId) {
      await readable(actor, ticketId)
      const rows = await context.db.query<MessageRow>(
        'SELECT * FROM messages WHERE ticket_id = $1 ORDER BY created_at, id',
        [ticketId]
      )
      return rows.map(toMessage)
    }
  }
}
