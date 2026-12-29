import { z } from 'zod'
import { QuiboAgentSessionSchema, type QuiboAgentSessions } from '../../shared/quibo/agent-sessions'
import type { QuiboGetAgentSessionsArgs } from '../../shared/rpc-contract/quibo/control-room-params'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { resolveOrg } from './control-room-service'
import { EngineClientError, engineRpc } from './engine-http-client'
import { readOrgEngineToken } from './org-registry'

const EngineSessionsSchema = lazyZodSchema(() => z.array(QuiboAgentSessionSchema))

export async function getQuiboAgentSessions(
  { orgName, ticketId }: QuiboGetAgentSessionsArgs,
  userDataPath?: string
): Promise<QuiboAgentSessions> {
  const org = await resolveOrg(orgName, userDataPath)
  const token = org && (await readOrgEngineToken(org.engineTokenFile))
  if (!org || !token) {
    return { status: 'unavailable' }
  }
  try {
    const query = ticketId ? { ticketId } : {}
    return {
      status: 'ready',
      sessions: await engineRpc(org.engineUrl, token, 'budget.sessions', EngineSessionsSchema, [
        query
      ])
    }
  } catch (error) {
    // Only the call itself can be missing: an unknown ticket has no sessions.
    return {
      status:
        error instanceof EngineClientError && error.code === 'not-found'
          ? 'needs-update'
          : 'unavailable'
    }
  }
}
