import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { readUpstreamBase } from './quibo-upstream-base.mjs'

export const LEDGER_PATH = 'docs/UPSTREAM_PATCHES.md'
const LEDGER_HEADING = '## Ledger'
const DEFAULT_OWNER = 'omarjesusperezortiz'

// Quibo code lives under any path segment that starts with "quibo"; upstream has none.
export function isQuiboOwned(path) {
  return /(?:^|\/)quibo/i.test(path) || path === 'UPSTREAM_BASE' || path === LEDGER_PATH
}

const toUpstreamBrand = (line) =>
  line.replace(/Quibo/g, 'Orca').replace(/quibo/g, 'orca').replace(/QUIBO/g, 'ORCA')

/** True when every changed line only swaps the product name, which a sync re-applies mechanically. */
export function isRebrandOnlyPatch(patch) {
  if (/^(?:Binary files|GIT binary patch|old mode|new mode)/m.test(patch)) {
    return false
  }
  const hunks = patch.split(/^@@[^\n]*\n/m).slice(1)
  if (hunks.length === 0) {
    return false
  }
  return hunks.every((hunk) => {
    const lines = hunk.split('\n').filter((line) => !line.startsWith('\\'))
    const removed = lines.filter((line) => line.startsWith('-')).map((line) => line.slice(1))
    const added = lines.filter((line) => line.startsWith('+')).map((line) => line.slice(1))
    return (
      removed.length === added.length &&
      removed.every((line, i) => line !== added[i] && toUpstreamBrand(added[i]) === line)
    )
  })
}

/**
 * Splits the fork's divergence from the pinned upstream base.
 * @returns {{ base: string, patched: string[], rebranded: string[], added: string[], owned: string[] }}
 */
export function auditDivergence({ cwd = process.cwd(), base = readUpstreamBase(cwd).commit } = {}) {
  const git = (...args) =>
    execFileSync('git', ['-c', 'core.quotePath=false', ...args], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 1024 * 1024 * 1024
    })
  const diffArgs = ['--no-renames', '--no-color', '--no-ext-diff', base, 'HEAD']
  const fields = git('diff', '--name-status', '-z', ...diffArgs).split('\0')
  /** @type {{ status: string, path: string }[]} */
  const changes = []
  for (let i = 0; i + 1 < fields.length; i += 2) {
    changes.push({ status: fields[i], path: fields[i + 1] })
  }
  // Why: one patch for the whole tree; files come in the same order as --name-status.
  const patches = git('diff', '-U0', ...diffArgs)
    .split(/^diff --git /m)
    .slice(1)
  if (patches.length !== changes.length) {
    throw new Error(`Diff listed ${changes.length} files but produced ${patches.length} patches`)
  }
  const result = { base, patched: [], rebranded: [], added: [], owned: [] }
  changes.forEach(({ status, path }, i) => {
    if (isQuiboOwned(path)) {
      result.owned.push(path)
    } else if (status === 'A') {
      result.added.push(path)
    } else if (status === 'M' && isRebrandOnlyPatch(patches[i])) {
      result.rebranded.push(path)
    } else {
      result.patched.push(path)
    }
  })
  return result
}

/** @returns {Map<string, { reason: string, owner: string }>} */
export function parseLedger(text) {
  const start = text.indexOf(`\n${LEDGER_HEADING}\n`)
  if (start === -1) {
    throw new Error(`${LEDGER_PATH} has no "${LEDGER_HEADING}" section`)
  }
  const section = text.slice(start + LEDGER_HEADING.length + 2).split(/\n## /)[0]
  const rows = new Map()
  for (const line of section.split('\n')) {
    const match = /^\|\s*`([^`]+)`\s*\|([^|]*)\|([^|]*)\|\s*$/.exec(line)
    if (match) {
      rows.set(match[1], { reason: match[2].trim(), owner: match[3].trim() })
    }
  }
  return rows
}

export function checkLedger(audit, rows) {
  const patched = new Set(audit.patched)
  return {
    missing: audit.patched.filter((path) => !rows.has(path)),
    stale: [...rows.keys()].filter((path) => !patched.has(path)),
    incomplete: [...rows].filter(([, row]) => !row.reason || !row.owner).map(([path]) => path)
  }
}

function ticketReasons({ cwd, base }) {
  const log = execFileSync(
    'git',
    [
      '-c',
      'core.quotePath=false',
      'log',
      '--no-merges',
      '--format=%x1e%s',
      '--name-only',
      'HEAD',
      '--not',
      base
    ],
    { cwd, encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 }
  )
  /** @type {Map<string, string>} */
  const reasons = new Map()
  for (const entry of log.split('\x1e').slice(1)) {
    const [subject, ...paths] = entry.split('\n').filter(Boolean)
    // Why: squashed upstream syncs touch everything and say nothing about why Quibo diverges.
    if (/merge upstream|sync from stablyai/i.test(subject)) {
      continue
    }
    const reason = subject
      .replace(/\s*\(#\d+\)$/, '')
      .replace(/[|`]/g, "'")
      .slice(0, 110)
    for (const path of paths) {
      if (!reasons.has(path)) {
        reasons.set(path, reason)
      }
    }
  }
  return reasons
}

export function writeLedger({ cwd = process.cwd(), audit }) {
  const file = join(cwd, LEDGER_PATH)
  const text = readFileSync(file, 'utf8')
  const rows = parseLedger(text)
  const reasons = ticketReasons({ cwd, base: audit.base })
  const table = [
    '| File | Reason | Owner |',
    '| ---- | ------ | ----- |',
    ...[...audit.patched].sort().map((path) => {
      const row = rows.get(path)
      const reason = row?.reason || reasons.get(path) || 'TODO: why Quibo patches this file'
      return `| \`${path}\` | ${reason} | ${row?.owner || DEFAULT_OWNER} |`
    })
  ].join('\n')
  const start = text.indexOf(`\n${LEDGER_HEADING}\n`) + LEDGER_HEADING.length + 2
  const rest = text.slice(start)
  const next = rest.search(/\n## /)
  const after = next === -1 ? '\n' : rest.slice(next)
  writeFileSync(file, `${text.slice(0, start)}\n${table}\n${after}`)
}

function summarize(audit) {
  const byArea = new Map()
  for (const path of audit.patched) {
    const area = path
      .split('/')
      .slice(0, path.startsWith('src/') ? 3 : 2)
      .join('/')
    byArea.set(area, (byArea.get(area) ?? 0) + 1)
  }
  const lines = [
    `Pinned upstream base: ${audit.base}`,
    `Upstream files patched (ledger rows): ${audit.patched.length}`,
    `Upstream files with rebrand-only changes: ${audit.rebranded.length}`,
    `Files added outside Quibo-owned paths: ${audit.added.length}`,
    `Files under Quibo-owned paths: ${audit.owned.length}`,
    'Patched files by area:'
  ]
  for (const [area, count] of [...byArea].sort((a, b) => b[1] - a[1]).slice(0, 20)) {
    lines.push(`  ${String(count).padStart(4)} ${area}`)
  }
  return lines.join('\n')
}

function main(argv) {
  const flag = (name) => argv.includes(name)
  const baseIndex = argv.indexOf('--base')
  const cwd = process.cwd()
  const audit = auditDivergence({
    cwd,
    ...(baseIndex !== -1
      ? {
          base: execFileSync('git', ['rev-parse', argv[baseIndex + 1]], {
            cwd,
            encoding: 'utf8'
          }).trim()
        }
      : {})
  })
  if (flag('--write-ledger')) {
    writeLedger({ cwd, audit })
  }
  console.log(summarize(audit))
  if (flag('--list')) {
    for (const key of ['patched', 'rebranded', 'added']) {
      console.log(`\n${key}:`)
      audit[key].forEach((path) => console.log(`  ${path}`))
    }
  }
  if (!existsSync(join(cwd, LEDGER_PATH))) {
    console.error(`Missing ${LEDGER_PATH}`)
    return 1
  }
  const { missing, stale, incomplete } = checkLedger(
    audit,
    parseLedger(readFileSync(join(cwd, LEDGER_PATH), 'utf8'))
  )
  const problems = [
    ['Patched upstream files with no ledger row', missing],
    ['Ledger rows for files that no longer differ from upstream', stale],
    ['Ledger rows without a reason or owner', incomplete]
  ].filter(([, paths]) => paths.length > 0)
  for (const [title, paths] of problems) {
    console.error(`\n${title} (${paths.length}):`)
    paths.forEach((path) => console.error(`  ${path}`))
  }
  if (problems.length > 0) {
    console.error(
      `\nUpdate ${LEDGER_PATH}: move Quibo logic into a quibo* folder behind a small hook, or add a row saying why the upstream file must change. ` +
        '`node config/scripts/quibo-core-guard.mjs --write-ledger` adds and drops rows for you.'
    )
    return flag('--check') ? 1 : 0
  }
  console.log(`\n${LEDGER_PATH} matches the divergence.`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  process.exitCode = main(process.argv.slice(2))
}
