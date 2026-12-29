import { expect, it } from 'vitest'
import { findSpecFile, isRepositoryPath } from './ticket-spec'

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
