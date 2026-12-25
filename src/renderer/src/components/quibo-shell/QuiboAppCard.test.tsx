// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { QuiboAppCard } from './QuiboAppCard'
import type { QuiboApp } from './quibo-org-apps'

afterEach(cleanup)

const app: QuiboApp = {
  id: 'a',
  name: 'herolabs-frontend',
  repo: null,
  repoId: null,
  worktreeId: null,
  location: null,
  liveSessions: 0,
  waitingSessions: 0
} as unknown as QuiboApp

// happy-dom has no layout, so this pins the rule that lets the badges wrap first.
it('does not let the badges squeeze the app name', () => {
  render(
    <QuiboAppCard
      app={app}
      facts={{ status: 'loading' } as never}
      onOpen={() => {}}
      onOpenWorkspace={() => {}}
    />
  )
  const name = screen.getByTitle('herolabs-frontend')
  expect(name.className).toContain('flex-auto')
  expect(name.className).not.toContain('flex-1')
})
