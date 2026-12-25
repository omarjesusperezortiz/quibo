// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { QuiboSecretForm } from './QuiboSecretForm'

afterEach(cleanup)

it('turns spaces and hyphens into _ and says which characters a name takes', () => {
  const onSave = vi.fn()
  render(<QuiboSecretForm taken={[]} saving={false} onSave={onSave} onCancel={() => {}} />)
  const name = screen.getByLabelText<HTMLInputElement>('Name')
  fireEvent.change(name, { target: { value: 'my api-key' } })
  expect(name.value).toBe('MY_API_KEY')
  expect(screen.getByText(/Spaces and hyphens become _/)).toBeTruthy()
})
