import type React from 'react'
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import CommentMarkdown from '@/components/comment-markdown/CommentMarkdown'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  NativeChatMessage,
  NativeChatToolCallBlock,
  NativeChatToolResultBlock
} from '../../../../shared/native-chat/native-chat-types'
import { describeToolInput } from '../../../../shared/native-chat/tools/native-chat-tool-summary'

const MAX_OUTPUT = 4000

type Line =
  | { kind: 'text'; key: string; role: 'user' | 'assistant' | 'system'; text: string }
  | {
      kind: 'tool'
      key: string
      call: NativeChatToolCallBlock
      result: NativeChatToolResultBlock | null
    }

function linesOf(messages: readonly NativeChatMessage[]): Line[] {
  const results = new Map<string, NativeChatToolResultBlock>()
  for (const block of messages.flatMap(({ blocks }) => blocks)) {
    if (block.type === 'tool-result' && block.callId) {
      results.set(block.callId, block)
    }
  }
  return messages.flatMap(({ id, role, blocks }) =>
    blocks.flatMap((block, index): Line[] => {
      const key = `${id}:${index}`
      if (block.type === 'tool-call') {
        const result = (block.callId && results.get(block.callId)) || null
        return [{ kind: 'tool', key, call: block, result }]
      }
      const spoken = role === 'user' || role === 'assistant' || role === 'system'
      return block.type === 'text' && spoken && block.text.trim()
        ? [{ kind: 'text', key, role, text: block.text }]
        : []
    })
  )
}

function ToolLine({ call, result }: Extract<Line, { kind: 'tool' }>): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const output = result?.output.trim() ?? ''
  const what = describeToolInput(call.input)
  return (
    <div className="flex min-w-0 flex-col gap-1 text-xs">
      <button
        type="button"
        disabled={!output}
        aria-expanded={output ? open : undefined}
        className="flex min-w-0 items-center gap-1.5 rounded-sm text-left text-muted-foreground outline-none enabled:hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => setOpen(!open)}
      >
        <ChevronRight
          aria-hidden
          className={cn('size-3 shrink-0', open && 'rotate-90', !output && 'invisible')}
        />
        <span className={cn('shrink-0 font-medium', result?.isError && 'text-destructive')}>
          {call.name}
        </span>
        <span className="truncate font-mono">{what}</span>
      </button>
      {open ? (
        <pre className="max-h-64 overflow-auto rounded-md border border-border bg-card px-2.5 py-2 font-mono text-2xs whitespace-pre-wrap scrollbar-sleek">
          {output.length > MAX_OUTPUT ? `${output.slice(0, MAX_OUTPUT)}…` : output}
        </pre>
      ) : null}
    </div>
  )
}

/** What a person and the agent said, with what the agent ran in between. */
export function QuiboConversationMessages({
  messages
}: {
  messages: readonly NativeChatMessage[]
}): React.JSX.Element {
  const t = useTranslate()
  const [tools, setTools] = useState(true)
  const lines = linesOf(messages)
  const hasTools = lines.some(({ kind }) => kind === 'tool')
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {hasTools ? (
        <Button
          variant="link"
          size="inlineText"
          className="self-end"
          onClick={() => setTools(!tools)}
        >
          <span className="text-xs">
            {tools
              ? t('quibo.shell.sessions.hideTools', 'Hide tool steps')
              : t('quibo.shell.sessions.showTools', 'Show tool steps')}
          </span>
        </Button>
      ) : null}
      {lines.map((line) =>
        line.kind === 'tool' ? (
          tools ? (
            <ToolLine {...line} key={line.key} />
          ) : null
        ) : line.role === 'user' ? (
          <div
            key={line.key}
            className="ml-auto max-h-96 max-w-[85%] overflow-y-auto rounded-xl bg-secondary px-3 py-2 text-[13px] break-words whitespace-pre-wrap scrollbar-sleek"
          >
            {line.text}
          </div>
        ) : (
          <div
            key={line.key}
            className={cn(
              'min-w-0 text-[13px] break-words',
              line.role === 'system' && 'text-xs text-muted-foreground'
            )}
          >
            <CommentMarkdown content={line.text} variant="document" />
          </div>
        )
      )}
    </div>
  )
}
