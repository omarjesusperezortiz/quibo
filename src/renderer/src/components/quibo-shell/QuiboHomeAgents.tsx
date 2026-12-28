import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { QuiboAgentWaitingBadge } from './QuiboAgentWaitingBadge'
import { QuiboHomeCard, QuiboHomeCardNote, QuiboHomeRow } from './QuiboHomeCard'
import { QuiboStatePill } from './QuiboStatePill'
import type { QuiboStateTone } from './quibo-state-tone'

const PREVIEW_COUNT = 6

export type QuiboHomeSession = {
  id: string
  agent: string
  /** The ticket it works on. */
  about: string | null
  place: string
  state: { label: string; tone: QuiboStateTone }
  onOpen: () => void
}

export function QuiboHomeAgents({
  sessions,
  liveCount,
  waitingCount,
  known,
  loading,
  onOpenAll
}: {
  sessions: readonly QuiboHomeSession[]
  liveCount: number
  waitingCount: number
  /** False when nobody said how many agents run. */
  known: boolean
  loading: boolean
  onOpenAll: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const hidden = sessions.length - PREVIEW_COUNT
  return (
    <QuiboHomeCard
      title={t('quibo.shell.home.agentsWorking', 'Agents working')}
      count={
        <>
          <span
            data-testid="quibo-home-agents-active"
            className="text-muted-foreground tabular-nums"
          >
            {known ? liveCount : '–'}
          </span>
          {waitingCount > 0 ? <QuiboAgentWaitingBadge count={waitingCount} /> : null}
        </>
      }
      link={t('quibo.shell.home.allSessions', 'All sessions')}
      onOpen={onOpenAll}
    >
      {sessions.length === 0 ? (
        <QuiboHomeCardNote>
          {known
            ? t(
                'quibo.shell.home.noAgents',
                'No agents running right now. Launch a task or open Sessions to start one.'
              )
            : loading
              ? t('quibo.shell.home.agentsLoading', 'Reading agents…')
              : t('quibo.shell.home.agentsUnread', 'Could not read the agents.')}
        </QuiboHomeCardNote>
      ) : (
        <ul className="divide-y divide-border">
          {sessions.slice(0, PREVIEW_COUNT).map(({ id, agent, about, place, state, onOpen }) => (
            <QuiboHomeRow
              key={id}
              title={<span className="font-medium">{agent}</span>}
              detail={[about, place].filter(Boolean).join(' · ')}
              onOpen={onOpen}
            >
              <QuiboStatePill tone={state.tone}>{state.label}</QuiboStatePill>
            </QuiboHomeRow>
          ))}
        </ul>
      )}
      {hidden > 0 ? (
        <p className="px-1.5 pt-2 text-xs text-muted-foreground">
          {t('quibo.shell.home.more', 'and {{number}} more', { number: hidden })}
        </p>
      ) : null}
    </QuiboHomeCard>
  )
}
