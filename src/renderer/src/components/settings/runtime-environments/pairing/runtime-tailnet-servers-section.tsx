import { useCallback, useEffect, useState } from 'react'
import { Network } from 'lucide-react'
import { toast } from 'sonner'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import type {
  QuiboTailnetApi,
  QuiboTailnetServer
} from '../../../../../../shared/quibo/tailnet-discovery-contract'
import { Button } from '../../../ui/button'
import { LoadingSpinner } from '../../../ui/LoadingSpinner'

type ScanState =
  | { phase: 'scanning' }
  | { phase: 'done'; servers: QuiboTailnetServer[] }
  | { phase: 'no-tailscale' }

type Translate = ReturnType<typeof useTranslate>

/** Returns a message to show when pairing did not complete, null once the link was handed off. */
async function requestServerPairing(
  api: QuiboTailnetApi,
  server: QuiboTailnetServer,
  onPaired: (server: QuiboTailnetServer, pairingUrl: string) => Promise<boolean>,
  t: Translate
): Promise<string | null> {
  const unreachable = (): string =>
    t('auto.components.settings.tailnet.unreachable', 'Couldn’t reach {{value0}}.', {
      value0: server.name
    })
  const result = await api.requestPairing({ ip: server.ip }).catch(() => null)
  if (!result) {
    return unreachable()
  }
  if (result.status === 'approved') {
    await onPaired(server, result.pairingUrl).catch(() => false)
    return null
  }
  if (result.status === 'denied') {
    return t('auto.components.settings.tailnet.denied', '{{value0}} declined the request.', {
      value0: server.name
    })
  }
  if (result.status === 'rate_limited') {
    return t(
      'auto.components.settings.tailnet.rateLimited',
      'Too many requests. Try again in a minute.'
    )
  }
  return result.message ?? unreachable()
}

/** Desktop only: Quibo servers on this tailnet, each paired with one click. */
export function RuntimeTailnetServersSection({
  api,
  busy,
  onPaired
}: {
  api: QuiboTailnetApi
  busy: boolean
  /** Saves the returned access link exactly like a pasted one. */
  onPaired: (server: QuiboTailnetServer, pairingUrl: string) => Promise<boolean>
}): React.JSX.Element | null {
  const t = useTranslate()
  const mountedRef = useMountedRef()
  const [scan, setScan] = useState<ScanState>({ phase: 'scanning' })
  const [pairingIp, setPairingIp] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setScan({ phase: 'scanning' })
    const result = await api.discover().catch(() => null)
    if (!mountedRef.current) {
      return
    }
    setScan(result?.ok ? { phase: 'done', servers: result.servers } : { phase: 'no-tailscale' })
  }, [api, mountedRef])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const pair = async (server: QuiboTailnetServer): Promise<void> => {
    setPairingIp(server.ip)
    const failure = await requestServerPairing(api, server, onPaired, t)
    if (failure) {
      toast.error(failure)
    }
    if (mountedRef.current) {
      setPairingIp(null)
    }
  }

  if (scan.phase === 'no-tailscale') {
    return null
  }

  return (
    <div data-settings-section="tailnet-servers" className="scroll-mt-8 space-y-2">
      <div className="flex min-h-6 items-center justify-between gap-2 border-x border-transparent px-4">
        <h3 className="text-xs font-medium text-muted-foreground">
          {t('auto.components.settings.tailnet.title', 'Found on your tailnet')}
        </h3>
        <Button
          type="button"
          variant="link-muted"
          size="inlineText"
          disabled={scan.phase === 'scanning'}
          onClick={() => void refresh()}
        >
          {scan.phase === 'scanning' ? <LoadingSpinner className="size-3" /> : null}
          {t('auto.components.settings.tailnet.refresh', 'Refresh')}
        </Button>
      </div>
      {scan.phase === 'done' && scan.servers.length === 0 ? (
        <p className="px-4 text-xs text-muted-foreground">
          {t(
            'auto.components.settings.tailnet.empty',
            'No other Quibo found. On the other machine, set its runtime to listen on its Tailscale address.'
          )}
        </p>
      ) : null}
      {scan.phase === 'done'
        ? scan.servers.map((server) => (
            <div
              key={server.ip}
              className="flex min-h-12 items-center gap-2 rounded-lg border border-border bg-card px-4 py-2"
            >
              <Network aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{server.name}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {pairingIp === server.ip
                    ? t(
                        'auto.components.settings.tailnet.waiting',
                        'Waiting for {{value0}}… Approve there if asked.',
                        { value0: server.name }
                      )
                    : server.ip}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || pairingIp !== null}
                onClick={() => void pair(server)}
              >
                {pairingIp === server.ip ? <LoadingSpinner className="size-3" /> : null}
                {t('auto.components.settings.tailnet.pair', 'Pair')}
              </Button>
            </div>
          ))
        : null}
    </div>
  )
}
