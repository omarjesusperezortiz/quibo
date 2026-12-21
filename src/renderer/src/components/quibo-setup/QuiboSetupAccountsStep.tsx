import { Laptop, Server } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useQuiboSetupHosts } from './use-quibo-setup-progress'
import { openSettingsFromQuiboSetup } from './open-quibo-setup'

export function QuiboSetupAccountsStep(): React.JSX.Element {
  const t = useTranslate()
  const hosts = useQuiboSetupHosts()
  // A string keeps the selector result stable between renders.
  const localAccounts = useAppStoreKey('settings', (settings) =>
    [...(settings?.claudeManagedAccounts ?? []), ...(settings?.codexManagedAccounts ?? [])]
      .map((account) => account.email)
      .join(', ')
  )
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-foreground">
        {t(
          'quiboSetup.aiAccounts.intro',
          'Each host signs its agents in on its own. Add the Claude, Codex or other accounts each host should use; with several accounts Quibo can switch when one hits its limit.'
        )}
      </p>
      <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
        {hosts.map((host) => {
          const local = host.target.kind === 'local'
          const Icon = local ? Laptop : Server
          return (
            <li key={host.id} className="flex items-center gap-3 px-3 py-2.5">
              <Icon className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-foreground">
                  {local ? t('quiboSetup.hosts.local', 'This machine') : host.name}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {local
                    ? localAccounts !== ''
                      ? localAccounts
                      : t('quiboSetup.aiAccounts.noneLocal', 'No managed accounts yet')
                    : t('quiboSetup.aiAccounts.remote', 'Managed on that host')}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  openSettingsFromQuiboSetup('accounts', local ? undefined : host.target)
                }
              >
                {t('quiboSetup.aiAccounts.manage', 'Add accounts')}
              </Button>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        {t(
          'quiboSetup.aiAccounts.cliLogin',
          'Agents already signed in through their own CLI work as they are; mark this step done to keep that.'
        )}
      </p>
    </div>
  )
}
