import type React from 'react'
import { TableProperties } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { columnLabel } from './quibo-task-columns'
import { QUIBO_SHELL_THEME_VARS } from './quibo-shell-types'
import type { useQuiboTaskColumns } from './use-quibo-task-columns'

export function QuiboTaskColumnsMenu({
  columns: { offered, grid, toggle, reset }
}: {
  columns: ReturnType<typeof useQuiboTaskColumns>
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="toolbar" data-testid="quibo-task-columns">
          <TableProperties className="size-3.5" />
          {t('quibo.shell.tasks.columns', 'Columns')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="dark w-52" style={{ ...QUIBO_SHELL_THEME_VARS }}>
        {offered.map((id) => (
          <DropdownMenuCheckboxItem
            key={id}
            checked={grid.columns.includes(id)}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={() => toggle(id)}
          >
            {columnLabel(id, t)}
          </DropdownMenuCheckboxItem>
        ))}
        {grid.custom ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={reset}>
              {t('quibo.shell.tasks.columnsReset', 'Back to the usual ones')}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
