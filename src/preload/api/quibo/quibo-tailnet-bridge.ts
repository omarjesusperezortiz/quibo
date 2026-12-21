import { ipcRenderer } from 'electron'
import type { QuiboTailnetApi } from '../../../shared/quibo/tailnet-discovery-contract'

export const quiboTailnetApi = {
  discover: () => ipcRenderer.invoke('quiboTailnet:discover'),
  requestPairing: (args) => ipcRenderer.invoke('quiboTailnet:requestPairing', args)
} satisfies QuiboTailnetApi
