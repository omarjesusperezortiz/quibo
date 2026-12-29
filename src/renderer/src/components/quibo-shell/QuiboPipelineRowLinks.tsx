import type React from 'react'
import { Cloud, ExternalLink, FileText, Globe, SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { rowPullRequests } from './quibo-row-pull-requests'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import type { QuiboPipelineRowActions } from './QuiboPipelineRow'

function RowAction({
  label,
  onClick,
  children
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost-inset" size="icon-xs" aria-label={label} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

/** Opens the preview, or lists them when the change has several. */
function RowPreviews({
  row,
  onOpenUrl
}: { row: QuiboPipelineRow } & Pick<
  QuiboPipelineRowActions,
  'onOpenUrl'
>): React.JSX.Element | null {
  const t = useTranslate()
  const previews = [row, ...row.linked]
    .flatMap(rowPullRequests)
    .flatMap((pull) => pull.previews.map((preview) => ({ ...preview, pull })))
  const label = t('quibo.shell.factory.openPreview', 'Preview')
  if (previews.length < 2) {
    return previews[0] ? (
      <RowAction label={label} onClick={() => onOpenUrl(previews[0].url)}>
        <Globe />
      </RowAction>
    ) : null
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost-inset" size="icon-xs" aria-label={label} title={label}>
          <Globe />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="dark w-72" style={{ ...QUIBO_SHELL_THEME_VARS }}>
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        {previews.map(({ name, url, pull }) => (
          <DropdownMenuItem key={`${pull.key} ${url}`} onSelect={() => onOpenUrl(url)}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">{name ?? new URL(url).host}</span>
              <span className="truncate text-xs text-muted-foreground">
                {[pull.label, pull.repo].filter(Boolean).join(' ')}
              </span>
            </span>
            <ExternalLink />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Everything a ticket's row opens besides the ticket itself, as far as it is known. */
export function QuiboPipelineRowLinks({
  row,
  onOpenUrl,
  onOpenWorkspace,
  onOpenCloudSession
}: QuiboPipelineRowActions & {
  row: QuiboPipelineRow
}): React.JSX.Element {
  const t = useTranslate()
  const { sourceUrl, specUrl, workspaceId, cloudSession } = row
  const links = [
    { label: t('quibo.shell.factory.openCard', 'Card'), url: sourceUrl, icon: <ExternalLink /> },
    { label: t('quibo.shell.factory.openSpec', 'Spec'), url: specUrl, icon: <FileText /> }
  ]
  return (
    <>
      {links.map(({ label, url, icon }) =>
        url ? (
          <RowAction key={label} label={label} onClick={() => onOpenUrl(url)}>
            {icon}
          </RowAction>
        ) : null
      )}
      <RowPreviews row={row} onOpenUrl={onOpenUrl} />
      {workspaceId ? (
        <RowAction
          label={t('quibo.shell.factory.openTerminal', 'Terminal')}
          onClick={() => onOpenWorkspace(workspaceId)}
        >
          <SquareTerminal />
        </RowAction>
      ) : null}
      {cloudSession ? (
        <RowAction
          label={t('quibo.shell.factory.openCloudSession', 'Cloud session')}
          onClick={() => onOpenCloudSession(cloudSession)}
        >
          <Cloud />
        </RowAction>
      ) : null}
    </>
  )
}
