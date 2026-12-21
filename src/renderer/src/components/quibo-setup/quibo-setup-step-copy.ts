import type { Translate } from '@/i18n/use-translate'
import type { QuiboSetupStepId } from '../../../../shared/quibo-setup/quibo-setup-state'

export type QuiboSetupStepCopy = { title: string; summary: string }

export function quiboSetupStepCopy(t: Translate): Record<QuiboSetupStepId, QuiboSetupStepCopy> {
  return {
    'pair-host': {
      title: t('quiboSetup.steps.pairHost.title', 'Pair a remote host'),
      summary: t(
        'quiboSetup.steps.pairHost.summary',
        'Run agents on another machine, such as an always-on Mac mini or a Linux box.'
      )
    },
    'ticket-source': {
      title: t('quiboSetup.steps.ticketSource.title', 'Connect a ticket source'),
      summary: t(
        'quiboSetup.steps.ticketSource.summary',
        'Pick where tickets come from and which of them are yours.'
      )
    },
    'ai-accounts': {
      title: t('quiboSetup.steps.aiAccounts.title', 'Add AI accounts per host'),
      summary: t(
        'quiboSetup.steps.aiAccounts.summary',
        'Sign agents in on every host that will run them.'
      )
    },
    'first-workflow': {
      title: t('quiboSetup.steps.firstWorkflow.title', 'Choose your first workflow'),
      summary: t(
        'quiboSetup.steps.firstWorkflow.summary',
        'Decide how a ticket moves from plan to build to review.'
      )
    }
  }
}
