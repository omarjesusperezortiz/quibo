import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import type { QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'
import { cn } from '@/lib/class-names'
import { TicketFullPage, type TicketPane } from '../quibo-tickets/TicketPage'
import { TicketTabList } from '../quibo-tickets/TicketTabList'
import { useNotionCard } from './use-notion-card'
import { checkedHttpsUrl } from './quibo-https-url'
import type { QuiboPipelineRowActions } from './QuiboPipelineRow'
import { pipelineRowTone } from './quibo-state-tone'
import { QuiboTicketActions, QuiboTicketApproval } from './QuiboTicketActions'
import { QuiboTicketMenu } from './QuiboTicketMenu'
import { QuiboTicketChanges } from './QuiboTicketChanges'
import { drawerWidthStyle, QuiboTicketDrawerResizeHandle } from './QuiboTicketDrawerResizeHandle'
import { QuiboTicketAgents, type QuiboStandingAgents } from './QuiboTicketAgents'
import { QuiboTicketDrawerHeader, QuiboTicketExpandHint } from './QuiboTicketDrawerHeader'
import { QuiboTicketSpec, QuiboTicketSpecCard } from './QuiboTicketSpec'
import { QuiboAnswerAgent } from './QuiboAnswerAgent'
import { QuiboMissingTicket } from './QuiboMissingTicket'
import type { QuiboCloudSessionHandlers } from './QuiboCloudSessionActions'
import { QuiboTicketMessages } from './QuiboTicketMessages'
import { QuiboTicketCloudSessions } from './QuiboTicketCloudSessions'
import { QuiboTicketMore } from './QuiboTicketMore'
import { QuiboTicketCosts, QuiboTicketEvaluationSection } from './QuiboTicketReports'
import { ticketStatusLabel } from './QuiboTicketStage'
import { QuiboTicketSummary } from './QuiboTicketSummary'
import { ticketName } from './quibo-external-ticket'
import { useQuiboDrawerTicket } from './use-quibo-drawer-ticket'
import type { QuiboSourcedTicket } from './quibo-work-items'
import { useQuiboTicketComments, useQuiboTicketSteps } from './use-quibo-ticket-steps'
import type { QuiboPipelineData } from './use-quibo-pipeline-rows'
import type { QuiboShellState } from './use-quibo-shell-state'
import type { QuiboTicketDrawerState, QuiboTicketTab } from './use-quibo-ticket-drawer'
import { useQuiboSpecChoice } from './use-quibo-spec-choice'
import { useTicketChangesQuestion } from './use-ticket-changes-question'

const WIDTHS = { compact: 460, expanded: 720 }
const NOTION_HOST = /(^|\.)notion\.(so|com|site)$/

type TicketDataProps = Omit<QuiboPipelineData, 'state' | 'activeOrg'> &
  Pick<QuiboPipelineRowActions, 'onOpenWorkspace' | 'onOpenCloudSession'> &
  QuiboCloudSessionHandlers & {
    state: QuiboShellState
    notionOrganisationId: string | undefined
    agents: QuiboStandingAgents
    onOpenWorkflow: (ticket: QuiboSourcedTicket) => void
  }

// The workspace browser is hidden behind the lists, so a link opened there would not be seen.
const openExternal = (url: string): void => {
  openAppHttpLink(url, { destination: 'system' })
}

const isNotionUrl = (value: string | null | undefined): boolean => {
  const url = checkedHttpsUrl(value)
  return url !== null && NOTION_HOST.test(new URL(url).hostname)
}

function OpenTicket({
  drawer,
  opened,
  activeOrg,
  widths,
  onWidthChange,
  notionOrganisationId,
  state,
  agents,
  worktreesByRepo,
  ...data
}: TicketDataProps & {
  drawer: QuiboTicketDrawerState
  opened: NonNullable<QuiboTicketDrawerState['opened']>
  activeOrg: QuiboOrgSummary
  widths: typeof WIDTHS
  onWidthChange: (widths: typeof WIDTHS) => void
}): React.JSX.Element {
  const t = useTranslate()
  const panelRef = useRef<HTMLElement>(null)
  const detail = useQuiboDrawerTicket({
    ticket: opened.ticket,
    state,
    activeOrg,
    worktreesByRepo,
    ...data
  })
  const card = useNotionCard(opened.ticket, state, notionOrganisationId, opened.reloads)
  const { ticket, lastTicket, row, computer } = detail
  const steps = useQuiboTicketSteps(ticket, computer?.snapshot?.syncedAt ?? null)
  const messages = useQuiboTicketComments(ticket, computer?.snapshot?.syncedAt ?? null)
  const { expanded, full } = opened
  const question = useTicketChangesQuestion(ticket, row?.prUrl ?? null)
  const spec = useQuiboSpecChoice(question, detail, state.computers)

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true })
  }, [opened.id, full])
  // A decided approval or Expand takes its focused button with it, and Escape needs the focus here.
  const { busyActionId } = state
  useEffect(() => {
    if (document.activeElement === document.body) {
      panelRef.current?.focus({ preventScroll: true })
    }
  }, [busyActionId, ticket, expanded])

  const named = ticket ?? lastTicket
  const title = card?.task.title ?? named?.title ?? ''
  const cardUrl = card?.task.url || row?.sourceUrl || null
  const fromNotion = card !== null || isNotionUrl(cardUrl)
  const internal = named?.internal === true
  const gone = !ticket && !card
  const actions: QuiboPipelineRowActions = {
    onOpenUrl: openExternal,
    onOpenWorkspace: data.onOpenWorkspace,
    onOpenCloudSession: data.onOpenCloudSession
  }

  const cloudSessionsSection = (
    <QuiboTicketCloudSessions
      detail={detail}
      orgName={activeOrg.name}
      repos={data.repos}
      onTeleport={data.onTeleport}
      onCloudSessionsChanged={data.onCloudSessionsChanged}
    />
  )
  const openTicket = ({ key, id }: QuiboSourcedTicket): void =>
    drawer.change({ ticket: { kind: 'engine', key, id }, full: false })

  const menu = (
    <QuiboTicketMenu
      ticket={ticket}
      actorRole={computer?.snapshot?.actorRole ?? null}
      onCancelTicket={state.cancelTicket}
      onEditTicket={fromNotion ? null : state.editTicket}
    />
  )
  const actionBar = (
    <QuiboTicketActions detail={detail} state={state}>
      {card?.task.url ? (
        <Button
          variant="outline"
          size="xs"
          className="h-7"
          onClick={() => openExternal(card.task.url)}
        >
          <ExternalLink />
          {t('quibo.shell.drawer.openIn', 'Open in {{place}}', { place: card.boardName })}
        </Button>
      ) : null}
    </QuiboTicketActions>
  )
  const answers =
    ticket?.status === 'needs-owner' &&
    detail.waitsAtGate &&
    !ticket.heldBy &&
    computer?.snapshot?.actorRole !== 'viewer'
  const messagesSection = (all: boolean): React.ReactNode => (
    <QuiboTicketMessages messages={messages} all={all}>
      {answers ? <QuiboAnswerAgent key={ticket.key} ticket={ticket} state={state} /> : null}
    </QuiboTicketMessages>
  )
  const more = (
    <>
      <QuiboTicketMore
        detail={detail}
        steps={steps}
        card={card}
        worktreesByRepo={worktreesByRepo}
        {...actions}
      />
      {ticket?.source ? (
        <QuiboTicketCosts ticket={ticket} source={ticket.source} computer={computer} />
      ) : null}
      {ticket?.source && ticket.status === 'done' ? (
        <QuiboTicketEvaluationSection ticket={ticket} source={ticket.source} computer={computer} />
      ) : null}
    </>
  )
  const conversations = (
    <>
      <QuiboTicketAgents detail={detail} agents={agents} {...actions} />
      {cloudSessionsSection}
      <QuiboTicketMessages messages={messages} all />
    </>
  )
  const { tab: wanted } = opened
  const selectTab = (tab: QuiboTicketTab): void => drawer.change({ tab })
  const pending = detail.approvals[0]
  const decision = pending ? (
    <div className="border-t border-border pt-4">
      <QuiboTicketApproval
        approval={pending}
        busy={state.busyActionId === pending.key}
        onDecide={(choice, note) => void state.decideApproval(pending, choice, note)}
      />
    </div>
  ) : null
  const panesOf = (whole: boolean): TicketPane<QuiboTicketTab>[] => [
    {
      id: 'overview',
      label: t('quibo.ticket.tabOverview', 'Overview'),
      waits:
        ticket?.status === 'needs-approval' || ticket?.status === 'needs-owner'
          ? t('quibo.ticket.waitsHere', 'Something waits for you here')
          : undefined,
      content: (
        <>
          {actionBar}
          <QuiboTicketSummary
            detail={detail}
            steps={steps}
            messages={messagesSection(whole || expanded)}
            cloudSessions={cloudSessionsSection}
            spec={
              spec ? (
                <QuiboTicketSpecCard
                  spec={spec.spec}
                  deciding={ticket?.status === 'needs-approval'}
                  onOpen={() => selectTab('spec')}
                />
              ) : null
            }
            card={card}
            agents={agents}
            onOpenTicket={openTicket}
            onOpenWorkflow={data.onOpenWorkflow}
            {...actions}
          />
          {whole || expanded ? more : null}
        </>
      )
    },
    ...(spec
      ? [
          {
            id: 'spec' as const,
            label: t('quibo.shell.factory.openSpec', 'Spec'),
            content: (
              <QuiboTicketSpec choice={spec} wide={whole} onOpenUrl={openExternal}>
                {decision}
              </QuiboTicketSpec>
            )
          }
        ]
      : []),
    ...(question
      ? [
          {
            id: 'changes' as const,
            label: t('quibo.ticket.tabChanges', 'Changes'),
            content: <QuiboTicketChanges question={question} onOpenUrl={openExternal} />
          }
        ]
      : []),
    ...(ticket
      ? [
          {
            id: 'conversations' as const,
            label: t('quibo.ticket.tabConversations', 'Conversations'),
            count:
              (row?.cloudSessions.length ?? 0) +
              (messages?.status === 'ready' ? messages.comments.length : 0),
            content: conversations
          }
        ]
      : [])
  ]
  // A tab goes when its document does.
  const shownTab = (panes: readonly TicketPane<QuiboTicketTab>[]): QuiboTicketTab =>
    panes.some(({ id }) => id === wanted) ? wanted : 'overview'

  if (full) {
    const panes: TicketPane<QuiboTicketTab>[] = gone
      ? [
          {
            id: 'overview',
            label: t('quibo.ticket.tabOverview', 'Overview'),
            content: <QuiboMissingTicket detail={detail} />
          }
        ]
      : panesOf(true)
    return (
      <section
        ref={panelRef}
        tabIndex={-1}
        aria-label={t('quibo.shell.drawer.fullLabel', 'Ticket: {{title}}', { title })}
        data-quibo-ticket-drawer="full"
        className="flex min-h-0 flex-1 flex-col outline-none"
      >
        <TicketFullPage
          ticket={{
            id: named ? ticketName(named) : '',
            title,
            status: !ticket
              ? ((card?.result?.ok ? card.result.task.status : card?.task.status) ?? '')
              : ticketStatusLabel(row, ticket.status, t),
            statusTone: row ? pipelineRowTone(row) : undefined
          }}
          panes={panes.map((pane) => ({
            ...pane,
            content:
              pane.id === 'overview' ? (
                <div className="mx-auto max-w-4xl pt-4">
                  <div className="flex justify-end px-4">{menu}</div>
                  {pane.content}
                </div>
              ) : pane.id === 'conversations' ? (
                <div className="mx-auto max-w-4xl">{pane.content}</div>
              ) : (
                pane.content
              )
          }))}
          selected={shownTab(panes)}
          onSelect={selectTab}
          onBack={() => drawer.change({ full: false })}
        />
      </section>
    )
  }

  const panes = gone ? [] : panesOf(false)
  const selected = shownTab(panes)
  const mode = expanded ? 'expanded' : 'compact'
  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label={t('quibo.shell.drawer.label', 'Ticket')}
      data-quibo-ticket-drawer={mode}
      data-testid="quibo-ticket-drawer"
      className="absolute inset-y-0 right-0 z-20 flex flex-col border-l border-border bg-background text-foreground outline-none"
      style={{ width: drawerWidthStyle(widths[mode]) }}
    >
      <QuiboTicketDrawerResizeHandle
        panelRef={panelRef}
        width={widths[mode]}
        onWidthChange={(width) => onWidthChange({ ...widths, [mode]: width })}
      />
      <QuiboTicketDrawerHeader
        detail={detail}
        title={title}
        source={fromNotion ? 'notion' : internal ? 'internal' : 'engine'}
        expanded={expanded}
        gone={gone}
        menu={menu}
        showsComputer={state.activeComputer.isAllMachines === true}
        onExpandedChange={(next) => drawer.change({ expanded: next })}
        onFull={internal ? null : () => drawer.change({ full: true })}
        onClose={drawer.list.close}
      />
      {panes.length > 1 ? (
        <TicketTabList
          tabs={panes}
          selected={selected}
          label={t('quibo.ticket.parts', 'Parts of the ticket')}
          onSelect={selectTab}
        />
      ) : null}
      <div
        key={selected}
        className={cn(
          'min-h-0 flex-1 overflow-y-auto scrollbar-sleek',
          selected === 'overview' && panes.length > 1 && 'pt-3'
        )}
      >
        {gone ? (
          <QuiboMissingTicket detail={detail} />
        ) : (
          panes.find(({ id }) => id === selected)?.content
        )}
        {selected === 'overview' && !gone && !expanded ? (
          <QuiboTicketExpandHint
            onlyCard={!ticket}
            onExpand={() => drawer.change({ expanded: true })}
          />
        ) : null}
      </div>
    </aside>
  )
}

/**
 * The Tasks and Pipeline lists with the ticket drawer over them. A row opens it through
 * `useQuiboTicketDrawer().list`; the full view covers the list, which stays as it was.
 */
export function QuiboTicketDrawerHost({
  drawer,
  children,
  ...data
}: TicketDataProps & {
  drawer: QuiboTicketDrawerState
  children: React.ReactNode
}): React.JSX.Element {
  const [widths, setWidths] = useState(WIDTHS)
  const { opened } = drawer
  const { activeOrg } = data.state
  return (
    <>
      <div className={opened?.full ? 'hidden' : 'contents'}>{children}</div>
      {opened && activeOrg ? (
        <OpenTicket
          key={
            opened.ticket.kind === 'notion' ? opened.ticket.task.id : JSON.stringify(opened.ticket)
          }
          drawer={drawer}
          opened={opened}
          activeOrg={activeOrg}
          widths={widths}
          onWidthChange={setWidths}
          {...data}
        />
      ) : null}
    </>
  )
}
