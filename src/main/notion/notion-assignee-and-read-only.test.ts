import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'
import { setMainHttpClient } from '../network/http-client'
import { RuntimeNotionCommands } from '../runtime/integrations/notion/runtime-notion-commands'
import { createFakeNotionApi, FAKE_NOTION_TOKEN } from './fake-notion-api.test-fixture'

const mapping = {
  dataSourceId: 'ds-1',
  dataSourceName: 'Tracker',
  statusPropertyId: 'st',
  assigneePropertyId: 'own',
  priorityPropertyId: null,
  statusBuckets: { 'opt-todo': 'todo' as const },
  assigneeUserId: 'user-ada',
  readOnly: false
}

let home: string

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'orca-notion-assignee-'))
  vi.stubEnv('HOME', home)
  vi.stubEnv('USERPROFILE', home)
  const flip = (bytes: Buffer) => Buffer.from(bytes.map((byte) => byte ^ 0x5a))
  setSecretStore({
    isEncryptionAvailable: () => true,
    encryptString: (plain) => flip(Buffer.from(plain)),
    decryptString: (cipher) => flip(cipher).toString(),
    describeProtectionGap: () => null
  })
})

afterEach(() => {
  setMainHttpClient(null)
  _resetSecretStoreForTests()
  vi.unstubAllEnvs()
  rmSync(home, { recursive: true, force: true })
})

function connectWith(route: Parameters<typeof createFakeNotionApi>[0]['route']) {
  const api = createFakeNotionApi({ route })
  setMainHttpClient(api.client)
  return { api, notion: new RuntimeNotionCommands() }
}

it('limits the task query to the chosen assignee, combined with title search', async () => {
  const queries: unknown[] = []
  const { notion } = connectWith((pathname, { body }) => {
    if (pathname === '/v1/data_sources/ds-1/query') {
      queries.push(body)
      return { object: 'list', results: [], has_more: false, next_cursor: null }
    }
    return undefined
  })
  await notion.notionConnect({ token: FAKE_NOTION_TOKEN })
  await notion.notionSetTaskMapping({ repoId: null, mapping })

  await notion.notionListTasks({ repoId: null })
  await notion.notionListTasks({ repoId: null, query: 'parser' })

  expect(queries).toEqual([
    {
      page_size: 50,
      sorts: expect.any(Array),
      filter: { property: 'own', people: { contains: 'user-ada' } }
    },
    {
      page_size: 50,
      sorts: expect.any(Array),
      filter: {
        and: [
          { property: 'title', title: { contains: 'parser' } },
          { property: 'own', people: { contains: 'user-ada' } }
        ]
      }
    }
  ])
})

it('refuses status changes and comments on a read-only database without writing to Notion', async () => {
  const { api, notion } = connectWith((pathname) =>
    pathname === '/v1/data_sources/ds-1'
      ? {
          properties: {
            st: {
              id: 'st',
              name: 'Stage',
              type: 'status',
              status: { options: [{ id: 'opt-todo', name: 'Backlog' }], groups: [] }
            }
          }
        }
      : undefined
  )
  await notion.notionConnect({ token: FAKE_NOTION_TOKEN })
  await notion.notionSetTaskMapping({ repoId: null, mapping: { ...mapping, readOnly: true } })

  const status = await notion.notionUpdateTaskStatus({
    repoId: null,
    pageId: 'task-1',
    optionId: 'opt-todo'
  })
  const comment = await notion.notionAddTaskComment({
    repoId: null,
    pageId: 'task-1',
    body: 'Synthetic note'
  })

  expect(status).toEqual({ ok: false, error: 'This Notion database is read-only in Quibo.' })
  expect(comment).toEqual({ ok: false, error: 'This Notion database is read-only in Quibo.' })
  expect(api.writes).toEqual([])
})

it('lists workspace people as options, marks the integration owner as me and returns no emails', async () => {
  const { notion } = connectWith((pathname) =>
    pathname === '/v1/users'
      ? {
          object: 'list',
          results: [
            {
              object: 'user',
              id: 'user-ada',
              type: 'person',
              name: 'Ada',
              person: { email: 'ada@example.test' }
            },
            { object: 'user', id: 'bot-1', type: 'bot', name: 'Some bot' }
          ],
          has_more: false,
          next_cursor: null
        }
      : undefined
  )
  await notion.notionConnect({ token: FAKE_NOTION_TOKEN })

  const result = await notion.notionListUsers()

  expect(result).toEqual({
    ok: true,
    users: [{ id: 'user-ada', name: 'Ada' }],
    me: { id: 'fake-owner-id', name: 'Fake Owner' },
    truncated: false
  })
  expect(JSON.stringify(result)).not.toContain('@example.test')
})
