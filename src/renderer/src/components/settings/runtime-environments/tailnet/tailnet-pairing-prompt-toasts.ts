import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type {
  QuiboTailnetApi,
  TailnetPairingPrompt
} from '../../../../../../shared/quibo/tailnet-discovery/tailnet-pairing-protocol'

const toastId = (requestId: string): string => `tailnet-pairing-${requestId}`

function describe(prompt: TailnetPairingPrompt): string {
  const who = prompt.loginName ?? translate('quibo.tailnetPairing.unknownOwner', 'another user')
  return translate(
    'quibo.tailnetPairing.promptDescription',
    '{{node}} ({{ip}}), owned by {{who}}, wants full access to this Quibo. Approve only if you recognize it.',
    { node: prompt.nodeName ?? prompt.deviceName, ip: prompt.ip, who }
  )
}

/** Shows one sticky approve/deny toast per tailnet pairing request; dismisses those that ended. */
export function subscribeToTailnetPairingPrompts(api: QuiboTailnetApi | undefined): () => void {
  if (!api) {
    return () => {}
  }
  const shown = new Set<string>()
  let active = true
  const sync = (): void => {
    void api
      .listPrompts()
      .then((prompts) => {
        if (!active) {
          return
        }
        const live = new Set(prompts.map((prompt) => prompt.requestId))
        for (const id of shown) {
          if (!live.has(id)) {
            toast.dismiss(toastId(id))
            shown.delete(id)
          }
        }
        for (const prompt of prompts) {
          if (shown.has(prompt.requestId)) {
            continue
          }
          shown.add(prompt.requestId)
          let decided = false
          // The first choice wins; a dismissal after Approve must not turn into a Deny.
          const decide = (approve: boolean): void => {
            if (decided) {
              return
            }
            decided = true
            void api.decidePrompt({ requestId: prompt.requestId, approve }).catch(() => {})
          }
          toast(
            translate('quibo.tailnetPairing.promptTitle', '{{name}} asks to pair over Tailscale', {
              name: prompt.deviceName
            }),
            {
              id: toastId(prompt.requestId),
              description: describe(prompt),
              duration: Infinity,
              action: {
                label: translate('quibo.tailnetPairing.approve', 'Approve'),
                onClick: () => decide(true)
              },
              cancel: {
                label: translate('quibo.tailnetPairing.deny', 'Deny'),
                onClick: () => decide(false)
              },
              onDismiss: () => decide(false)
            }
          )
        }
      })
      .catch(() => {})
  }
  const unsubscribe = api.onPromptsChanged(sync)
  sync()
  return () => {
    active = false
    unsubscribe()
  }
}
