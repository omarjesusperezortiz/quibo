import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel } from '@/components/ui/dialog-parts'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { signOutOfOrganisation } from './quibo-sign-out-organisation'

export function QuiboSignOutDialog({
  org,
  opener,
  onClose,
  onSignedOut
}: {
  org: QuiboOrgSummary
  /** Gets the focus back on cancel. */
  opener: React.RefObject<HTMLElement | null>
  onClose: () => void
  onSignedOut: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const signOut = async (): Promise<void> => {
    setBusy(true)
    const failure = await signOutOfOrganisation(org)
    setBusy(false)
    if (failure === null) {
      onSignedOut()
      return
    }
    setError(
      failure ||
        t('quibo.shell.orgPages.signOutMissing', 'This computer has no saved connection for it.')
    )
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="confirm"
        initialFocus="cancel"
        busy={busy}
        className="dark text-foreground"
        style={QUIBO_SHELL_THEME_VARS as React.CSSProperties}
        data-testid="quibo-sign-out-dialog"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          opener.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {t('quibo.shell.orgPages.signOutTitle', 'Sign out of {{organisation}}?', {
              organisation: org.name
            })}
          </DialogTitle>
          <DialogDescription>
            {t(
              'quibo.shell.orgPages.signOutRemoves',
              'This removes the connection saved on this computer: the organisation’s name, its engine address ({{address}}) and the path to its token file.',
              { address: org.engineUrl }
            )}
          </DialogDescription>
        </DialogHeader>
        <p className="text-[13px] leading-normal text-muted-foreground">
          {t(
            'quibo.shell.orgPages.signOutKeeps',
            'Nothing else changes. The engine keeps running, and its tickets, your other organisations, the token file and the Notion connection stay. To come back, add the organisation again with +.'
          )}
        </p>
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <DialogCancel />
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={busy}
            onClick={() => void signOut()}
          >
            {t('quibo.shell.orgPages.signOut', 'Sign out of this organisation')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
