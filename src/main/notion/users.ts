import type { NotionListUsersResult, NotionUser } from '../../shared/notion/notion-task-source'
import { notionErrorMessage } from './client'
import { readNotionToken } from './credential-store'
import { NotionApiError } from './notion-api-error'
import { collectNotionPages, notionRequest } from './notion-request'

type NotionUserResult = {
  id?: unknown
  type?: unknown
  name?: unknown
  person?: unknown
  bot?: { owner?: { type?: unknown; user?: NotionUserResult } } | null
}

function toUser(value: NotionUserResult | undefined): NotionUser | null {
  return typeof value?.id === 'string' && typeof value.name === 'string' && value.name
    ? { id: value.id, name: value.name }
    : null
}

/** People in the workspace, plus the integration owner as "me". Emails are never returned. */
export async function listNotionUsers(): Promise<NotionListUsersResult> {
  try {
    const token = await readNotionToken()
    if (!token) {
      throw new NotionApiError('Notion is not connected.')
    }
    const [{ results, truncated }, self] = await Promise.all([
      collectNotionPages<NotionUserResult>(token, '/v1/users'),
      notionRequest<NotionUserResult>(token, '/v1/users/me')
    ])
    const users = results.flatMap((user) => (user.type === 'person' ? (toUser(user) ?? []) : []))
    const owner = self.bot?.owner
    const me = owner?.type === 'user' ? toUser(owner.user) : null
    return { ok: true, users, me, truncated }
  } catch (error) {
    return { ok: false, error: notionErrorMessage(error, 'Could not load Notion people.') }
  }
}
