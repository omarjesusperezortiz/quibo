import type { TailnetPairingPrompt } from '../../../shared/quibo/tailnet-discovery/tailnet-pairing-protocol'

type Entry = { prompt: TailnetPairingPrompt; resolve: (approved: boolean) => void }

/** Approve/deny prompts the target app shows for peers it can't auto-approve. */
export function createTailnetPairingPrompts(onChanged: () => void) {
  const entries = new Map<string, Entry>()

  const settle = (requestId: string, approved: boolean): void => {
    const entry = entries.get(requestId)
    if (!entry) {
      return
    }
    entries.delete(requestId)
    entry.resolve(approved)
    onChanged()
  }

  return {
    ask: (prompt: TailnetPairingPrompt, signal: AbortSignal): Promise<boolean> =>
      new Promise<boolean>((resolve) => {
        if (signal.aborted) {
          resolve(false)
          return
        }
        entries.set(prompt.requestId, { prompt, resolve })
        signal.addEventListener('abort', () => settle(prompt.requestId, false), { once: true })
        onChanged()
      }),
    list: (): TailnetPairingPrompt[] => [...entries.values()].map((entry) => entry.prompt),
    decide: (requestId: string, approve: boolean): void => settle(requestId, approve)
  }
}

export type TailnetPairingPrompts = ReturnType<typeof createTailnetPairingPrompts>

let desktopPrompts: TailnetPairingPrompts | null = null

export function installDesktopTailnetPairingPrompts(onChanged: () => void): TailnetPairingPrompts {
  desktopPrompts = createTailnetPairingPrompts(onChanged)
  return desktopPrompts
}

export function getDesktopTailnetPairingPrompts(): TailnetPairingPrompts | null {
  return desktopPrompts
}
