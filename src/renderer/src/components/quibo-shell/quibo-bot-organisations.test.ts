import { expect, it } from 'vitest'
import { showsIn, type QuiboBotPlace } from './quibo-bot-organisations'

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
