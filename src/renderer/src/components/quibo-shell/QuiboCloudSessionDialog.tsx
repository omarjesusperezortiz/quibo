import type React from 'react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { useTranslate } from '@/i18n/use-translate'
import { cloudSessionProblem } from './quibo-cloud-session-client'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'

/** A form that asks Claude cloud for something, which takes a few seconds. */
export function QuiboCloudSessionDialog({
  title,
  description,
  action,
  busyLabel,
  ready = true,
  onSubmit,
  onDone,
  onClose,
  onReturnFocus,
  children
}: {
  title: string
  description: string
  action: string
  busyLabel: string
  ready?: boolean
  onSubmit: () => Promise<void>
  onDone: () => void
  onClose: () => void
  onReturnFocus: () => void
  children?: (busy: boolean) => React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const submit = (event: React.FormEvent): void => {
    event.preventDefault()
    if (busy || !ready) {
      return
    }
    setBusy(true)
    setProblem(null)
    onSubmit().then(
      () => {
        onDone()
        onClose()
      },
      (error: unknown) => {
        setBusy(false)
        setProblem(cloudSessionProblem(error, t))
      }
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        scrollable
        busy={busy}
        className="dark"
        style={{ ...QUIBO_SHELL_THEME_VARS }}
        data-testid="quibo-cloud-session-dialog"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onReturnFocus()
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form id={id} className="space-y-4" onSubmit={submit} noValidate>
          {children?.(busy)}
        </form>
        {problem ? <DialogError>{problem}</DialogError> : null}
        <DialogFooter>
          <DialogCancel />
          <Button type="submit" form={id} size="sm" disabled={busy || !ready}>
            {busy ? busyLabel : action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
