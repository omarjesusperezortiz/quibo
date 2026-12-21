import { useState } from 'react'
import { Check, Github } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { JiraIcon } from '@/components/icons/JiraIcon'
import { LinearIcon } from '@/components/icons/LinearIcon'
import { NotionIcon } from '@/components/icons/NotionIcon'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useLinearProviderConnected } from '@/lib/work-items/linear/useLinearProviderConnected'
import { NotionConnectForm } from '../settings/notion/NotionConnectForm'
import { NotionMappingEditor } from '../settings/notion/NotionMappingEditor'
import { useNotionConnection } from '../settings/notion/use-notion-connection'
import type { QuiboTicketSourceChoice } from '../../../../shared/quibo-setup/quibo-setup-state'
import {
  useQuiboSetupHosts,
  useQuiboSetupSignals,
  type QuiboSetupHost
} from './use-quibo-setup-progress'
import { openSettingsFromQuiboSetup } from './open-quibo-setup'

const SOURCES: {
  id: QuiboTicketSourceChoice
  label: string
  Icon: (props: { className?: string }) => React.JSX.Element
}[] = [
  { id: 'notion', label: 'Notion', Icon: NotionIcon },
  { id: 'github', label: 'GitHub', Icon: ({ className }) => <Github className={className} /> },
  { id: 'jira', label: 'Jira', Icon: JiraIcon },
  { id: 'linear', label: 'Linear', Icon: LinearIcon }
]

export function QuiboSetupTicketSourceStep(): React.JSX.Element {
  const t = useTranslate()
  const chosen = useAppStoreKey('quiboSetup', (state) => state.ticketSource)
  const signals = useQuiboSetupSignals()
  const ready: Record<QuiboTicketSourceChoice, boolean> = {
    notion: signals.notionMapped,
    github: signals.githubConnected,
    jira: signals.jiraConnected,
    linear: signals.linearConnected
  }
  // Without a choice, open on a source that already works rather than an empty Notion form.
  const source = chosen ?? SOURCES.find(({ id }) => id !== 'github' && ready[id])?.id ?? 'notion'
  return (
    <div className="flex flex-col gap-5">
      <div role="radiogroup" className="grid grid-cols-4 gap-2">
        {SOURCES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={source === id}
            data-current={source === id ? 'true' : undefined}
            onClick={() => appStoreActions.updateQuiboSetup({ ticketSource: id })}
            className={cn(
              'flex h-16 flex-col items-center justify-center gap-1.5 rounded-md border border-border text-[13px] text-foreground',
              'hover:bg-accent data-[current=true]:border-ring data-[current=true]:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
            )}
          >
            <Icon className="size-4" />
            <span className="flex items-center gap-1">
              {label}
              {ready[id] ? (
                <Check
                  className="size-3 text-muted-foreground"
                  aria-label={t('quiboSetup.ticketSource.ready', 'Connected')}
                />
              ) : null}
            </span>
          </button>
        ))}
      </div>
      {source === 'notion' ? <NotionSource /> : null}
      {source === 'github' ? <GithubSource /> : null}
      {source === 'jira' ? <JiraSource /> : null}
      {source === 'linear' ? <LinearSource /> : null}
      <p className="text-xs text-muted-foreground">
        {t(
          'quiboSetup.ticketSource.more',
          'You can connect more sources later in Settings › Tasks.'
        )}
      </p>
    </div>
  )
}

function NotionSource(): React.JSX.Element {
  const t = useTranslate()
  const hosts = useQuiboSetupHosts()
  const [hostId, setHostId] = useState(hosts[0]?.id ?? 'local')
  const host: QuiboSetupHost = hosts.find((entry) => entry.id === hostId) ?? hosts[0]
  const notion = useNotionConnection(host.target)
  return (
    <div className="flex flex-col gap-4">
      {hosts.length > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="quibo-setup-notion-host" className="text-sm text-foreground">
            {t('quiboSetup.ticketSource.notionHost', 'Host that reads tickets')}
          </label>
          <Select value={host.id} onValueChange={setHostId}>
            <SelectTrigger id="quibo-setup-notion-host" size="sm" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {hosts.map((entry) => (
                <SelectItem key={entry.id} value={entry.id}>
                  {entry.id === 'local' ? t('quiboSetup.hosts.local', 'This machine') : entry.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {notion.checking ? null : notion.status.connected ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-foreground">
            {t(
              'quiboSetup.ticketSource.notionMap',
              'Pick the task database, then map Status and Assignee so Quibo shows the tickets assigned to you.'
            )}
          </p>
          <NotionMappingEditor
            key={host.id}
            target={host.target}
            repoId={null}
            emptyLabel={t('components.NotionSetupSteps.noDatabase', 'No database')}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-foreground">
            {t(
              'quiboSetup.ticketSource.notionConnect',
              'Create a Notion internal integration, share your task database with it, and paste its token.'
            )}
          </p>
          <NotionConnectForm key={host.id} target={host.target} />
        </div>
      )}
    </div>
  )
}

function GithubSource(): React.JSX.Element {
  const t = useTranslate()
  const connected = useAppStoreKey(
    'preflightStatus',
    (status) => status?.gh?.installed === true && status.gh.authenticated === true
  )
  if (connected) {
    return (
      <ConnectedLine
        label={t(
          'quiboSetup.ticketSource.githubReady',
          'GitHub CLI is signed in. Issues from your repos show in Tasks.'
        )}
      />
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-foreground">
        {t('quiboSetup.ticketSource.githubLogin', 'Sign the GitHub CLI in from a terminal:')}{' '}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">gh auth login</code>
      </p>
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void appStoreActions.refreshPreflightStatus()}
        >
          {t('quiboSetup.ticketSource.recheck', 'Check again')}
        </Button>
      </div>
    </div>
  )
}

function JiraSource(): React.JSX.Element {
  const connected = useAppStoreKey('jiraStatus', (status) => status.connected === true)
  return <SettingsSource connected={connected} provider="Jira" />
}

function LinearSource(): React.JSX.Element {
  return <SettingsSource connected={useLinearProviderConnected()} provider="Linear" />
}

function SettingsSource({
  connected,
  provider
}: {
  connected: boolean
  provider: string
}): React.JSX.Element {
  const t = useTranslate()
  if (connected) {
    return (
      <ConnectedLine
        label={t('quiboSetup.ticketSource.connected', '{{provider}} is connected.', { provider })}
      />
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-foreground">
        {t(
          'quiboSetup.ticketSource.settingsHint',
          'Connect {{provider}} with an API token in Settings › Tasks.',
          { provider }
        )}
      </p>
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => openSettingsFromQuiboSetup('tasks')}
        >
          {t('quiboSetup.ticketSource.openTasks', 'Connect {{provider}}', { provider })}
        </Button>
      </div>
    </div>
  )
}

function ConnectedLine({ label }: { label: string }): React.JSX.Element {
  return (
    <p className="flex items-center gap-2 text-sm text-foreground">
      <Check className="size-4 text-muted-foreground" />
      {label}
    </p>
  )
}
