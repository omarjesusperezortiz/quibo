// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { QuiboAgentPlaceBadge } from './QuiboAgentPlaceBadge'

afterEach(cleanup)

it('does not call an agent on another of your computers local', () => {
  render(<QuiboAgentPlaceBadge place="local" />)
  expect(screen.getByText('Computer')).toBeTruthy()
  expect(screen.queryByText('Local')).toBeNull()
})
