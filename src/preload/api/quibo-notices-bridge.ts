import { ipcRenderer, type IpcRendererEvent } from 'electron'
import type { QuiboNoticeSettings, QuiboNoticeTarget } from '../../shared/quibo/needs-you-notices'

export type QuiboNoticesApi = {
  /** Starts the notifications, or takes over changed settings and organisations. */
  watch: (settings: QuiboNoticeSettings) => Promise<void>
  onOpen: (callback: (target: QuiboNoticeTarget) => void) => () => void
}

export const quiboNoticesApi: QuiboNoticesApi = {
  watch: (settings) => ipcRenderer.invoke('quiboNotices:watch', settings),
  onOpen: (callback) => {
    const listener = (_event: IpcRendererEvent, target: QuiboNoticeTarget): void => callback(target)
    ipcRenderer.on('quiboNotices:open', listener)
    return () => ipcRenderer.removeListener('quiboNotices:open', listener)
  }
}
