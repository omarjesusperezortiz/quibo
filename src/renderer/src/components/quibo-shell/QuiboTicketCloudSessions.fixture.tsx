import type { QuiboCloudSession } from '../../../../shared/quibo/cloud-session'
import type { CloudSessionLive } from '../../../../shared/quibo/cloud-status/cloud-session-live'
import { AGENT_STORE, ORG, waitFor } from './quibo-shell.test-fixture'
import {
  later,
  pause,
  pressLabel,
  pipelineTicket,
  SEEDED,
  type DrawerFixture
} from './quibo-ticket-drawer.test-fixture'

const cloud = (id: string, title: string, live: CloudSessionLive): QuiboCloudSession => ({
  id: `session_01Sample${id}`,
  ticket: 'T-101',
  org: ORG.name,
  title,
  model: 'opus',
  projectPath: '/work/shop',
  repo: 'acme-robotics/shop',
  recordedAt: later(1),
  status: 'branch',
  branch: `claude/cart-${id.toLowerCase()}`,
  prNumber: null,
  reports: true,
  live
})
const STEPS = [
  { name: 'Plan', kind: 'agent', runsOn: 'claude-cloud' },
  { name: 'Build screen', kind: 'agent', runsOn: 'claude-cloud' },
  { name: 'Checks', kind: 'check', returnsTo: 'Build screen' },
  { name: 'Your approval', kind: 'person', needsApproval: true, passesOn: 'merge' }
]
const minute = (minutes: number): number => Date.parse(later(3)) + minutes * 60_000

const CLOUD: DrawerFixture = {
  snapshot: {
    ...SEEDED,
    tickets: SEEDED.tickets.map((ticket) =>
      ticket.number === 101 ? { ...ticket, place: { index: 1, steps: STEPS } } : ticket
    ),
    projects: [{ id: 'shop', name: 'shop', branch: 'main', liveSessions: 0 }]
  },
  store: {
    ...AGENT_STORE,
    repos: (AGENT_STORE?.repos ?? []).map((repo) => ({
      ...repo,
      gitRemoteIdentity: {
        canonicalKey: 'github.com/acme-robotics/shop',
        remoteName: 'origin',
        remoteUrl: 'https://github.com/acme-robotics/shop.git'
      }
    }))
  },
  place: 1,
  answers: {
    'quibo.getTicketSteps': { status: 'ready', steps: STEPS, place: 1, moves: [] },
    'quibo.getOrgDirectory': {
      status: 'ready',
      identity: null,
      members: null,
      workflows: [{ name: 'feature', steps: STEPS }]
    },
    'quibo.listCloudSessions': [
      cloud('Screen', 'Build screen', {
        state: 'waiting',
        since: Date.parse(later(3)),
        tool: 'Bash',
        command: 'pnpm add left-pad',
        events: [
          { event: 'SessionStart', at: minute(-4) },
          { event: 'UserPromptSubmit', at: minute(-3) },
          { event: 'PostToolUse', at: minute(-2), tool: 'Edit' },
          { event: 'PostToolUse', at: minute(-1), tool: 'Bash', command: 'pnpm typecheck' },
          { event: 'PermissionRequest', at: minute(0), tool: 'Bash', command: 'pnpm add left-pad' }
        ]
      }),
      cloud('Engine', 'Build engine side', {
        state: 'running',
        since: Date.parse(later(2)),
        events: []
      }),
      cloud('Plan', 'Plan', {
        state: 'idle',
        since: Date.parse(later(2)),
        events: [{ event: 'Stop', at: Date.parse(later(2)) }]
      })
    ],
    'quibo.getCloudStatusSetup': {
      status: 'missing',
      repo: 'acme-robotics/shop',
      isPrivate: false
    }
  }
}

export const sessions = pipelineTicket('Checkout page', [], CLOUD)
export const full = pipelineTicket('Checkout page', ['Open full view'], CLOUD)
export const newSession = pipelineTicket('Checkout page', ['New cloud session'], CLOUD)

const opened = pipelineTicket('Checkout page', [], { ...CLOUD, width: 1240 })
/** From the ticket to its workflow, with the waiting step open. */
export const workflow = {
  ...opened,
  interact: async (frame: HTMLElement) => {
    await opened.interact?.(frame)
    await pressLabel('Open in Workflows')
    ;(await waitFor('[data-testid="quibo-workflow"] button[title="Build screen"]')).click()
    await pause()
  }
}
