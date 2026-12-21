import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** @returns {{ ref: string, commit: string, orcaVersion: string }} */
export function readUpstreamBase(cwd = process.cwd()) {
  const fields = Object.fromEntries(
    readFileSync(join(cwd, 'UPSTREAM_BASE'), 'utf8')
      .split('\n')
      .filter((line) => line.trim() && !line.startsWith('#'))
      .map((line) => line.split('=').map((part) => part.trim()))
  )
  const base = { ref: fields.ref, commit: fields.commit, orcaVersion: fields.orca_version }
  if (!base.ref || !/^[0-9a-f]{40}$/.test(base.commit ?? '') || !isSemver(base.orcaVersion)) {
    throw new Error('UPSTREAM_BASE needs ref=, a 40-character commit= and orca_version=x.y.z')
  }
  return base
}

export function readQuiboVersion(cwd = process.cwd()) {
  const version = readFileSync(join(cwd, 'QUIBO_VERSION'), 'utf8').trim()
  if (!isSemver(version)) {
    throw new Error(`QUIBO_VERSION is not x.y.z: ${version}`)
  }
  return version
}

// Why: the app version stays on Orca's line so plugin engine ranges and update ordering keep
// working; the Quibo release and build ride in the prerelease part. Parsed by src/shared/quibo-version.ts.
export function createQuiboBuildVersion({ orcaVersion, quiboVersion, timestamp, commit }) {
  if (!isSemver(orcaVersion) || !isSemver(quiboVersion)) {
    throw new Error(`Versions must be x.y.z: ${orcaVersion}, ${quiboVersion}`)
  }
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) {
    throw new Error('Build timestamp is invalid.')
  }
  const sanitizedCommit = commit.replace(/[^0-9A-Za-z-]/g, '').slice(0, 12)
  if (!sanitizedCommit) {
    throw new Error('Git commit identity is empty.')
  }
  return `${orcaVersion}-quibo.${quiboVersion}.${timestamp}.${sanitizedCommit}`
}

export function getQuiboBuildIdentity(cwd = process.cwd()) {
  const commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
    cwd,
    encoding: 'utf8'
  }).trim()
  const version = createQuiboBuildVersion({
    orcaVersion: readUpstreamBase(cwd).orcaVersion,
    quiboVersion: readQuiboVersion(cwd),
    timestamp: Date.now(),
    commit
  })
  return { commit, version }
}

function isSemver(value) {
  return typeof value === 'string' && /^\d+\.\d+\.\d+$/.test(value)
}
