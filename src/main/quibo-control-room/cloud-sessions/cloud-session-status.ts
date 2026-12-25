import { isCloudSessionId } from '../../../shared/quibo/cloud-session'
import {
  cloudSessionLive,
  type CloudSessionLive
} from '../../../shared/quibo/cloud-status/cloud-session-live'
import type { CloudSessionRecord } from './cloud-session-store'
import { readRepositoryCloudStatus, type RepositoryCloudStatus } from './cloud-status-github'

// Every open window and the engine ask; one GitHub read serves them all.
const REFRESH_MS = 5_000
/** Claude archives idle sessions, and old ones only cost reads. */
const FOLLOWED_MS = 7 * 24 * 60 * 60_000
const MAX_FOLLOWED = 40

type StatusRead = { key: string; at: number; status: Promise<RepositoryCloudStatus | null> }
const lastReadByRepo = new Map<string, StatusRead>()

function readStatus(repo: string, ids: readonly string[]): Promise<RepositoryCloudStatus | null> {
  const key = ids.join()
  const last = lastReadByRepo.get(repo)
  if (last?.key === key && Date.now() - last.at < REFRESH_MS) {
    return last.status
  }
  // A failed read keeps what was last known rather than showing a working session as unknown.
  const status = readRepositoryCloudStatus(repo, ids).catch(() => last?.status ?? null)
  lastReadByRepo.set(repo, { key, at: Date.now(), status })
  return status
}

export type CloudSessionStatus = { live: CloudSessionLive | null; branch: string | null }

/** What a session reported; null live when it says nothing and never promised to. */
export function cloudSessionStatus(
  record: Pick<CloudSessionRecord, 'id' | 'recordedAt' | 'reports'>,
  status: RepositoryCloudStatus | null,
  now: number
): CloudSessionStatus {
  const file = status?.files.get(record.id)
  const reports = file ? file.events.length > 0 : Boolean(status && record.reports)
  return {
    live: reports ? cloudSessionLive(file?.events ?? [], Date.parse(record.recordedAt), now) : null,
    branch: file?.branch ?? null
  }
}

/** The followed sessions of one repository, by id. */
export async function readCloudSessionStatuses(
  repo: string,
  records: readonly CloudSessionRecord[]
): Promise<Map<string, CloudSessionStatus>> {
  const now = Date.now()
  const followed = records
    .filter(
      ({ id, recordedAt }) => isCloudSessionId(id) && now - Date.parse(recordedAt) < FOLLOWED_MS
    )
    .slice(0, MAX_FOLLOWED)
  if (followed.length === 0) {
    return new Map()
  }
  const status = await readStatus(
    repo,
    followed.map(({ id }) => id)
  )
  return new Map(followed.map((record) => [record.id, cloudSessionStatus(record, status, now)]))
}
