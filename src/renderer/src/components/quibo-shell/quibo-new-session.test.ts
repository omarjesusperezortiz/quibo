import { beforeEach, expect, it, vi } from 'vitest'
import type { QuiboApp } from './quibo-org-apps'
import { openQuiboNewSession } from './quibo-new-session'

const openModal = vi.hoisted(() => vi.fn())
vi.mock('@/store/actions', () => ({ appStoreActions: { openModal } }))
beforeEach(() => openModal.mockClear())

const app = (repoId: string | null): QuiboApp => ({ repoId }) as QuiboApp

it('starts a session on an app of the organisation instead of asking to add a project', () => {
  openQuiboNewSession([app(null), app('repo-2')])
  expect(openModal).toHaveBeenCalledWith('new-workspace-composer', { initialRepoId: 'repo-2' })
})

it('asks for a project when the organisation has none on this computer', () => {
  openQuiboNewSession([app(null)])
  expect(openModal).toHaveBeenCalledWith('add-repo')
})
