/** The second-level headings of a Markdown document, outside code blocks. */
export function specParts(markdown: string): string[] {
  let fenced = false
  return markdown.split('\n').flatMap((line) => {
    if (/^\s*(?:```|~~~)/.test(line)) {
      fenced = !fenced
    }
    const title = fenced ? undefined : /^##\s+(.+?)\s*#*$/.exec(line)?.[1]
    return title ? [title.replace(/[*_`]/g, '')] : []
  })
}

/** Its first lines of text, for a glance before a decision. */
export function specExcerpt(markdown: string, lines = 8): string {
  const text = markdown.replace(/^---\n[\s\S]*?\n---\n/, '').split('\n')
  const start = text.findIndex((line) => line.trim() && !/^#\s/.test(line))
  const shown = text.slice(Math.max(start, 0)).slice(0, lines)
  // A code block or table cut in half would swallow what follows it.
  const fence = shown.findIndex((line) => /^\s*(?:```|~~~)/.test(line))
  return (fence !== -1 ? shown.slice(0, fence) : shown).join('\n').trim()
}
