import type React from 'react'
import { useState } from 'react'
import { LazyBotCreationDialog } from '@/components/bots/lazy-bot-dialogs'
import { readBots } from '@/lib/bot-catalog'
import { botKey, placeQuiboBots } from './quibo-bot-organisations'

/** Orca's own dialog for a new bot, with its way over to Import. */
export function QuiboNewAgentDialog({
  orgName,
  onClose
}: {
  /** The organisation the bot is made in. */
  orgName: string | null
  onClose: () => void
}): React.JSX.Element {
  const [mode, setMode] = useState<'new' | 'import'>('new')
  const [before] = useState(() => new Set(readBots().map(botKey)))
  const close = (): void => {
    // Orca's dialog does not say which bot it made, but the list has it before the dialog closes.
    const made = readBots().filter((bot) => !before.has(botKey(bot)))
    if (orgName && made.length > 0) {
      // Not saved shows as a bot without an organisation, which Agents asks about.
      void placeQuiboBots(made.map((bot) => ({ bot, orgName })))
    }
    onClose()
  }
  return (
    <LazyBotCreationDialog
      mode={mode}
      onClose={close}
      onCreated={close}
      onImport={() => setMode('import')}
    />
  )
}
