import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'

/** Writes to the agent of an open conversation. */
export function QuiboConversationReply({
  agent,
  waiting,
  onSend
}: {
  agent: string
  /** It asked for a permission, which a message does not give. */
  waiting: boolean
  /** Null once sent, else what to tell the person. */
  onSend: (text: string) => Promise<string | null>
}): React.JSX.Element {
  const t = useTranslate()
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [note, setNote] = useState<{ text: string; failed: boolean } | null>(null)
  const message = text.trim()
  const label = t('quibo.shell.sessions.sendTo', 'Send a message to {{agent}}…', { agent })
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault()
        if (!message || sending) {
          return
        }
        setSending(true)
        void onSend(message)
          .then((problem) => {
            setNote({
              text: problem ?? t('quibo.shell.sessions.sent', 'Sent.'),
              failed: problem !== null
            })
            if (!problem) {
              setText('')
            }
          })
          .finally(() => setSending(false))
      }}
    >
      <div className="flex items-center gap-2">
        <Input
          aria-label={label}
          placeholder={
            waiting
              ? t('quibo.shell.sessions.afterApproval', 'Delivered after you approve…')
              : label
          }
          maxLength={20_000}
          value={text}
          readOnly={sending}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={!message || sending}>
          {sending
            ? t('quibo.shell.cloud.sending', 'Sending…')
            : t('quibo.shell.cloud.send', 'Send')}
        </Button>
      </div>
      {note ? (
        <p
          role={note.failed ? 'alert' : 'status'}
          className={note.failed ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}
        >
          {note.text}
        </p>
      ) : null}
    </form>
  )
}
