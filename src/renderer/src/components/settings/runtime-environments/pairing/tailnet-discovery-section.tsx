import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { RefreshCw } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../../../ui/button'
import { LoadingSpinner } from '../../../ui/LoadingSpinner'
import type {
  TailnetDiscoveryResult,
  TailnetQuiboServer
} from '../../../../../../shared/quibo/tailnet-discovery/tailnet-pairing-contract'
import type { PublicKnownRuntimeEnvironment } from '../../../../../../shared/remote-runtime/host-catalog/runtime-environments'
import type { RuntimeStatus } from '../../../../../../shared/remote-runtime/session-graph/runtime-session-contracts'

type Translate = ReturnType<typeof useTranslate>
type Verified = { environmentId: string; runtimeStatus: RuntimeStatus }
type PairResult =
  | { ok: true; verified: Verified; name: string }
  | { ok: false; reason: 'denied' | 'expired' | 'unreachable' | 'rate-limited' | 'failed' }
  | { ok: false; reason: 'add-failed'; message: string }

type Props = {
  environments: readonly PublicKnownRuntimeEnvironment[]
  onPaired: (verified: Verified) => Promise<void>
}

async function discover(): Promise<TailnetDiscoveryResult> {
  try {
    return (await window.api.quiboTailnet?.discover()) ?? { ok: false, reason: 'failed' }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

/** Requests pairing, then saves the approved offer exactly like a pasted link. */
async function pairWith(server: TailnetQuiboServer): Promise<PairResult> {
  try {
    const outcome = await window.api.quiboTailnet?.requestPairing({
      address: server.address,
      port: server.port
    })
    if (!outcome?.ok) {
      return { ok: false, reason: outcome?.reason ?? 'failed' }
    }
    const added = await window.api.runtimeEnvironments.verifyAndAddFromPairingCode({
      name: server.name,
      pairingCode: outcome.pairingUrl
    })
    if (!added.ok) {
      return { ok: false, reason: 'add-failed', message: added.message }
    }
    return {
      ok: true,
      name: added.environment.name,
      verified: { environmentId: added.environment.id, runtimeStatus: added.runtimeStatus }
    }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

function unavailableCopy(t: Translate, result: Exclude<TailnetDiscoveryResult, { ok: true }>) {
  switch (result.reason) {
    case 'tailscale-missing':
      return t(
        'auto.components.settings.tailnetDiscovery.tailscaleMissing',
        'Install Tailscale on this computer to find your other Macs automatically.'
      )
    case 'tailscale-stopped':
      return t(
        'auto.components.settings.tailnetDiscovery.tailscaleStopped',
        'Tailscale isn’t connected. Turn it on to find your other Macs.'
      )
    case 'failed':
      return t(
        'auto.components.settings.tailnetDiscovery.readFailed',
        'Couldn’t read your tailnet. Paste a pairing link instead.'
      )
  }
}

function failureCopy(t: Translate, result: Exclude<PairResult, { ok: true }>): string {
  switch (result.reason) {
    case 'add-failed':
      return result.message
    case 'denied':
      return t(
        'auto.components.settings.tailnetDiscovery.denied',
        'The other computer declined the pairing request.'
      )
    case 'expired':
      return t(
        'auto.components.settings.tailnetDiscovery.expired',
        'Nobody approved the request in time. Try again.'
      )
    case 'unreachable':
      return t(
        'auto.components.settings.tailnetDiscovery.unreachable',
        'Couldn’t reach that computer over Tailscale.'
      )
    case 'rate-limited':
      return t(
        'auto.components.settings.tailnetDiscovery.rateLimited',
        'Too many pairing requests. Wait a minute and try again.'
      )
    case 'failed':
      return t(
        'auto.components.settings.tailnetDiscovery.pairFailed',
        'Pairing failed. Paste a pairing link instead.'
      )
  }
}

function isAlreadySaved(server: TailnetQuiboServer, environments: Props['environments']): boolean {
  const hostPort = `//${server.address}:${server.port}`
  return environments.some((environment) =>
    environment.endpoints.some((endpoint) => endpoint.endpoint.includes(hostPort))
  )
}

/** Quibo runtimes on this tailnet, paired in one click; the paste-link flow stays the fallback. */
export function TailnetDiscoverySection({
  environments,
  onPaired
}: Props): React.JSX.Element | null {
  const t = useTranslate()
  const available = Boolean(window.api.quiboTailnet)
  const [result, setResult] = useState<TailnetDiscoveryResult | null>(null)
  const [scanning, setScanning] = useState(false)
  const [pairingAddress, setPairingAddress] = useState<string | null>(null)

  const scan = useCallback(() => {
    setScanning(true)
    void discover().then((next) => {
      setResult(next)
      setScanning(false)
    })
  }, [])

  useEffect(() => {
    if (available) {
      scan()
    }
  }, [available, scan])

  if (!available) {
    return null
  }

  const pair = (server: TailnetQuiboServer): void => {
    setPairingAddress(server.address)
    if (!server.sameUser) {
      toast.message(
        t(
          'auto.components.settings.tailnetDiscovery.waitingForApproval',
          'Waiting for someone on {{value0}} to approve…',
          { value0: server.name }
        )
      )
    }
    void pairWith(server).then(async (outcome) => {
      if (outcome.ok) {
        await onPaired(outcome.verified)
        toast.success(
          t('auto.components.settings.tailnetDiscovery.paired', 'Paired with {{value0}}.', {
            value0: outcome.name
          })
        )
        scan()
      } else {
        toast.error(failureCopy(t, outcome))
      }
      setPairingAddress(null)
    })
  }

  const servers = result?.ok ? result.servers.filter((s) => !isAlreadySaved(s, environments)) : []

  return (
    <div data-settings-section="tailnet-discovery" className="space-y-2">
      <div className="flex min-h-6 items-center justify-between gap-2 px-4">
        <span className="text-xs font-medium text-muted-foreground">
          {t('auto.components.settings.tailnetDiscovery.title', 'Found on your tailnet')}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t(
            'auto.components.settings.tailnetDiscovery.rescan',
            'Search your tailnet again'
          )}
          disabled={scanning}
          onClick={scan}
        >
          {scanning ? <LoadingSpinner className="size-3" /> : <RefreshCw className="size-3" />}
        </Button>
      </div>
      <div className="rounded-md border border-border">
        {result === null ? (
          <p className="px-4 py-3 text-xs text-muted-foreground">
            {t(
              'auto.components.settings.tailnetDiscovery.scanning',
              'Looking for Quibo on your tailnet…'
            )}
          </p>
        ) : !result.ok ? (
          <p className="px-4 py-3 text-xs text-muted-foreground">{unavailableCopy(t, result)}</p>
        ) : servers.length === 0 ? (
          <p className="px-4 py-3 text-xs text-muted-foreground">
            {t(
              'auto.components.settings.tailnetDiscovery.empty',
              'No other Quibo found. On the other Mac, set its runtime to listen on its Tailscale address.'
            )}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {servers.map((server) => (
              <li
                key={server.address}
                className="flex items-center justify-between gap-3 px-4 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm">{server.name}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {server.sameUser
                      ? server.dnsName || server.address
                      : t(
                          'auto.components.settings.tailnetDiscovery.needsApproval',
                          '{{value0}} · needs approval on that computer',
                          { value0: server.dnsName || server.address }
                        )}
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={pairingAddress !== null}
                  onClick={() => pair(server)}
                >
                  {pairingAddress === server.address ? <LoadingSpinner className="size-3" /> : null}
                  {t('auto.components.settings.tailnetDiscovery.pair', 'Pair')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
