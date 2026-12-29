import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { NotionTask } from '../../../../shared/notion/notion-tasks'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { notionGetTask } from '../../runtime/notion/runtime-notion-client'
import { createQuiboTicketRpc } from './quibo-create-ticket-client'
import { launchQuiboTicketRpc } from './quibo-runtime-client'
import type { QuiboSendChoice } from './QuiboSendToPipeline'

const MAX_TITLE = 300
const MAX_BODY = 20_000

/** Makes a ticket from a Notion card and launches it. */
export function useQuiboSendToPipeline(
  target: RuntimeClientTarget,
  orgName: string,
  onRefresh: () => Promise<void>
) {
  const t = useTranslate()
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const run = async (card: NotionTask, choice: QuiboSendChoice): Promise<string> => {
    // An agent that gets only the title would guess the rest, so nothing is sent without the text.
    const page = await notionGetTask(target, {
      organisationId: card.organisationId,
      repoId: null,
      pageId: card.id
    })
    if (!page.ok) {
      return t('quibo.shell.tasks.sendUnread', 'Not sent: could not read the card. {{reason}}', {
        reason: page.error
      })
    }
    const link = card.url ? `\n\nNotion: ${card.url}` : ''
    const created = await createQuiboTicketRpc(target, {
      orgName,
      ...choice,
      title: card.title.trim().slice(0, MAX_TITLE),
      body: page.markdown.trim().slice(0, MAX_BODY - link.length) + link,
      ...(card.url ? { sourceUrl: card.url } : {})
    })
    if (!created.ok) {
      return 'needsUpdate' in created
        ? t(
            'quibo.shell.tasks.newNeedsUpdate',
            'The computer that runs this organisation cannot add tickets yet. Update Quibo there.'
          )
        : created.unconfirmed
          ? t(
              'quibo.shell.tasks.newUnconfirmed',
              'The engine did not confirm the ticket, but it may have added it. Look in the list before you try again.'
            )
          : t('quibo.shell.tasks.newRefused', 'Not added: {{reason}}', {
              reason: created.error ?? ''
            })
    }
    const launched = await launchQuiboTicketRpc(target, {
      orgName,
      ticketId: created.ticketId
    }).catch(() => ({ ok: false, error: undefined, waitsFor: undefined }))
    return launched.ok
      ? (launched.waitsFor ??
          t('quibo.shell.tasks.sent', 'Sent to the Pipeline: {{title}}', { title: card.title }))
      : t(
          'quibo.shell.tasks.sentNotLaunched',
          'The ticket is in Quibo, but it did not start: {{reason}} Press Launch to try again.',
          { reason: launched.error ?? '' }
        )
  }

  const send = (card: NotionTask, choice: QuiboSendChoice): void => {
    if (sendingId) {
      return
    }
    setSendingId(card.id)
    setNotice(null)
    void run(card, choice)
      .then((outcome) => {
        setNotice(outcome)
        // It was sent: a failed read must not invite a second try.
        return onRefresh().catch(() => {})
      })
      .catch(() =>
        setNotice(t('quibo.shell.tasks.sendFailed', 'The card could not be sent. Try again.'))
      )
      .finally(() => setSendingId(null))
  }
  return { sendingId, notice, send }
}
