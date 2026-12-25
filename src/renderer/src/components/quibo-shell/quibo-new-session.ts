import { appStoreActions } from '@/store/actions'
import type { QuiboApp } from './quibo-org-apps'

/** Orca's new workspace dialog on one of the organisation's apps, or the way to add the first. */
export function openQuiboNewSession(apps: readonly QuiboApp[]): void {
  const initialRepoId = apps.find(({ repoId }) => repoId)?.repoId
  if (initialRepoId) {
    appStoreActions.openModal('new-workspace-composer', { initialRepoId })
  } else {
    appStoreActions.openModal('add-repo')
  }
}
