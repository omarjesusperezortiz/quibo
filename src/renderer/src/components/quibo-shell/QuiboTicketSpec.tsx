import type React from 'react'
import { useMemo, useRef, useState } from 'react'
import { ExternalLink, FileText } from 'lucide-react'
import CommentMarkdown from '@/components/comment-markdown/CommentMarkdown'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { NativeChatVisualFrame } from '../native-chat/media/visuals/NativeChatVisualFrame'
import { specExcerpt, specParts } from './quibo-spec-parts'
import { QuiboTicketNote, QuiboTicketSection } from './QuiboTicketSection'
import type { QuiboShownSpec } from './use-quibo-ticket-spec'

type ReadySpec = Extract<QuiboShownSpec, { status: 'ready' }>

const isPage = (spec: ReadySpec): boolean => /\.html?$/i.test(spec.path)
const fileName = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

/** A page an agent wrote, in the same closed frame as the visuals in a chat, so its buttons work. */
function SpecPage({ spec }: { spec: ReadySpec }): React.JSX.Element {
  const t = useTranslate()
  const scopeRef = useRef<HTMLDivElement>(null)
  const [retired, setRetired] = useState(false)
  const document = useMemo(
    () => ({
      revision: `${spec.headOid}:${spec.path}`,
      html: spec.content,
      path: spec.path,
      // The other policy of the frame blocks the page's own scripts.
      hasLocalImages: false
    }),
    [spec.headOid, spec.path, spec.content]
  )
  return (
    <div ref={scopeRef} className="min-w-0">
      {retired ? (
        <QuiboTicketNote>
          {t('quibo.shell.spec.pageStopped', 'This page stopped answering, so Quibo closed it.')}
        </QuiboTicketNote>
      ) : (
        <NativeChatVisualFrame
          key={document.revision}
          document={document}
          title={fileName(spec.path)}
          themeScope={scopeRef}
          onRetired={() => setRetired(true)}
        />
      )}
    </div>
  )
}

function SpecText({ spec, wide }: { spec: ReadySpec; wide: boolean }): React.JSX.Element {
  const t = useTranslate()
  const bodyRef = useRef<HTMLDivElement>(null)
  const parts = useMemo(
    () =>
      specParts(spec.content).map((title, index) => ({ id: `${index} ${title}`, title, index })),
    [spec.content]
  )
  const show = (index: number): void =>
    bodyRef.current?.querySelectorAll('h2')[index]?.scrollIntoView({ block: 'start' })
  return (
    <div className={cn('flex min-w-0 flex-col gap-4', wide && 'lg:flex-row lg:gap-10')}>
      {parts.length > 1 ? (
        <nav
          aria-label={t('quibo.shell.spec.parts', 'Parts of the document')}
          className={cn(
            'flex shrink-0 flex-wrap gap-x-4 gap-y-1',
            wide && 'lg:sticky lg:top-0 lg:w-52 lg:flex-col lg:items-start lg:self-start'
          )}
        >
          {parts.map(({ id, title, index }) => (
            <Button key={id} variant="link-quiet" size="inlineText" onClick={() => show(index)}>
              <span className="truncate">{title}</span>
            </Button>
          ))}
        </nav>
      ) : null}
      <div ref={bodyRef} className="min-w-0 flex-1 text-sm break-words">
        <CommentMarkdown content={spec.content} variant="document" expandImages />
      </div>
    </div>
  )
}

/** The document a person approves, readable without leaving Quibo. */
export function QuiboTicketSpec({
  spec,
  wide = false,
  onOpenUrl,
  children
}: {
  spec: QuiboShownSpec
  /** The full view has room for the list of parts beside the text. */
  wide?: boolean
  onOpenUrl: (url: string) => void
  /** The decision on it. */
  children?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const url = spec.status === 'ready' || spec.status === 'link' ? spec.url : null
  return (
    <div data-testid="quibo-ticket-spec" className="flex flex-col gap-4 p-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
        <FileText aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        {spec.status === 'ready' ? (
          <>
            <span className="truncate font-mono" title={spec.path}>
              {fileName(spec.path)}
            </span>
            <span className="text-muted-foreground">
              {t('quibo.shell.spec.commit', 'at commit {{commit}}', {
                commit: spec.headOid.slice(0, 7)
              })}
            </span>
          </>
        ) : spec.status === 'link' ? (
          <span className="min-w-0 truncate font-mono">{spec.url}</span>
        ) : null}
        {url ? (
          <Button variant="outline" size="xs" className="ml-auto" onClick={() => onOpenUrl(url)}>
            <ExternalLink />
            {t('quibo.shell.spec.openOutside', 'Open in the browser')}
          </Button>
        ) : null}
      </div>
      {spec.status === 'ready' ? (
        isPage(spec) ? (
          <SpecPage spec={spec} />
        ) : (
          <SpecText spec={spec} wide={wide} />
        )
      ) : spec.status === 'link' ? (
        <QuiboTicketNote>
          {t('quibo.shell.spec.elsewhere', 'The ticket links to a spec outside its repository.')}
        </QuiboTicketNote>
      ) : (
        <QuiboTicketNote>
          {spec.status === 'needs-update'
            ? t(
                'quibo.shell.spec.needsUpdate',
                'Update Quibo on this ticket’s computer to read it.'
              )
            : t('quibo.shell.spec.unavailable', 'Could not read the spec: {{error}}', {
                error: spec.error
              })}
        </QuiboTicketNote>
      )}
      {children}
    </div>
  )
}

/** The spec at a glance in the overview, with its first lines while a person decides. */
export function QuiboTicketSpecCard({
  spec,
  deciding,
  onOpen
}: {
  spec: QuiboShownSpec
  deciding: boolean
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const excerpt = deciding && spec.status === 'ready' && !isPage(spec) && specExcerpt(spec.content)
  return (
    <QuiboTicketSection id="spec" title={t('quibo.shell.factory.openSpec', 'Spec')}>
      <div className="flex min-w-0 flex-col gap-2 rounded-md border border-border bg-card px-3 py-2.5">
        {spec.status === 'ready' ? (
          <span className="truncate font-mono text-muted-foreground">{fileName(spec.path)}</span>
        ) : null}
        {excerpt ? (
          <div className="min-w-0 text-sm break-words">
            <CommentMarkdown content={excerpt} variant="document" />
          </div>
        ) : null}
        <Button variant="link" size="inlineText" className="self-start" onClick={onOpen}>
          {spec.status === 'ready' && isPage(spec)
            ? t('quibo.shell.spec.openPage', 'Open the spec, it is a page you can try')
            : t('quibo.shell.spec.open', 'Open the spec')}
        </Button>
      </div>
    </QuiboTicketSection>
  )
}
