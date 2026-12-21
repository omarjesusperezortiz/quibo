import type { Translate } from '@/i18n/use-translate'
import type { QuiboSetupStepId } from './quibo-setup-model'

export type QuiboSetupStepCopy = {
  id: QuiboSetupStepId
  title: string
  short: string
  body: string
  bullets: string[]
  actionLabel: string
  command?: string
}

export const PAIR_COMMAND = 'quibo pair --address <tailscale-ip>'

export function getQuiboSetupSteps(t: Translate, hostLabel: string): QuiboSetupStepCopy[] {
  const host = { host: hostLabel }
  return [
    {
      id: 'host',
      title: t('quibo.setup.host.title', 'Pair a remote host'),
      short: t(
        'quibo.setup.host.short',
        'Run agents on an always-on machine and drive it from here.'
      ),
      body: t(
        'quibo.setup.host.body',
        'Agents keep working while this laptop sleeps when they run on a Mac mini or server. Print a pairing link on that machine, then add it here.'
      ),
      bullets: [
        t(
          'quibo.setup.host.bullet1',
          'On the host, run the command below (use its Tailscale or LAN address).'
        ),
        t('quibo.setup.host.bullet2', 'Copy the link it prints.'),
        t('quibo.setup.host.bullet3', 'Click Add server and paste the link.')
      ],
      actionLabel: t('quibo.setup.host.action', 'Add server'),
      command: PAIR_COMMAND
    },
    {
      id: 'ticket-source',
      title: t('quibo.setup.ticketSource.title', 'Connect a ticket source'),
      short: t(
        'quibo.setup.ticketSource.short',
        'Notion, GitHub, Jira or Linear — where your tickets live.'
      ),
      body: t(
        'quibo.setup.ticketSource.body',
        'Quibo pulls tickets from your tracker so agents can pick them up. Connect a source, choose the database or project, and map assignees so Quibo knows which tickets are yours.'
      ),
      bullets: [
        t('quibo.setup.ticketSource.bullet1', 'Pick a provider: Notion, GitHub, Jira or Linear.'),
        t('quibo.setup.ticketSource.bullet2', 'Choose the database, project or team to watch.'),
        t(
          'quibo.setup.ticketSource.bullet3',
          'Map assignees to people so tickets route to the right owner.'
        )
      ],
      actionLabel: t('quibo.setup.ticketSource.action', 'Connect source')
    },
    {
      id: 'ai-accounts',
      title: t('quibo.setup.aiAccounts.title', 'Sign in AI accounts per host'),
      short: t(
        'quibo.setup.aiAccounts.short',
        'Agents use the Claude or Codex accounts signed in on {{host}}.',
        host
      ),
      body: t(
        'quibo.setup.aiAccounts.body',
        'Each host runs agents with its own signed-in accounts. Add an account on {{host}}, then switch hosts in the top bar and repeat for every paired machine.',
        host
      ),
      bullets: [
        t('quibo.setup.aiAccounts.bullet1', 'Open Accounts for the selected host.'),
        t('quibo.setup.aiAccounts.bullet2', 'Sign in to Claude (and Codex, if you use it).'),
        t('quibo.setup.aiAccounts.bullet3', 'Repeat on each paired host.')
      ],
      actionLabel: t('quibo.setup.aiAccounts.action', 'Manage accounts')
    },
    {
      id: 'workflow',
      title: t('quibo.setup.workflow.title', 'Choose your first workflow'),
      short: t('quibo.setup.workflow.short', 'Turn tickets into agent runs automatically.'),
      body: t(
        'quibo.setup.workflow.body',
        'Automations decide what agents do with tickets: triage new ones, launch a session when a ticket moves to In progress, or run a nightly review.'
      ),
      bullets: [
        t('quibo.setup.workflow.bullet1', 'Open Automations and create one from a template.'),
        t('quibo.setup.workflow.bullet2', 'Point it at the ticket source you connected.'),
        t('quibo.setup.workflow.bullet3', 'Run it once to check the result.')
      ],
      actionLabel: t('quibo.setup.workflow.action', 'Create automation')
    }
  ]
}
