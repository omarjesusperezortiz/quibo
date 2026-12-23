import { useState } from 'react'
import type { QuiboShellState } from './use-quibo-shell-state'
import type { QuiboTicketDrawerState } from './use-quibo-ticket-drawer'

type AppRequest = { id: number; appId: string | null }

const NO_REQUEST: AppRequest = { id: 0, appId: null }

/** Each request remounts Apps on one app's secrets; leaving Apps forgets it. */
export function useQuiboAppRequest(
  { section, setSection }: Pick<QuiboShellState, 'section' | 'setSection'>,
  drawer: QuiboTicketDrawerState
): { request: AppRequest; openAppSecrets: (appId: string) => void } {
  const [request, setRequest] = useState(NO_REQUEST)
  if (request !== NO_REQUEST && section !== 'apps') {
    setRequest(NO_REQUEST)
  }
  return {
    request,
    openAppSecrets: (appId) => {
      drawer.list.close()
      setRequest(({ id }) => ({ id: id + 1, appId }))
      setSection('apps')
    }
  }
}
