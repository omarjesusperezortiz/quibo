import type { QuiboCloudSession } from '../../../../shared/quibo/cloud-session'
import type { CloudSessionLive } from '../../../../shared/quibo/cloud-status/cloud-session-live'
import { AGENT_STORE, ORG } from './quibo-shell.test-fixture'
import {
  later,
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
const CLOUD: DrawerFixture = {
  snapshot: {
    ...SEEDED,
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
    'quibo.listCloudSessions': [
      cloud('Screen', 'Build screen', {
        state: 'waiting',
        since: Date.parse(later(3)),
        tool: 'Bash',
        command: 'pnpm add left-pad',
        events: [{ event: 'PermissionRequest', at: Date.parse(later(3)) }]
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
