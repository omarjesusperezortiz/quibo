import { ipcRenderer } from 'electron'
import { subscribeToIpc } from './subscribe-to-ipc'
import {
  QUIBO_TAILNET_IPC,
  type QuiboTailnetApi
} from '../../shared/quibo/tailnet-discovery/tailnet-pairing-protocol'

export const quiboTailnetApi = {
  discover: () => ipcRenderer.invoke(QUIBO_TAILNET_IPC.discover),
  requestPairing: (args) => ipcRenderer.invoke(QUIBO_TAILNET_IPC.requestPairing, args),
  cancelPairing: (args) => ipcRenderer.invoke(QUIBO_TAILNET_IPC.cancelPairing, args),
  listPrompts: () => ipcRenderer.invoke(QUIBO_TAILNET_IPC.listPrompts),
  decidePrompt: (args) => ipcRenderer.invoke(QUIBO_TAILNET_IPC.decidePrompt, args),
  onPromptsChanged: (callback) => subscribeToIpc(QUIBO_TAILNET_IPC.promptsChanged, () => callback())
} satisfies QuiboTailnetApi
