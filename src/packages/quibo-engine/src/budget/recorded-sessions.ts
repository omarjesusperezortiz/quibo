import type { Queryable, RecordedSession, RecordedSessionsQuery } from '../contracts'

type Row = {
  session_uid: string
  ticket_id: string
  number: number
  title: string
  machine_id: string
  name: string
  kind: 'computer' | 'cloud'
  step: string
  agent: string
  agent_session_id: string | null
  models: string[]
  started_at: Date | null
  ended_at: Date
}

/** A session has one usage row per model. */
export async function recordedSessions(
  db: Queryable,
  { ticketId, limit }: RecordedSessionsQuery
): Promise<RecordedSession[]> {
  const rows = await db.query<Row>(
    `SELECT u.session_uid, u.ticket_id, t.number, t.title, u.machine_id, m.name, m.kind,
       min(u.step) AS step, min(u.agent) AS agent, min(u.agent_session_id) AS agent_session_id,
       coalesce(array_agg(u.model ORDER BY u.model) FILTER (WHERE u.model IS NOT NULL), '{}') AS models,
       min(u.started_at) AS started_at, max(coalesce(u.ended_at, u.recorded_at)) AS ended_at
     FROM session_usage u
     JOIN tickets t ON t.id = u.ticket_id
     JOIN machines m ON m.id = u.machine_id
     WHERE ($1::text IS NULL OR u.ticket_id = $1)
     GROUP BY u.session_uid, u.ticket_id, t.number, t.title, u.machine_id, m.name, m.kind
     ORDER BY ended_at DESC, u.session_uid LIMIT $2`,
    [ticketId ?? null, limit]
  )
  return rows.map((row) => ({
    id: row.session_uid,
    ticketId: row.ticket_id,
    ticketNumber: Number(row.number),
    ticketTitle: row.title,
    machineId: row.machine_id,
    machineName: row.name,
    machineKind: row.kind,
    step: row.step,
    agent: row.agent,
    agentSessionId: row.agent_session_id,
    models: row.models,
    startedAt: row.started_at?.toISOString() ?? null,
    endedAt: row.ended_at.toISOString()
  }))
}
