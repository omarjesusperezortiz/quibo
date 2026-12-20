// Invented tickets: column, id, workflow, title, worker, pull request number, usage.
type Row = [string, string, string, string, string, number | null, string]
const ROWS: Row[] = [
  ['queued', 'DEMO-101', 'feature', 'Add dark mode to the settings page', '', null, ''],
  ['queued', 'DEMO-102', 'bugfix', 'Fix date filter off by one day', '', null, ''],
  ['queued', 'DEMO-103', 'chore', 'Update the build image', '', null, ''],
  ['spec', 'DEMO-104', 'feature', 'Export reports as CSV', 'spec-1', null, '12k tokens'],
  ['spec', 'DEMO-105', 'feature', 'Remember the last opened project', 'spec-2', null, ''],
  ['spec', 'DEMO-106', 'research', 'Compare two queue libraries', 'spec-1', null, '30k tokens'],
  ['in-progress', 'DEMO-107', 'feature', 'Bulk archive old notes', 'builder-1', null, '84k tokens'],
  ['in-progress', 'DEMO-108', 'bugfix', 'Keep scroll position after refresh', 'builder-2', 41, ''],
  [
    'in-progress',
    'DEMO-109',
    'feature',
    'Keyboard shortcuts for the list view',
    'builder-3',
    null,
    ''
  ],
  ['review', 'DEMO-110', 'bugfix', 'Stop duplicate email reminders', 'review-1', 38, '51k tokens'],
  ['review', 'DEMO-111', 'feature', 'Show sync status in the header', 'review-2', 39, ''],
  ['review', 'DEMO-112', 'chore', 'Remove the unused legacy parser', 'review-1', 40, ''],
  ['done', 'DEMO-113', 'feature', 'Search by tag', 'builder-1', 35, '96k tokens'],
  ['done', 'DEMO-114', 'bugfix', 'Handle empty CSV uploads', 'builder-2', 36, ''],
  ['done', 'DEMO-115', 'chore', 'Rotate the log files weekly', 'builder-3', 37, '']
]

const columns = Object.fromEntries(
  ['queued', 'spec', 'in-progress', 'review', 'done'].map((column) => [
    column,
    ROWS.filter(([phase]) => phase === column).map(
      ([phase, id, workflow, title, worker, pr, usage], index) => ({
        id,
        phase,
        workflow,
        title,
        worker,
        usage,
        autoClose: phase === 'done' ? null : index !== 1,
        pr: pr ? { label: `PR #${pr}`, href: `https://example.com/pull/${pr}` } : null,
        morePrs: id === 'DEMO-113' ? 1 : 0,
        reason: '',
        needsHuman: id === 'DEMO-110',
        canary: false
      })
    )
  ])
)

// Claimed or pinned cards; the rest are unclaimed, or claimed by a worker on this machine.
const MACHINES = {
  here: 'MacBook',
  labels: {
    'DEMO-101': 'mini',
    'DEMO-102': 'cloud',
    'DEMO-104': 'mini',
    'DEMO-105': 'cloud',
    'DEMO-110': 'mini',
    'DEMO-113': 'cloud'
  }
}

const TICKET = {
  id: 'DEMO-104',
  title: 'Export reports as CSV',
  phase: 'spec',
  workflow: 'feature',
  worker: 'spec-1',
  spec: 'Add an **Export CSV** button to the reports page.\n\n- Columns match the table\n- Dates use ISO 8601',
  prs: [],
  events: [
    { id: 1, at: 1_767_000_000_000, kind: 'claimed', cmd: '', by: 'spec-1', text: '' },
    {
      id: 2,
      at: 1_767_000_600_000,
      kind: 'comment',
      cmd: '',
      by: 'spec-1',
      text: 'Spec ready for review.'
    }
  ],
  truncated: false
}

// A merged-and-red pair of pull requests, so CI results show on a ticket.
const REVIEWED = {
  ...TICKET,
  id: 'DEMO-110',
  title: 'Stop duplicate email reminders',
  phase: 'review',
  workflow: 'bugfix',
  worker: 'review-1',
  prs: [
    { label: 'PR #38', href: 'https://example.com/pull/38', status: 'CI passed' },
    { label: 'PR #42', href: 'https://example.com/pull/42', status: 'CI failed' }
  ]
}

const PANELS = [
  { name: 'pull-requests', label: 'Pull requests', pollSeconds: 3600 },
  { name: 'releases', label: 'Releases', pollSeconds: 3600 }
]

const PANEL_CONTENT = {
  rows: {
    columns: ['Pull request', 'Ticket', 'Title', 'CI', 'Review'],
    rows: [
      {
        key: '38',
        cells: ['#38', 'DEMO-110', 'Stop duplicate email reminders', 'Passed', 'Approved'],
        tone: 'success'
      },
      {
        key: '39',
        cells: ['#39', 'DEMO-111', 'Show sync status in the header', 'Running', 'Waiting'],
        tone: 'warning'
      },
      {
        key: '40',
        cells: ['#40', 'DEMO-112', 'Remove the unused legacy parser', 'Failed', 'Changes asked'],
        tone: 'danger'
      }
    ],
    truncated: false
  },
  data: {
    sections: [
      {
        title: 'Checks',
        counters: [
          { label: 'Passed', value: 12 },
          { label: 'Failed', value: 1 },
          { label: 'Running', value: 2 }
        ],
        fields: [
          { label: 'Branch', value: 'main' },
          { label: 'Last run', value: '4 minutes ago' }
        ]
      }
    ],
    truncated: false
  }
}

const mail = (
  id: number,
  sender: string,
  recipient: string,
  ticket: string,
  text: string,
  status: 'queued' | 'notified' | 'acked' | 'replied'
) => ({
  id,
  sender,
  recipient,
  ticket,
  text,
  urgent: id === 3,
  unread: recipient === 'you',
  mine: recipient === 'you',
  at: 1_767_000_000_000 + id * 600_000,
  status
})

const MESSAGES = [
  mail(1, 'you', 'spec-1', 'DEMO-104', 'Please keep the column order.', 'replied'),
  mail(2, 'spec-1', 'you', 'DEMO-104', 'Done. The spec is ready for review.', 'notified'),
  mail(
    3,
    'review-1',
    'you',
    'DEMO-110',
    'CI failed on PR #42: two reminder tests time out on Windows.',
    'queued'
  ),
  mail(4, 'builder-2', 'review-1', '', 'The fix for scroll position is pushed.', 'acked')
]

export async function answer(name: string, input?: unknown): Promise<unknown> {
  if (name === 'messages') {
    return { messages: MESSAGES, error: null }
  }
  if (name === 'panels') {
    return { hub: true, panels: PANELS, problems: [] }
  }
  if (name === 'panel-content') {
    return PANEL_CONTENT
  }
  if (name === 'panel-audit') {
    return []
  }
  if (name === 'budget') {
    return { lines: [], more: 0, routes: [], advice: null, sample: false }
  }
  if (name === 'outbox') {
    return { reconnecting: false, entries: [] }
  }
  if (name === 'health') {
    const router = { component: 'router', status: 'ok', detail: '' }
    return { project: 'demo', components: [router], error: null }
  }
  if (name === 'machine-labels') {
    return MACHINES
  }
  if (name === 'tickets') {
    const statusLabels = { needsHuman: 'Needs human', canary: null }
    return { columns, unmapped: [], error: null, statusLabels }
  }
  if (name === 'organisations') {
    return { names: ['Acme', 'Demo Labs'], active: 'Acme', sample: false }
  }
  if (name === 'needs-omar') {
    const items = [
      {
        key: 'a',
        reason: 'approval',
        title: 'Approve the merge for DEMO-110',
        detail: 'Review passed; waiting for you.',
        ticket: 'DEMO-110'
      },
      {
        key: 'b',
        reason: 'spec',
        title: 'Read the spec for DEMO-104',
        detail: 'Export reports as CSV.',
        ticket: 'DEMO-104'
      },
      {
        key: 'c',
        reason: 'merge',
        title: 'DEMO-111 · Show sync status in the header',
        detail: 'PR #39 is waiting for you to review and merge',
        ticket: 'DEMO-111'
      },
      {
        key: 'd',
        reason: 'goal',
        title: 'Goal off track: Ship reporting',
        detail: 'Behind the target date.',
        ticket: ''
      }
    ]
    return { items, total: items.length, warnings: [] }
  }
  if (name === 'ticket') {
    const reviewed = JSON.stringify(input).includes('DEMO-110')
    return { ticket: reviewed ? REVIEWED : TICKET, error: null, sample: true }
  }
  if (name === 'engine-actions') {
    const idle = { launch: false, approvalId: null, approvalBlocked: false, allowOnce: [] }
    const tickets = {
      'DEMO-101': { ...idle, launch: true },
      'DEMO-104': { ...idle, approvalId: 'approval-1' }
    }
    return { organisation: 'Acme', online: true, tickets, error: null }
  }
  return name === 'outage' ? { offline: [] } : 0
}
