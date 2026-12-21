import { useCallback, useEffect, useRef, useState } from 'react'
import { Server } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { createNonSecureContextUuid } from '../../../../../../shared/identifiers/non-secure-context-uuid'
import { LoadingSpinner } from '../../../ui/LoadingSpinner'
import { Button } from '../../../ui/button'
import { ServerRowChip } from '../../host-rows/ServerListRow'
import type {
  QuiboTailnetApi,
  TailnetDiscoveryResult,
  TailnetPairingAttemptResult,
  TailnetQuiboPeer
} from '../../../../../../shared/quibo/tailnet-discovery/tailnet-pairing-protocol'

async function scanTailnet(api: QuiboTailnetApi): Promise<TailnetDiscoveryResult> {
  try {
    return await api.discover()
  } catch {
    return { status: 'tailscale_unavailable' }
  }
}

async function askPeerToPair(
  api: QuiboTailnetApi,
  peer: TailnetQuiboPeer,
  attemptId: string
): Promise<TailnetPairingAttemptResult> {
  try {
    return await api.requestPairing({ ip: peer.ip, port: peer.port, attemptId })
  } catch {
    return { status: 'unreachable' }
  }
}

type Props = {
  api: QuiboTailnetApi
  busy: boolean
  /** Stores the offer exactly like a pasted access link. */
  onPaired: (args: { name: string; pairingUrl: string }) => Promise<void>
}

/** Settings → Remote Quibo servers: Quibo runtimes on this tailnet, paired with one click. */
export function TailnetDiscoveredServers({ api, busy, onPaired }: Props): React.JSX.Element | null {
  const t = useTranslate()
  const [result, setResult] = useState<TailnetDiscoveryResult | null>(null)
  const [scanning, setScanning] = useState(false)
  const [pairingIp, setPairingIp] = useState<string | null>(null)
  const attemptRef = useRef<string | null>(null)
  const mountedRef = useRef(true)

  const scan = useCallback((): void => {
    setScanning(true)
    void scanTailnet(api).then((next) => {
      if (mountedRef.current) {
        setResult(next)
        setScanning(false)
      }
    })
  }, [api])

  useEffect(() => {
    mountedRef.current = true
    scan()
    return () => {
      mountedRef.current = false
      if (attemptRef.current) {
        void api.cancelPairing({ attemptId: attemptRef.current }).catch(() => {})
      }
    }
  }, [api, scan])

  const failureMessage = (outcome: TailnetPairingAttemptResult, peer: TailnetQuiboPeer): string => {
    switch (outcome.status) {
      case 'approved':
      case 'cancelled':
        return ''
      case 'denied':
        return t('quibo.tailnetPairing.denied', '{{name}} declined the pairing request.', {
          name: peer.hostName
        })
      case 'expired':
        return t(
          'quibo.tailnetPairing.expired',
          'Nobody approved the request on {{name}} in time. Try again.',
          { name: peer.hostName }
        )
      case 'rate_limited':
        return t(
          'quibo.tailnetPairing.rateLimited',
          'Too many pairing requests. Wait a minute and try again.'
        )
      case 'unavailable':
        return t(
          'quibo.tailnetPairing.unavailable',
          '{{name}} couldn’t create an access link ({{reason}}).',
          { name: peer.hostName, reason: outcome.reason }
        )
      case 'unreachable':
        return t(
          'quibo.tailnetPairing.unreachable',
          'Couldn’t reach Quibo on {{name}}. Paste an access link instead.',
          { name: peer.hostName }
        )
    }
  }

  const pair = (peer: TailnetQuiboPeer): void => {
    const attemptId = createNonSecureContextUuid()
    attemptRef.current = attemptId
    setPairingIp(peer.ip)
    const settle = (): void => {
      if (attemptRef.current === attemptId) {
        attemptRef.current = null
      }
      if (mountedRef.current) {
        setPairingIp(null)
      }
    }
    void askPeerToPair(api, peer, attemptId)
      .then(async (outcome) => {
        if (!mountedRef.current || outcome.status === 'cancelled') {
          return
        }
        if (outcome.status === 'approved') {
          await onPaired({ name: peer.hostName, pairingUrl: outcome.pairingUrl })
          return
        }
        toast.error(failureMessage(outcome, peer))
      })
      .catch(() => toast.error(failureMessage({ status: 'unreachable' }, peer)))
      .then(settle)
  }

  const cancel = (): void => {
    if (attemptRef.current) {
      void api.cancelPairing({ attemptId: attemptRef.current }).catch(() => {})
    }
  }

  // Without Tailscale there is nothing to find; the paste-link flow stays the way in.
  if (!result || result.status !== 'ok') {
    return null
  }

  return (
    <div data-settings-section="tailnet-servers" className="scroll-mt-8 space-y-2">
      <div className="flex min-h-6 items-center justify-between gap-2 border-x border-transparent px-4">
        <span className="text-xs font-medium text-muted-foreground">
          {t('quibo.tailnetPairing.caption', 'Found on your tailnet')}
        </span>
        <Button
          type="button"
          variant="link-muted"
          size="inlineText"
          disabled={scanning}
          onClick={scan}
        >
          {scanning ? <LoadingSpinner className="size-3" /> : null}
          {t('quibo.tailnetPairing.rescan', 'Rescan')}
        </Button>
      </div>
      {result.peers.length === 0 ? (
        <p className="border-x border-transparent px-4 text-xs text-muted-foreground">
          {t('quibo.tailnetPairing.none', 'No other Quibo is reachable on your tailnet.')}
        </p>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border bg-card">
          {result.peers.map((peer) => {
            const waiting = pairingIp === peer.ip
            return (
              <div key={peer.ip} className="flex items-center gap-3 px-4 py-2.5">
                <Server className="size-4 shrink-0 text-muted-foreground" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm">{peer.hostName}</span>
                    {peer.sameOwner ? (
                      <ServerRowChip>
                        {t('quibo.tailnetPairing.yourDevice', 'Your device')}
                      </ServerRowChip>
                    ) : null}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {waiting && !peer.sameOwner
                      ? t('quibo.tailnetPairing.waiting', 'Waiting for approval on {{name}}…', {
                          name: peer.hostName
                        })
                      : (peer.dnsName ?? peer.ip)}
                  </span>
                </div>
                {waiting && !peer.sameOwner ? (
                  <Button type="button" variant="ghost" size="xs" onClick={cancel}>
                    {t('quibo.tailnetPairing.cancel', 'Cancel')}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={busy || pairingIp !== null}
                  onClick={() => pair(peer)}
                >
                  {waiting ? <LoadingSpinner className="size-3" /> : null}
                  {t('quibo.tailnetPairing.pair', 'Pair')}
                </Button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
