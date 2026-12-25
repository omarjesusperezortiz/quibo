// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { QuiboExternalMark } from './QuiboExternalTicket'

vi.mock('@/i18n/use-translate', () => ({
  useTranslate:
    () =>
    (_key: string, fallback: string, values?: Record<string, string>): string =>
      fallback.replace('{{tool}}', values?.tool ?? '')
}))
afterEach(cleanup)

it('names only the tool when the phase is not known', () => {
  render(<QuiboExternalMark work={{ holder: 'herdr', phase: 'unknown' } as never} withPhase />)
  expect(screen.getByText('In herdr')).toBeTruthy()
})

it('adds a phase that is known', () => {
  render(<QuiboExternalMark work={{ holder: 'herdr', phase: 'review' } as never} withPhase />)
  expect(screen.getByText('In herdr · Review')).toBeTruthy()
})
