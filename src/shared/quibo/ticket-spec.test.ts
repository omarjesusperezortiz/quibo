import { expect, it } from 'vitest'
import { findSpecFile, isRepositoryPath, ticketFolder } from './ticket-spec'

it('finds the document to approve and leaves tests and code out', () => {
  expect(findSpecFile(['src/cart.spec.ts', 'README.md', 'src/planet.md'])).toBeNull()
  expect(findSpecFile(['docs/plan-ET-1.md', 'docs/ET-1-spec.md'])).toBe('docs/ET-1-spec.md')
  expect(findSpecFile(['specs/checkout.md', 'plans/checkout.html'])).toBe('plans/checkout.html')
})

it('refuses paths outside the repository', () => {
  expect(isRepositoryPath('docs/spec.md')).toBe(true)
  for (const path of ['../spec.md', 'docs/../../spec.md', '/etc/spec.md', 'C:\\spec.md', '']) {
    expect(isRepositoryPath(path)).toBe(false)
  }
})

it('reads only the folder named after the ticket', () => {
  const folder = '/Users/a/work/tasks/AB-12'
  expect(ticketFolder(`Notion: https://n.example/x\nherdr: ${folder}`, 'AB-12')).toBe(folder)
  expect(ticketFolder(`Read these:\n- ${folder}/briefs\n- ${folder}/research.md`, 'AB-12')).toBe(
    folder
  )
  for (const body of [
    'herdr: /Users/a/work/tasks/AB-123',
    'herdr: /Users/a/../b/AB-12',
    'herdr: work/AB-12',
    'see /Users/a/AB-12'
  ]) {
    expect(ticketFolder(body, 'AB-12')).toBeNull()
  }
  expect(ticketFolder('herdr: /etc', 'etc')).toBeNull()
})
