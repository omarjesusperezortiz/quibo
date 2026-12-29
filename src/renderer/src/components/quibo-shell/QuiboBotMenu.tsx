import type React from 'react'
import { MessagesSquare, MonitorUp, MoreHorizontal, Trash2 } from 'lucide-react'
import { useBotComputerLabel } from '@/components/bots/use-bot-host-label'
import { useDeleteBot } from '@/components/bots/use-delete-bot'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../shared/bot-types'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'

function OldBotItems({ old, onOpen }: { old: Bot; onOpen: () => void }): React.JSX.Element {
  const t = useTranslate()
  const computer =
    useBotComputerLabel(old.hostId) ?? t('quibo.shell.moveBot.thisComputer', 'this computer')
  const remove = useDeleteBot(old)
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={onOpen}>
        <MessagesSquare />
        {t('quibo.shell.moveBot.oldChats', 'Old chats on {{computer}}', { computer })}
      </DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onSelect={() => void remove()}>
        <Trash2 />
        {t('quibo.shell.moveBot.removeOld', 'Remove the old copy…')}
      </DropdownMenuItem>
    </>
  )
}

export function QuiboBotMenu({
  bot,
  old,
  onMove,
  onOpenOld
}: {
  bot: Bot
  /** Where it was before it moved here; paused, with its old chats. */
  old: Bot | null
  onMove: () => void
  onOpenOld: (old: Bot) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t('quibo.shell.moveBot.more', 'More for {{name}}', { name: bot.name })}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="dark" style={{ ...QUIBO_SHELL_THEME_VARS }}>
        <DropdownMenuItem onSelect={onMove}>
          <MonitorUp />
          {t('quibo.shell.moveBot.menu', 'Move to another computer…')}
        </DropdownMenuItem>
        {old ? <OldBotItems old={old} onOpen={() => onOpenOld(old)} /> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
