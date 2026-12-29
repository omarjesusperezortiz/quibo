import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { getQuiboTicketDocuments } from './read-ticket-documents'

let root: string
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'quibo-documents-')))
})
afterEach(() => rm(root, { recursive: true, force: true }))

it.skipIf(process.platform === 'win32')(
  'never reads outside the folder of the ticket',
  async () => {
    const folder = join(root, 'tasks', '_done', 'AB-12')
    await mkdir(join(folder, 'briefs'), { recursive: true })
    await writeFile(join(root, 'secret.md'), 'secret')
    await writeFile(join(folder, 'research.md'), 'research')
    await writeFile(join(folder, 'handoff-specifier.md'), 'the spec')
    await writeFile(join(folder, 'token.txt'), 'secret')
    await writeFile(
      join(folder, 'state.json'),
      JSON.stringify({ links: { decisionPage: 'https://pages.example/a', specPage: 7 } })
    )
    await symlink(join(root, 'secret.md'), join(folder, 'linked.md'))
    await symlink(root, join(root, 'tasks', '_done', 'AB-13'))

    const ask = (name: string | null, key = 'AB-12') =>
      getQuiboTicketDocuments({ folder: join(root, 'tasks', '_done', key), key, name })
    const first = {
      status: 'ready',
      names: ['handoff-specifier.md', 'research.md'],
      document: { name: 'handoff-specifier.md', content: 'the spec' },
      pageUrl: 'https://pages.example/a'
    }
    expect(await ask(null)).toMatchObject(first)
    for (const name of ['linked.md', '../secret.md', 'token.txt', 'state.json']) {
      expect(await ask(name)).toMatchObject(first)
    }
    expect(await ask(null, 'AB-13')).toEqual({ status: 'none' })
    expect(await ask(null, 'AB-14')).toEqual({ status: 'none' })

    for (const change of ['ab-12-cart', 'ab-123-other']) {
      await mkdir(join(root, 'openspec', 'changes', change, 'specs', 'cart'), { recursive: true })
      await writeFile(join(root, 'openspec', 'changes', change, 'specs', 'cart', 'spec.md'), change)
      await writeFile(join(root, 'openspec', 'changes', change, 'decisions.html'), change)
    }
    expect(await ask(null)).toMatchObject({
      names: ['openspec/decisions.html', 'openspec/specs/cart/spec.md', ...first.names],
      document: { content: 'ab-12-cart' }
    })
    await rm(folder, { recursive: true })
    expect(await ask('openspec/specs/cart/spec.md')).toMatchObject({
      document: { content: 'ab-12-cart' }
    })
  }
)
