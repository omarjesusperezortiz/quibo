import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { auditDivergence, checkLedger, parseLedger } from './quibo-core-guard.mjs'

let repo

const git = (...args) =>
  execFileSync(
    'git',
    ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args],
    { cwd: repo, encoding: 'utf8', stdio: 'pipe' }
  )

function commit(files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), content)
  }
  git('add', '-A')
  git('commit', '-qm', 'c')
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'quibo-core-guard-'))
  git('init', '-q', '-b', 'main')
  commit({
    'src/main/core.ts': 'a\nb\n',
    'src/main/gone.ts': 'a',
    'src/main/brand.ts': 'const name = "Orca"\nkeep\nOrca app, orca cli\n',
    'src/main/brand-and-logic.ts': 'const name = "Orca"\n'
  })
})

afterEach(() => rmSync(repo, { recursive: true, force: true }))

it('ledgers logic patches to upstream files and only counts rebrands and Quibo-owned paths', () => {
  const base = git('rev-parse', 'HEAD').trim()
  git('rm', '-q', 'src/main/gone.ts')
  commit({
    UPSTREAM_BASE: `ref=main\ncommit=${base}\norca_version=1.0.0\n`,
    'src/main/core.ts': 'a\nB\n',
    'src/main/brand.ts': 'const name = "Quibo"\nkeep\nQuibo app, quibo cli\n',
    'src/main/brand-and-logic.ts': 'const name = "Quibo"\nextra()\n',
    'src/main/añadido file.ts': 'a',
    'src/main/quibo-usage/a.ts': 'a',
    'src/packages/quibo-engine/src/a.ts': 'a',
    'resources/plugins/launch/quibo.quibo-factory/a.ts': 'a',
    'docs/UPSTREAM_PATCHES.md': [
      '# Ledger doc',
      '## Ledger',
      '| File | Reason | Owner |',
      '| ---- | ------ | ----- |',
      '| `src/main/core.ts` | Q-1: why | someone |',
      '| `src/main/gone.ts` |  | someone |',
      '| `src/main/brand.ts` | stale | someone |',
      '## After',
      '| `src/main/brand-and-logic.ts` | outside the section | someone |'
    ].join('\n')
  })

  const audit = auditDivergence({ cwd: repo })
  expect(audit).toEqual({
    base,
    patched: ['src/main/brand-and-logic.ts', 'src/main/core.ts', 'src/main/gone.ts'],
    rebranded: ['src/main/brand.ts'],
    added: ['src/main/añadido file.ts'],
    owned: [
      'UPSTREAM_BASE',
      'docs/UPSTREAM_PATCHES.md',
      'resources/plugins/launch/quibo.quibo-factory/a.ts',
      'src/main/quibo-usage/a.ts',
      'src/packages/quibo-engine/src/a.ts'
    ]
  })
  const ledger = parseLedger(git('show', 'HEAD:docs/UPSTREAM_PATCHES.md'))
  expect(checkLedger(audit, ledger)).toEqual({
    missing: ['src/main/brand-and-logic.ts'],
    stale: ['src/main/brand.ts'],
    incomplete: ['src/main/gone.ts']
  })
})
