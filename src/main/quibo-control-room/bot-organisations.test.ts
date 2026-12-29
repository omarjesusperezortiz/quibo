import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { getQuiboBotOrganisations, setQuiboBotOrganisations } from './bot-organisations'

let folder: string
let file: string
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'bot-organisations-'))
  file = join(folder, 'bots.json')
})
afterEach(() => rm(folder, { recursive: true, force: true }))

it('keeps every choice when two are saved at once', async () => {
  await Promise.all([
    setQuiboBotOrganisations({ organisations: { a: 'Acme', b: 'Acme' } }, file),
    setQuiboBotOrganisations({ organisations: { b: 'Globex' } }, file)
  ])
  expect(await getQuiboBotOrganisations(file)).toEqual({
    status: 'ready',
    organisations: { a: 'Acme', b: 'Globex' }
  })
})

it('never replaces a file it cannot read', async () => {
  await writeFile(file, '{ broken')
  const saved = await setQuiboBotOrganisations({ organisations: { a: 'Acme' } }, file)
  expect(saved.status).toBe('unavailable')
  expect(await readFile(file, 'utf8')).toBe('{ broken')
})
