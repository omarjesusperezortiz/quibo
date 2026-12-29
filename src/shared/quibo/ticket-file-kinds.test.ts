import { expect, it } from 'vitest'
import { ticketPatchLines } from './ticket-file-kinds'

it('numbers the lines of a patch as in the new version', () => {
  const patch = `diff --git a/a.ts b/a.ts
--- a/a.ts
+++ b/a.ts
@@ -4,3 +4,3 @@ function a() {
 one
--- old comment
+two
\\ No newline at end of file
@@ -20 +20,2 @@
 same
+new
`
  expect(ticketPatchLines(patch)).toEqual([
    { kind: 'from', line: 4 },
    { kind: 'same', line: 4, text: 'one' },
    { kind: 'del', line: null, text: '-- old comment' },
    { kind: 'add', line: 5, text: 'two' },
    { kind: 'from', line: 20 },
    { kind: 'same', line: 20, text: 'same' },
    { kind: 'add', line: 21, text: 'new' }
  ])
})
