import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../api-types'

export const quiboTailnetApi = {
  discover: () => ipcRenderer.invoke('quiboTailnet:discover'),
  requestPairing: (args) => ipcRenderer.invoke('quiboTailnet:requestPairing', args)
} satisfies NonNullable<PreloadApi['quiboTailnet']>
