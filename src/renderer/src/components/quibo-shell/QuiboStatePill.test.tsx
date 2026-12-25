// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { statusDotClass } from '../task-page/split-list/TaskPreviewPane'
import { QuiboStatePill } from './QuiboStatePill'
import {
  agentStatusTone,
  cardStatusTone,
  externalPhaseTone,
  phaseTone,
  pipelineRowTone,
  STATE_TEXT
} from './quibo-state-tone'

afterEach(cleanup)

const ROW = {
  phase: 2,
  group: null,
  cancelled: false,
  held: false,
  waiting: false,
  external: null
} as const

it('gives each meaning the colour that was agreed', () => {
  expect(STATE_TEXT).toEqual({
    active: 'text-[#34d399]',
    waiting: 'text-[#fbbf24]',
    problem: 'text-[#f87171]',
    elsewhere: 'text-[#60a5fa]',
    background: 'text-[#a78bfa]',
    neutral: 'text-[#a1a1aa]'
  })
})

it('reads a state by what it asks of the person', () => {
  expect(['queued', 'spec', 'in-progress', 'review', 'done'].map(phaseTone)).toEqual([
    'neutral',
    'active',
    'active',
    'waiting',
    'active'
  ])
  expect(externalPhaseTone('implementation')).toBe('elsewhere')
  expect(externalPhaseTone('verification')).toBe('waiting')
  expect(agentStatusTone('running')).toBe('active')
  expect(agentStatusTone('error')).toBe('problem')
  expect(agentStatusTone('from a newer engine')).toBe('neutral')
  expect(cardStatusTone('in_review', false)).toBe('waiting')
  expect(cardStatusTone('todo', true)).toBe('problem')
})

it('puts what waits for a person before how far the ticket is', () => {
  expect(pipelineRowTone({ ...ROW, held: true })).toBe('waiting')
  expect(pipelineRowTone({ ...ROW, group: 'running', waiting: true })).toBe('waiting')
  expect(pipelineRowTone({ ...ROW, group: 'stuck', waiting: true })).toBe('problem')
  expect(pipelineRowTone({ ...ROW, group: 'stuck', cancelled: true })).toBe('neutral')
})

it('marks a blocked card red even though its database calls it not started', () => {
  expect(statusDotClass('todo', 'Blocked')).toBe('bg-red-400')
  expect(statusDotClass('todo', 'Unblocked')).toBe('bg-muted-foreground/70')
  expect(statusDotClass('todo', 'Not started')).toBe('bg-muted-foreground/70')
})

it('colours the dot and the text, and leaves the background alone', () => {
  render(<QuiboStatePill tone="problem">Stuck</QuiboStatePill>)
  const pill = screen.getByText('Stuck').parentElement
  expect(pill?.className).toContain('text-[#f87171]')
  expect(pill?.className).not.toMatch(/(^|\s)bg-/)
  expect(pill?.querySelector('[aria-hidden]')?.className).toContain('bg-current')
})
