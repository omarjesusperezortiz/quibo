import type React from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import {
  CLAUDE_SETTINGS_PATH,
  CLOUD_STATUS_BRANCH,
  CLOUD_STATUS_SCRIPT_PATH
} from '../../../../shared/quibo/cloud-status/cloud-status-paths'
import type { CloudStatusSetup } from '../../../../shared/quibo/cloud-status/cloud-status-setup'
import { openCheckedUrl } from './quibo-https-url'

/** Whether the app's sessions tell Quibo their state, and the step that makes them do so. */
export function QuiboCloudStatusSetup({
  setup,
  busy,
  onPropose
}: {
  setup: CloudStatusSetup
  busy: boolean
  onPropose: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [asked, setAsked] = useState(false)
  if (setup.status === 'installed') {
    return null
  }
  if (setup.status === 'missing' && asked) {
    return (
      <div className="flex flex-col items-start gap-2 rounded-md border border-border p-3 text-xs">
        <p>
          {t(
            'quibo.shell.cloudSetup.what',
            'Quibo opens a pull request on {{repo}} that adds {{script}} and its hooks in {{settings}}. Nothing changes before you merge it.',
            { repo: setup.repo, script: CLOUD_STATUS_SCRIPT_PATH, settings: CLAUDE_SETTINGS_PATH }
          )}
        </p>
        <p>
          {t(
            'quibo.shell.cloudSetup.published',
            'Cloud sessions then write their state to the branch {{branch}}: the event, the tool and the start of the command, with secrets taken out. Never prompts or answers.',
            { branch: CLOUD_STATUS_BRANCH }
          )}
        </p>
        {setup.isPrivate ? null : (
          <p className="text-status-warning">
            {t(
              'quibo.shell.cloudSetup.public',
              'This repository is public, so anyone can read that branch.'
            )}
          </p>
        )}
        <Button type="button" variant="outline" size="xs" disabled={busy} onClick={onPropose}>
          {t('quibo.shell.cloudSetup.propose', 'Open the pull request')}
        </Button>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span className="min-w-0 flex-1">
        {setup.status === 'missing'
          ? t(
              'quibo.shell.cloudSetup.missing',
              'Sessions of this app do not tell Quibo what they are doing yet.'
            )
          : setup.status === 'proposed'
            ? t(
                'quibo.shell.cloudSetup.proposed',
                'Merge the pull request to see what its sessions are doing.'
              )
            : setup.status === 'not-own'
              ? t(
                  'quibo.shell.cloudSetup.notOwn',
                  'Quibo only adds status hooks to your own repositories, so this session will not show what it is doing.'
                )
              : t(
                  'quibo.shell.cloudSetup.unavailable',
                  'Could not check whether its sessions tell Quibo what they are doing.'
                )}
      </span>
      {setup.status === 'missing' ? (
        <Button type="button" variant="outline" size="xs" onClick={() => setAsked(true)}>
          {t('quibo.shell.cloudSetup.setUp', 'Set up…')}
        </Button>
      ) : setup.status === 'proposed' ? (
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => openCheckedUrl(setup.pullRequestUrl)}
        >
          {t('quibo.shell.cloudSetup.open', 'Open pull request')}
        </Button>
      ) : null}
    </div>
  )
}
