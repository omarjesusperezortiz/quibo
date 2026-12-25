// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, expect, it } from 'vitest'
import { useFocusOnOpen } from './use-quibo-task-keyboard'

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
})

function View(): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  useFocusOnOpen(ref)
  return <div ref={ref} tabIndex={-1} data-testid="view" />
}

const add = (tag: 'button' | 'input'): HTMLElement => {
  const element = document.body.appendChild(document.createElement(tag))
  element.focus()
  return element
}

it('takes the focus from the button that opened the list, so its keys work', () => {
  add('button')
  render(<View />)
  expect(document.activeElement).toBe(screen.getByTestId('view'))
})

it('leaves the focus in a text field', () => {
  const input = add('input')
  render(<View />)
  expect(document.activeElement).toBe(input)
})
