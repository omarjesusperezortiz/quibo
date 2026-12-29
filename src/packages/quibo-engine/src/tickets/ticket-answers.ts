import type { Queryable, TicketAnswer } from '../contracts'

export const ANSWERED = 'ticket.answered'
const LATEST = 50

type Row = {
  id: string
  ticket_id: string
  number: number
  title: string
  question: string | null
  body: string
  created_at: Date
}

export async function ticketAnswers(db: Queryable): Promise<TicketAnswer[]> {
  const rows = await db.query<Row>(
    `SELECT m.id, m.ticket_id, t.number, t.title, e.data->>'question' AS question, m.body, m.created_at
     FROM events e
     JOIN messages m ON m.id = e.data->>'messageId'
     JOIN tickets t ON t.id = m.ticket_id
     WHERE e.type = $1 ORDER BY e.sequence DESC LIMIT $2`,
    [ANSWERED, LATEST]
  )
  return rows.map((row) => ({
    id: row.id,
    ticketId: row.ticket_id,
    ticketNumber: Number(row.number),
    ticketTitle: row.title,
    question: row.question,
    answer: row.body,
    answeredAt: row.created_at.toISOString()
  }))
}
