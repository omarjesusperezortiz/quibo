import type { ComponentFixture } from '../../component-fixtures/component-fixture'
import type { QuiboOrgSnapshot } from '../../../../shared/quibo/control-room-types'
import type { NotionTask } from '../../../../shared/notion/notion-tasks'
import { ASKED } from './quibo-ticket-messages-sample'
import {
  AGENT_TICKETS,
  AT,
  HEALTH,
  ORG,
  settled,
  shell,
  stubShell,
  waitFor
} from './quibo-shell.test-fixture'

import {
  DONE,
  DRAWER,
  EXPAND_HINT,
  OPEN,
  ROW,
  SEEDED,
  later,
  pause,
  pipelineTicket,
  pressLabel,
  scrolledTo,
  type DrawerFixture
} from './quibo-ticket-drawer.test-fixture'

export const compact = pipelineTicket('Checkout page', [], { place: 2 })
export const expanded = pipelineTicket('Checkout page', ['Expand'], { place: 2 })
export const expandedRest = scrolledTo(
  'activity',
  pipelineTicket('Checkout page', [EXPAND_HINT], { place: 2 })
)
export const fullView = pipelineTicket('Checkout page', ['Open full view'], { place: 2 })
export const narrow = pipelineTicket('Checkout page', [], { width: 640, place: 2 })
export const stepUnknown = pipelineTicket('Checkout page')
export const stepsUnread = pipelineTicket('Retry failed payments', [], {
  answers: { 'quibo.getTicketSteps': undefined }
})
export const needsApproval = pipelineTicket('Search by order number', [], { place: 4 })
export const rejecting = pipelineTicket('Search by order number', ['Reject'], { place: 4 })
export const needsOwner = pipelineTicket('Retry failed payments', [], { place: 1 })
export const question = pipelineTicket('Retry failed payments', [], ASKED)
export const open = pipelineTicket('Export invoices')
const spec = (path: string, content: string) => ({
  'quibo.getTicketSpec': { status: 'ready', path, content, headOid: 'c6e898910000', url: null }
})
const TEXT = spec(
  'docs/spec-T-105.md',
  '# Search by order number\n\nPeople can find an order by its number.\n\n1. A search box on the orders page\n2. One request for each search\n\n## The screen\n\nThe box sits above the list.\n\n## What we save\n\n| Field | Why |\n| --- | --- |\n| number | To find it again |\n\n## Still to decide\n\nHow many results fit on a page?'
)
const PAGE = spec(
  'docs/spec-T-105.html',
  '<h2>Search</h2><p id="n">0 results</p><button onclick="n.textContent=1+parseInt(n.textContent)+\' results\'">Search</button><script>n.textContent="2 results"</script>'
)
const WITH_PR: QuiboOrgSnapshot = {
  ...SEEDED,
  tickets: SEEDED.tickets.map((ticket) =>
    ticket.id === AGENT_TICKETS[2].id ? { ...ticket, facts: SEEDED.tickets[0].facts } : ticket
  )
}
const specTicket = (answers: DrawerFixture['answers'], labels: readonly string[]) =>
  pipelineTicket('Search by order number', labels, { place: 4, snapshot: WITH_PR, answers })
export const specInOverview = specTicket(TEXT, [])
export const specTab = specTicket(TEXT, ['Spec'])
export const specFull = specTicket(TEXT, ['Open full view', 'Spec'])
export const specPage = specTicket(PAGE, ['Spec'])
const HELD: QuiboOrgSnapshot = {
  ...SEEDED,
  tickets: SEEDED.tickets.map((ticket) =>
    ticket.id === OPEN.id ? { ...ticket, awaitingLaunch: true } : ticket
  )
}
export const internal = pipelineTicket('Export invoices', [], {
  snapshot: {
    ...SEEDED,
    tickets: SEEDED.tickets.map((ticket) =>
      ticket.id === OPEN.id ? { ...ticket, internal: true, assignedTo: 'architect' } : ticket
    )
  }
})
const linkedApps = new Map([
  [AGENT_TICKETS[0].id, 'shop-web'],
  [OPEN.id, 'shop-api'],
  [DONE.id, 'shop-emails']
])
const LINKED: QuiboOrgSnapshot = {
  ...SEEDED,
  tickets: SEEDED.tickets.map((ticket) => ({
    ...ticket,
    ...(linkedApps.has(ticket.id) ? { groupId: 'g', appName: linkedApps.get(ticket.id) } : {}),
    ...(ticket.id === DONE.id && SEEDED.tickets[0].facts
      ? { facts: { ...SEEDED.tickets[0].facts, prNumber: 32, prState: 'merged' as const } }
      : {})
  }))
}
export const linked = scrolledTo(
  'linked-tickets',
  pipelineTicket('Checkout page', [], { place: 2, snapshot: LINKED })
)
export const waitingForLaunch = pipelineTicket('Export invoices', [], { snapshot: HELD })
export const waitingForLaunchFull = pipelineTicket('Export invoices', ['Open full view'], {
  snapshot: HELD
})
export const doneEvaluated = scrolledTo(
  'evaluation',
  pipelineTicket('Show the delivery date', ['Expand'], { place: 5 })
)
export const done = pipelineTicket('Show the delivery date', [], {
  place: 5,
  snapshot: {
    ...SEEDED,
    tickets: SEEDED.tickets.map((ticket) =>
      ticket.id === DONE.id
        ? { ...ticket, lastRun: { machineId: 'studio', claimedAt: later(20) } }
        : ticket
    )
  }
})
export const viewerMayNotDecide = pipelineTicket('Search by order number', [], {
  place: 4,
  snapshot: {
    ...SEEDED,
    actorRole: 'viewer',
    approvals: SEEDED.approvals.map((approval) => ({ ...approval, canDecide: false }))
  }
})
export const olderComputer = pipelineTicket('Checkout page', ['Expand'], {
  snapshot: { ...SEEDED, unread: undefined, claims: [] },
  answers: {
    'quibo.getUsage': { status: 'needs-update', part: 'engine' },
    'quibo.getEvals': undefined,
    'quibo.getTicketSteps': { status: 'needs-update' }
  }
})

function goneTicket(title: string, after: QuiboOrgSnapshot): ComponentFixture {
  const opened = pipelineTicket(title)
  return {
    ...opened,
    interact: async (frame) => {
      await opened.interact?.(frame)
      stubShell(async () => [ORG], after, HEALTH)()
      const refresh = [...document.querySelectorAll<HTMLElement>('button')].find(
        (button) => button.textContent === 'Refresh'
      )
      refresh?.click()
      await pause(600)
    }
  }
}

export const gone = goneTicket('Checkout page', { ...SEEDED, tickets: SEEDED.tickets.slice(1) })
export const unread = goneTicket('Checkout page', { ...SEEDED, tickets: [], unread: ['tickets'] })

const CARD: NotionTask = {
  id: 'card-1',
  title: 'Draft the spring newsletter',
  url: 'https://www.notion.so/card-1',
  status: 'Not started',
  bucket: 'todo',
  assignees: ['Ada Sample'],
  priority: 'High',
  lastEditedTime: AT
}

function notionCard(ok: boolean, labels: readonly string[] = []): ComponentFixture {
  const org = { ...ORG, id: 'sample', name: 'Learning Heroes Sample' }
  const answer = stubShell(async () => [org], { ...SEEDED, org }, HEALTH)
  return {
    ...shell(
      async () => [org],
      async () => {
        await settled()
        ;(await waitFor('[data-testid="quibo-nav-tasks"]')).click()
        await waitFor(ROW)
        const row = [...document.querySelectorAll<HTMLElement>(ROW)].find((found) =>
          found.textContent?.includes(CARD.title)
        )
        row?.click()
        await waitFor(DRAWER)
        await pause()
        for (const label of labels) {
          await pressLabel(label)
        }
      }
    ),
    setup: () => {
      answer()
      Object.assign(window.api, {
        notion: {
          ...window.api.notion,
          status: async () => ({ connected: true, workspace: null }),
          listTasks: async () => ({
            ok: true,
            dataSourceName: 'Sample Board',
            tasks: [CARD],
            nextCursor: null
          }),
          getTask: async () =>
            ok
              ? {
                  ok: true,
                  task: CARD,
                  markdown: 'Three short stories and one picture.',
                  truncated: true,
                  readOnly: true
                }
              : { ok: false, error: 'Synthetic failure' }
        }
      })
    }
  }
}

export const notion = notionCard(true)
export const notionExpanded = notionCard(true, ['Expand'])
export const notionUnread = notionCard(false, ['Expand'])
export const doneWithoutWorkflow = pipelineTicket('Show the delivery date', [], {
  snapshot: {
    ...SEEDED,
    tickets: SEEDED.tickets.map((ticket) =>
      ticket.id === DONE.id
        ? { ...ticket, workflowName: null, facts: SEEDED.tickets[0].facts, pullRequest: null }
        : ticket
    )
  }
})
