import { expect, it } from 'vitest'
import { movedBots, showsIn, type QuiboBotPlace } from './quibo-bot-organisations'

const orgs = ['Acme', 'Globex']
const shows = (place: QuiboBotPlace, names = orgs): string[] =>
  names.filter((name) => showsIn(place, name, names))

it('hides a bot only where it is known to be another organisation’s', () => {
  expect(shows({ kind: 'org', name: 'Acme' })).toEqual(['Acme'])
  expect(shows({ kind: 'none' })).toEqual(orgs)
  expect(shows({ kind: 'unknown' })).toEqual(orgs)
  // Its organisation was removed: it must not be lost.
  expect(shows({ kind: 'org', name: 'Gone' })).toEqual(orgs)
  expect(shows({ kind: 'loading' })).toEqual([])
  expect(shows({ kind: 'loading' }, ['Acme'])).toEqual(['Acme'])
})

it('knows where a bot was before, only while its new self is there', () => {
  const answer = (moved: Record<string, string>) =>
    ({ status: 'ready', organisations: {}, moved }) as const
  const organisations = new Map([
    ['local', answer({ old: 'new', lost: 'deleted' })],
    ['runtime:mini', answer({})]
  ] as const)
  const old = { hostId: 'local', id: 'old' } as const
  const lost = { hostId: 'local', id: 'lost' } as const
  const moved = { hostId: 'runtime:mini', id: 'new' } as const
  expect([...movedBots([old, lost, moved], organisations)]).toEqual([['new', old]])
})
