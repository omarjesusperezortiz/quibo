import { isAbsolute } from 'node:path'
import { runProcess } from '@orca/process-host'
import type { HostAgent } from '../bridge/host-contract'
import { remoteKey, type OrgProject } from './worker-org'
import { parseWorkerName } from './worker-list'

const TTL_MS = 60_000
const TIMEOUT_MS = 5_000

export type RemoteReaderOptions = { run?: typeof runProcess; now?: () => number }

/** Reads git remotes for the worker list; answers are kept for a minute, as panels poll. */
export function createRemoteReader({ run = runProcess, now = Date.now }: RemoteReaderOptions = {}) {
  const cache = new Map<string, { at: number; value: Promise<unknown> }>()

  function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    for (const [stale, { at }] of cache) {
      if (now() - at >= TTL_MS) {
        cache.delete(stale)
      }
    }
    const value = (cache.get(key)?.value as Promise<T> | undefined) ?? load()
    if (!cache.has(key)) {
      cache.set(key, { at: now(), value })
    }
    return value
  }

  async function readOrigin(folder: string): Promise<string | null> {
    try {
      const result = await run({
        program: 'git',
        // The configured URL: an insteadOf rewrite must not hide which repository it is.
        args: ['-C', folder, 'config', '--get', 'remote.origin.url'],
        timeoutMs: TIMEOUT_MS
      })
      return result.code === 0 && !result.timedOut ? result.stdout.trim() || null : null
    } catch {
      return null
    }
  }

  const origin = async (folder: string): Promise<string | null> =>
    isAbsolute(folder) ? cached(`folder ${folder}`, () => readOrigin(folder)) : null

  return {
    /** Remote URL by pane id, for seat-named workers whose folder has one. */
    async agents(
      agents: readonly HostAgent[],
      repoRemotes: () => Promise<ReadonlyMap<string, string>>
    ): Promise<ReadonlyMap<string, string>> {
      const found = await Promise.all(
        agents
          .filter((agent) => agent.name && parseWorkerName(agent.name))
          .map(async ({ paneId, seatId, cwd, host }) => {
            // Why: the same path on this machine may be another repository, so git only runs for local panes.
            if (host && host !== 'local') {
              const repos = await cached('repos', () => repoRemotes().catch(() => new Map()))
              return [paneId, repos.get(seatId.split('::')[0]) ?? null] as const
            }
            return [paneId, cwd ? await origin(cwd) : null] as const
          })
      )
      return new Map(found.flatMap(([paneId, url]) => (url ? [[paneId, url] as const] : [])))
    },
    /** The Engine's projects with the remote behind each repo. */
    projects: (projects: readonly Pick<OrgProject, 'repo' | 'folder'>[]): Promise<OrgProject[]> =>
      Promise.all(
        projects.map(async ({ repo, folder }) => ({
          repo,
          folder,
          remoteUrl: repo && (remoteKey(repo) ? repo : await origin(repo))
        }))
      )
  }
}
