import { useState } from 'react'
import { Laptop, Server } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { usePairedHosts } from './use-quibo-setup-progress'
import {
  AddRemoteHostDialog,
  type AddRemoteHostMode
} from '../sidebar/host-admission/ssh/AddRemoteHostDialog'

export function QuiboSetupHostStep(): React.JSX.Element {
  const t = useTranslate()
  const paired = usePairedHosts()
  const [mode, setMode] = useState<AddRemoteHostMode | null>(null)

  return (
    <div className="flex flex-col gap-5">
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-foreground">
        <li>
          {t('quiboSetup.pairHost.runOnHost', 'On the other machine, install Quibo and run')}{' '}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">quibo pair</code>
        </li>
        <li>
          {t(
            'quiboSetup.pairHost.copyLink',
            'Copy the quibo:// pairing link it prints, then paste it here.'
          )}
        </li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => setMode('server')}>
          {t('quiboSetup.pairHost.paste', 'Paste pairing link')}
        </Button>
        <Button type="button" variant="outline" onClick={() => setMode('ssh')}>
          {t('quiboSetup.pairHost.ssh', 'Connect over SSH')}
        </Button>
      </div>
      <div className="flex flex-col gap-1">
        <div className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('quiboSetup.pairHost.hosts', 'Hosts')}
        </div>
        <HostRow icon="local" name={t('quiboSetup.hosts.local', 'This machine')} />
        {paired.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t(
              'quiboSetup.pairHost.none',
              'No remote host yet. Skip this step to run everything here.'
            )}
          </p>
        ) : (
          paired.map((host) => <HostRow key={host.id} icon="remote" name={host.name} />)
        )}
      </div>
      <AddRemoteHostDialog mode={mode} onOpenChange={setMode} />
    </div>
  )
}

function HostRow({ icon, name }: { icon: 'local' | 'remote'; name: string }): React.JSX.Element {
  const Icon = icon === 'local' ? Laptop : Server
  return (
    <div className="flex h-7 items-center gap-2 text-[13px] text-foreground">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{name}</span>
    </div>
  )
}
