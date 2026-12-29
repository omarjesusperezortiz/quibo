import { z } from 'zod'
import { QuiboTicketAnswerSchema, type QuiboTicketAnswers } from '../../shared/quibo/ticket-answers'
import type { QuiboGetTicketAnswersArgs } from '../../shared/rpc-contract/quibo/control-room-params'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { resolveOrg } from './control-room-service'
import { EngineClientError, engineRpc } from './engine-http-client'
import { readOrgEngineToken } from './org-registry'

const EngineAnswersSchema = lazyZodSchema(() => z.array(QuiboTicketAnswerSchema))

export async function getQuiboTicketAnswers(
  { orgName }: QuiboGetTicketAnswersArgs,
  userDataPath?: string
): Promise<QuiboTicketAnswers> {
  const org = await resolveOrg(orgName, userDataPath)
  const token = org && (await readOrgEngineToken(org.engineTokenFile))
  if (!org || !token) {
    return { status: 'unavailable' }
  }
  try {
    return {
      status: 'ready',
      answers: await engineRpc(org.engineUrl, token, 'tickets.answers', EngineAnswersSchema, [])
    }
  } catch (error) {
    return {
      status:
        error instanceof EngineClientError && error.code === 'not-found'
          ? 'needs-update'
          : 'unavailable'
    }
  }
}
