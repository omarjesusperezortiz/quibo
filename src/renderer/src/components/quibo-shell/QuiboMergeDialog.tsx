import type React from 'react'
import { useId, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { QuiboMergeMethod, QuiboMergeState } from '../../../../shared/quibo/pull-request-merge'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import { useQuiboMerge } from './use-quibo-merge'

type Ready = Extract<QuiboMergeState, { status: 'ready' }>
export type QuiboMergeTarget = { url: string; label: string; repo: string | null }

function methodText(method: QuiboMergeMethod, t: Translate): string {
  switch (method) {
    case 'merge':
      return t('quibo.shell.merge.methodMerge', 'Merge commit')
    case 'squash':
      return t('quibo.shell.merge.methodSquash', 'Squash')
    case 'rebase':
      return t('quibo.shell.merge.methodRebase', 'Rebase')
  }
}

/** Why it is not simply ready to merge, or null when it is. */
function stateText(state: Ready, t: Translate): string | null {
  if (state.state === 'merged') {
    return t('quibo.shell.merge.isMerged', 'It is merged.')
  }
  if (state.state === 'closed') {
    return t('quibo.shell.merge.isClosed', 'It was closed without merging.')
  }
  if (state.state === 'draft') {
    return t('quibo.shell.merge.isDraft', 'It is still a draft.')
  }
  if (!state.mayMerge) {
    return t(
      'quibo.shell.merge.mayNot',
      'The GitHub login of this computer may not merge in this repository.'
    )
  }
  if (state.conflicts) {
    return t('quibo.shell.merge.conflicts', 'It has conflicts with {{base}}.', { base: state.base })
  }
  if (state.review === 'changes') {
    return t('quibo.shell.merge.changes', 'A reviewer asked for changes.')
  }
  if (state.review === 'required' && state.now === 'no') {
    return t('quibo.shell.merge.needsReview', 'It needs an approving review first.')
  }
  if (state.checks === 'failing') {
    return t('quibo.shell.merge.failing', 'A check failed.')
  }
  if (state.checks === 'pending') {
    return t('quibo.shell.merge.pending', 'Its checks are not finished.')
  }
  return state.now === 'no' ? t('quibo.shell.merge.held', 'A rule on GitHub holds it.') : null
}

function MergeForm({
  state,
  target,
  busy,
  problem,
  onMerge,
  onOpenUrl,
  onClose
}: {
  state: Ready
  target: QuiboMergeTarget
  busy: boolean
  problem: string | null
  onMerge: ReturnType<typeof useQuiboMerge>['merge']
  onOpenUrl: (url: string) => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const id = useId()
  const [method, setMethod] = useState<QuiboMergeMethod | null>(null)
  const [confirms, setConfirms] = useState(false)
  const { headOid, methods, whenReady, now } = state
  const chosen = method && methods.includes(method) ? method : methods[0]
  const open = state.state === 'open' && state.mayMerge
  const reason = stateText(state, t)
  const canMerge = open && now !== 'no' && Boolean(chosen)
  const send = (when: 'now' | 'ready' | 'ask'): void => {
    setConfirms(false)
    void onMerge({ headOid, method: chosen ?? 'merge', when })
  }
  return (
    <>
      <div className="space-y-4 text-sm">
        {reason ? (
          <p>{reason}</p>
        ) : (
          <p>
            {state.checks === 'passing'
              ? t('quibo.shell.merge.ready', 'Its checks are green and nothing holds it.')
              : t('quibo.shell.merge.readyNoChecks', 'It has no checks, and nothing holds it.')}
          </p>
        )}
        {open ? (
          <RadioGroup
            aria-label={t('quibo.shell.merge.title', 'How {{pull}} merges', {
              pull: target.label
            })}
            value={whenReady ? 'ready' : 'ask'}
            disabled={busy}
            onValueChange={(when) => (when === 'ready' ? send('ready') : send('ask'))}
          >
            <div className="flex items-start gap-3">
              <RadioGroupItem id={`${id}-ask`} value="ask" className="mt-0.5" />
              <div>
                <Label htmlFor={`${id}-ask`}>
                  {t('quibo.shell.merge.askFirst', 'Ask me first')}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t('quibo.shell.merge.askFirstHint', 'It waits until you merge it.')}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <RadioGroupItem
                id={`${id}-ready`}
                value="ready"
                className="mt-0.5"
                disabled={!whenReady && !state.canWait}
              />
              <div>
                <Label htmlFor={`${id}-ready`}>
                  {t('quibo.shell.merge.whenReady', 'Merge when ready')}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {whenReady || state.canWait
                    ? t(
                        'quibo.shell.merge.whenReadyHint',
                        'GitHub merges it once the rules of {{base}} are met. Checks that the rules do not ask for do not count.',
                        { base: state.base }
                      )
                    : now === 'no'
                      ? t(
                          'quibo.shell.merge.whenReadyOff',
                          'Not possible here: the repository does not allow auto-merge, or it cannot wait in this state.'
                        )
                      : t(
                          'quibo.shell.merge.whenReadyNothing',
                          'GitHub has no rule to wait for, so you can merge it now.'
                        )}
                </p>
              </div>
            </div>
          </RadioGroup>
        ) : null}
        {open && methods.length > 1 ? (
          <div className="space-y-1.5">
            <Label id={`${id}-method`}>{t('quibo.shell.merge.method', 'Merge with')}</Label>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-labelledby={`${id}-method`}
              value={chosen}
              // GitHub keeps the way that was chosen when it was asked to wait.
              disabled={busy || whenReady}
              onValueChange={(next) => {
                const picked = methods.find((other) => other === next)
                if (picked) {
                  setMethod(picked)
                }
              }}
            >
              {methods.map((other) => (
                <ToggleGroupItem key={other} value={other}>
                  <span className="text-xs">{methodText(other, t)}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ) : null}
        {problem ? (
          <p role="alert" className="text-xs text-destructive">
            {problem}
          </p>
        ) : null}
        {confirms ? (
          <p role="alert">
            {now === 'warns'
              ? t(
                  'quibo.shell.merge.confirmWarns',
                  '{{reason}} Merge it into {{base}} anyway? This cannot be undone here.',
                  { reason: reason ?? '', base: state.base }
                )
              : t(
                  'quibo.shell.merge.confirm',
                  'Merge it into {{base}} now? This cannot be undone here.',
                  { base: state.base }
                )}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => onOpenUrl(target.url)}>
          <ExternalLink />
          {t('quibo.shell.merge.openGithub', 'Open on GitHub')}
        </Button>
        {canMerge ? (
          <Button
            type="button"
            variant={confirms && now === 'warns' ? 'destructive' : 'default'}
            disabled={busy}
            onClick={() => (confirms ? send('now') : setConfirms(true))}
          >
            {busy ? <LoadingSpinner className="size-3.5" /> : null}
            {confirms
              ? t('quibo.shell.merge.yesMerge', 'Yes, merge it')
              : t('quibo.shell.merge.mergeNow', 'Merge now')}
          </Button>
        ) : (
          <Button type="button" disabled={busy} onClick={onClose}>
            {t('quibo.shell.merge.close', 'Close')}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}

/** Whether a pull request waits for the person or merges by itself, and the button to merge it. */
export function QuiboMergeDialog({
  target,
  onOpenUrl,
  onClose
}: {
  target: QuiboMergeTarget
  onOpenUrl: (url: string) => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { state, busy, problem, refresh, merge } = useQuiboMerge(target.url)
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        scrollable
        className="dark"
        style={{ ...QUIBO_SHELL_THEME_VARS }}
        data-testid="quibo-merge"
      >
        <DialogHeader>
          <DialogTitle>
            {t('quibo.shell.merge.title', 'How {{pull}} merges', { pull: target.label })}
          </DialogTitle>
          <DialogDescription>
            {[target.repo, state?.status === 'ready' ? state.title : null]
              .filter(Boolean)
              .join(' · ')}
          </DialogDescription>
        </DialogHeader>
        {state === null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoadingSpinner className="size-3.5" />
            {t('quibo.shell.merge.reading', 'Asking GitHub')}
          </p>
        ) : state.status === 'ready' ? (
          <MergeForm
            state={state}
            target={target}
            busy={busy}
            problem={problem}
            onMerge={merge}
            onOpenUrl={onOpenUrl}
            onClose={onClose}
          />
        ) : (
          <>
            <p role="alert" className="text-sm">
              {state.status === 'needs-update'
                ? t('quibo.shell.merge.needsUpdate', 'Update Quibo to merge from here.')
                : t('quibo.shell.merge.unread', 'GitHub could not be read: {{error}}', {
                    error: state.error
                  })}
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => void refresh()}>
                {t('quibo.shell.merge.again', 'Try again')}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
