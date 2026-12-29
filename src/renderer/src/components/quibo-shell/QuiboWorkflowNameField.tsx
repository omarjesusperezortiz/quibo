import type React from 'react'
import { useState } from 'react'
import { Input } from '@/components/ui/input'

/** The value a person types counts once they leave the field, so half a name never does. */
export function QuiboWorkflowNameField({
  id,
  value,
  onCommit
}: {
  id: string
  value: string
  onCommit: (name: string) => void
}): React.JSX.Element {
  const [typed, setTyped] = useState(value)
  const commit = (): void => {
    const name = typed.trim()
    setTyped(name || value)
    if (name && name !== value) {
      onCommit(name)
    }
  }
  return (
    <Input
      id={id}
      autoComplete="off"
      maxLength={100}
      value={typed}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          commit()
        }
      }}
    />
  )
}
