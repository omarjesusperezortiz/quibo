import type { QuiboChangedFile } from './ticket-changes'
import { churn } from './ticket-diagrams'

export const TICKET_FILE_KINDS = ['code', 'screen', 'text', 'test', 'made'] as const
export type TicketFileKind = (typeof TICKET_FILE_KINDS)[number]

const MADE =
  /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock|Gemfile\.lock|composer\.lock|go\.sum)$|\.(snap|min\.js|map)$|[.-]generated\.|(^|\/)(__generated__|generated)\//i
const TEST =
  /(^|\/)(tests?|__tests__|__mocks__|e2e|specs?)\/|[._-](test|spec)\.[a-z]+$|(^|\/)test_[^/]+$/i
const TEXT =
  /(^|\/)(i18n|locales?|translations?|lang)\/.*\.(json|ya?ml|po|ts)$|\.(md|mdx|txt|rst|po)$/i
const SCREEN = /\.(css|scss|sass|less|tsx|jsx|vue|svelte|html?|svg|swift|xib)$/i

/** What a changed file is, by its name alone. */
export function ticketFileKind(path: string): TicketFileKind {
  return MADE.test(path)
    ? 'made'
    : TEST.test(path)
      ? 'test'
      : TEXT.test(path)
        ? 'text'
        : SCREEN.test(path)
          ? 'screen'
          : 'code'
}

export const changedLines = (files: readonly QuiboChangedFile[]): number =>
  files.reduce((total, file) => total + churn(file), 0)

export type TicketPatchLine =
  | { kind: 'from'; line: number }
  | { kind: 'add' | 'del' | 'same'; line: number | null; text: string }

/** The lines of one file's patch, numbered as in the new version. */
export function ticketPatchLines(patch: string): TicketPatchLine[] {
  let next: number | null = null
  return patch.split('\n').flatMap((text): TicketPatchLine[] => {
    const from = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(text)?.[1]
    if (from) {
      next = Number(from)
      return [{ kind: 'from', line: next }]
    }
    // Everything before the first range names the file.
    if (next === null || !/^[+ -]/.test(text)) {
      return []
    }
    if (text.startsWith('-')) {
      return [{ kind: 'del', line: null, text: text.slice(1) }]
    }
    const line = next
    next += 1
    return [{ kind: text.startsWith('+') ? 'add' : 'same', line, text: text.slice(1) }]
  })
}
