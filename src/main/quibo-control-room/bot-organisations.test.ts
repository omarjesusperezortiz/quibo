import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { getQuiboBotOrganisations, setQuiboBotOrganisations } from './bot-organisations'

let folder: string
let file: string
let files: { organisations: string; moved: string }
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'bot-organisations-'))
  file = join(folder, 'bots.json')
  files = { organisations: file, moved: join(folder, 'moved.json') }
})
afterEach(() => rm(folder, { recursive: true, force: true }))

it('keeps every choice when two are saved at once', async () => {
  await Promise.all([
    setQuiboBotOrganisations({ organisations: { a: 'Acme', b: 'Acme' } }, files),
    setQuiboBotOrganisations({ organisations: { b: 'Globex' } }, files)
  ])
  expect(await getQuiboBotOrganisations(files)).toEqual({
    status: 'ready',
    organisations: { a: 'Acme', b: 'Globex' },
    moved: {}
  })
})

it('never replaces a file it cannot read', async () => {
  await writeFile(file, '{ broken')
  const saved = await setQuiboBotOrganisations({ organisations: { a: 'Acme' } }, files)
  expect(saved.status).toBe('unavailable')
  expect(await readFile(file, 'utf8')).toBe('{ broken')
})
