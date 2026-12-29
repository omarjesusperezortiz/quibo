import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const QuiboPullRequestPreviewsSchema = lazyZodSchema(() =>
  z.record(
    /** The address of the pull request. */
    z.string(),
    z.array(
      z.object({
        /** The app it shows, when the pull request says so. */
        name: z.string().nullable(),
        url: z.string()
      })
    )
  )
)
export type QuiboPullRequestPreviews = z.infer<typeof QuiboPullRequestPreviewsSchema>
export type QuiboPreview = QuiboPullRequestPreviews[string][number]

// A monorepo lists one per app.
const MAX_PREVIEWS = 60
const MARKED = /<!--\s*([\w-]*preview[\w-]*)\s*-->([\s\S]*?)<!--\s*\/\s*\1\s*-->/gi
const HEADING = /^(#{1,6})\s+(.*)$/
const LINK = /\[([^[\]]*)\]\((https:\/\/[^\s()]+)\)|(https:\/\/[^\s<>()[\]`"']+)/g
/** Pages about the preview, not the preview. */
const ABOUT = /inspect|comment|log|build|github/i

export function previewUrl(value: string | null | undefined): string | null {
  const url = value && URL.canParse(value) ? new URL(value) : null
  return url?.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !/(^|\.)github\.com$/.test(url.hostname)
    ? url.href
    : null
}

/** The parts of a description between preview marks, else under a heading about previews. */
function previewParts(body: string): string[] {
  const marked = [...body.matchAll(MARKED)].map((match) => match[2])
  if (marked.length > 0) {
    return marked
  }
  const lines: string[] = []
  let level = 0
  for (const line of body.split('\n')) {
    const heading = HEADING.exec(line.trim())
    if (heading && (level === 0 || heading[1].length <= level)) {
      level = /\bpreviews?\b/i.test(heading[2]) ? heading[1].length : 0
    } else if (level > 0) {
      lines.push(line)
    }
  }
  return [lines.join('\n')]
}

/** The deploy previews a pull request's description lists, each with the name on its line. */
export function previewsInDescription(body: string): QuiboPreview[] {
  const found = new Map<string, QuiboPreview>()
  for (const line of previewParts(body).join('\n').split('\n')) {
    const named = /`([^`]+)`/.exec(line)?.[1] ?? null
    for (const [, label, target, bare] of line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .matchAll(LINK)) {
      const url = previewUrl((target ?? bare).replace(/[.,;:*]+$/, ''))
      if (url && !(label && ABOUT.test(label)) && !found.has(url)) {
        const text = named ?? (label && !label.startsWith('http') ? label.trim() : null)
        found.set(url, { name: text?.slice(0, 80) || null, url })
      }
    }
  }
  return [...found.values()].slice(0, MAX_PREVIEWS)
}
