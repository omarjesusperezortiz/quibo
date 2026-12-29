import type React from 'react'
import { Cloud, ExternalLink, FileText, Globe, SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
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

/** Everything a ticket's row opens besides the ticket itself, as far as it is known. */
export function QuiboPipelineRowLinks({
  row: { sourceUrl, specUrl, previewUrl, workspaceId, cloudSession },
  onOpenUrl,
  onOpenWorkspace,
  onOpenCloudSession
}: QuiboPipelineRowActions & {
  row: Pick<
    QuiboPipelineRow,
    'sourceUrl' | 'specUrl' | 'previewUrl' | 'workspaceId' | 'cloudSession'
  >
}): React.JSX.Element {
  const t = useTranslate()
  const links = [
    { label: t('quibo.shell.factory.openCard', 'Card'), url: sourceUrl, icon: <ExternalLink /> },
    { label: t('quibo.shell.factory.openSpec', 'Spec'), url: specUrl, icon: <FileText /> },
    { label: t('quibo.shell.factory.openPreview', 'Preview'), url: previewUrl, icon: <Globe /> }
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
