import { describe, expect, it } from 'vitest'
import type { QuiboCloudSession } from '../../../../shared/quibo/cloud-session'
import type { QuiboComputerOption } from './quibo-shell-types'
import { listSessions } from './quibo-session-list'
import type { QuiboComputerCloudSession, QuiboTicketWorker } from './quibo-ticket-workers'

const computer: QuiboComputerOption = {
  id: 'builder',
  label: 'Builder',
  subtitle: '',
  target: { kind: 'environment', environmentId: 'builder' },
  online: true,
  connection: 'connected',
  transport: 'tailnet',
  isLocal: false,
  address: null
}

const cloud = (
  id: string,
  overrides: Partial<QuiboCloudSession> = {},
  owner: QuiboComputerCloudSession['owner'] = 'org'
): QuiboComputerCloudSession => ({
  computer,
  owner,
  session: {
    id,
    ticket: null,
    status: 'open',
    branch: null,
    prNumber: null,
    projectPath: '/work/shop',
    recordedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
})

const worker = (entry: QuiboComputerCloudSession): QuiboTicketWorker => ({
  key: entry.session.id,
  place: 'cloud',
  computerName: 'Builder',
  waiting: false,
  ownerUnknown: false,
  claim: null,
  session: null,
  cloud: entry
})

describe('listSessions', () => {
  it('puts a cloud session that needs permission first and under Need you', () => {
    const waiting = cloud('waiting', {
      live: { state: 'waiting', since: 0, events: [] }
    })
    const list = listSessions([], [worker(cloud('busy')), worker(waiting)], [])
    expect(list.open.map(({ key }) => key)).toEqual(['waiting', 'busy'])
    expect(list.needsYou.map(({ key }) => key)).toEqual(['waiting'])
  })

  it('leaves the finished sessions of another organisation out', () => {
    const list = listSessions(
      [],
      [],
      [
        cloud('old', { status: 'merged' }),
        cloud('new', { status: 'closed', recordedAt: '2026-01-02T00:00:00Z' }),
        cloud('theirs', { status: 'merged' }, 'other'),
        cloud('open')
      ]
    )
    expect(list.finished.map(({ key }) => key)).toEqual(['cloud:builder:new', 'cloud:builder:old'])
  })
})
