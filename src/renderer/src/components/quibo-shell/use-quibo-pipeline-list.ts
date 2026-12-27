import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import {
  getAutomationListArrowNavigationTarget,
  getAutomationListEnterNavigationTarget,
  isAutomationListArrowKey,
  shouldHandleAutomationListSearchArrowKey,
  shouldHandleAutomationListSearchEnterKey
} from '../automations/listing/automation-list-keyboard-navigation'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { pipelineTicketElement } from './QuiboPipelineRow'
import type { QuiboTicketDrawer } from './use-quibo-ticket-drawer'

export const PIPELINE_PAGE_SIZE = 100

/** The rows on screen, the one whose ticket is open, and the ways to open another. */
export function useQuiboPipelineList(rows: readonly QuiboPipelineRow[], drawer: QuiboTicketDrawer) {
  const [limit, setLimit] = useState(PIPELINE_PAGE_SIZE)
  const selectedKey = drawer.current?.kind === 'engine' ? drawer.current.key : null
  const selectedIndex = rows.findIndex(({ key }) => key === selectedKey)
  // The bell may open a ticket far down the list, whose row takes the focus back later.
  if (selectedIndex >= limit) {
    setLimit(selectedIndex + 1)
  }
  const shown = rows.slice(0, limit)
  const clickedKey = useRef<string | null>(null)
  const selectedListed = selectedIndex !== -1
  useEffect(() => {
    // A row the user pressed is in view already, and must not move.
    if (selectedKey && selectedListed && clickedKey.current !== selectedKey) {
      pipelineTicketElement(selectedKey)?.scrollIntoView({ block: 'nearest' })
    }
  }, [selectedKey, selectedListed])

  const open = ({ key, ticketId }: QuiboPipelineRow, opener?: HTMLElement): void =>
    drawer.open(
      { kind: 'engine', key, id: ticketId },
      () => pipelineTicketElement(key) ?? opener ?? null
    )

  return {
    shown,
    hiddenCount: rows.length - shown.length,
    showMore: (): void => setLimit(limit + PIPELINE_PAGE_SIZE),
    selectedKey,
    openRow: (row: QuiboPipelineRow): void => {
      clickedKey.current = row.key
      open(row)
    },
    openFromElsewhere: (row: QuiboPipelineRow, opener?: HTMLElement): void => {
      clickedKey.current = null
      open(row, opener)
    },
    onSearchKeyDown: (event: React.KeyboardEvent<HTMLInputElement>): void => {
      const list = {
        items: shown.map(({ key }) => ({ id: key, kind: 'local' as const })),
        selectedId: selectedKey,
        selectedExternalKey: null
      }
      if (isAutomationListArrowKey(event.key) && shouldHandleAutomationListSearchArrowKey(event)) {
        const target = getAutomationListArrowNavigationTarget({ ...list, key: event.key })
        if (target) {
          event.preventDefault()
          pipelineTicketElement(target.id)?.focus()
        }
      } else if (shouldHandleAutomationListSearchEnterKey(event)) {
        const target = getAutomationListEnterNavigationTarget(list)
        const row = shown.find(({ key }) => key === target?.id)
        if (row) {
          event.preventDefault()
          clickedKey.current = null
          open(row)
        }
      }
    }
  }
}
