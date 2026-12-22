import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { brandSource, brandText } from '../quibo-branding/quibo-branding.mjs'

describe('brandText', () => {
  it.each([
    ['Orca is not running. Open an Orca window.', 'Quibo is not running. Open a Quibo window.'],
    [String.raw`'done\nOrca\'s window'`, String.raw`'done\nQuibo\'s window'`],
    ['toThrow(/Stop Orca/)', 'toThrow(/Stop Quibo/)'],
    ['ORCA_HOME openInOrca orca://pair', 'ORCA_HOME openInOrca orca://pair']
  ])('names the app in %s', (source, branded) => {
    expect(brandText(source)).toBe(branded)
  })

  it.each([
    '`[Orca: file ${id}`',
    '"X-Orca-Agent-Hook-Token"',
    "join(home, 'Orca', 'install.lock')",
    '/Applications/Orca.app/Contents',
    String.raw`'C:\\Program Files\\Orca\\orca.exe'`,
    'https://github.com/StablyAI/Orca/pull/7',
    'Library/Logs/DiagnosticReports/Orca-*.ips',
    'Orca Computer Use.app',
    '/^(?:Orca|Quibo) serve/'
  ])('keeps what other programs read: %s', (source) => {
    expect(brandText(source)).toBe(source)
  })
})

it('brands only the folders whose sources are upstream text', () => {
  const root = join(import.meta.dirname, '../..')
  expect(brandSource(join(root, 'src/shared/a.ts'), "'Orca'")).toBe("'Quibo'")
  expect(brandSource(join(root, 'src/main/a.ts'), "'Orca'")).toBe("'Orca'")
  expect(brandSource(join(root, 'mobile/src/shared/a.ts'), "'Orca'")).toBe("'Orca'")
})
