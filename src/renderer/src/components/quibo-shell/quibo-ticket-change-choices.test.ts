import { expect, it } from 'vitest'
import { changesToPick } from './quibo-ticket-change-choices'

const pull = (n: number): string => `https://github.com/acme/web/pull/${n}`
const question = {
  environmentId: null,
  orgName: 'Acme',
  ticketId: 't1',
  title: 'Checkout',
  workspaceId: 'w1',
  prUrl: pull(1)
}

it('compares each pull request once, and never mixes their diagrams', () => {
  const pulls = [{ url: pull(1) }, { url: pull(2) }, { url: pull(2) }, { url: null }]
  const choices = changesToPick(question, pulls)
  expect(choices.map(({ prUrl, workspaceId }) => [prUrl, workspaceId])).toEqual([
    [pull(1), 'w1'],
    [pull(2), null]
  ])
  expect(new Set(choices.map(({ ticketId }) => ticketId)).size).toBe(2)
})
