// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { QuiboNoOrgWelcome } from './QuiboNoOrgWelcome'

describe('QuiboNoOrgWelcome', () => {
  it('offers the three ways to get started', () => {
    const onCreateOrg = vi.fn()
    const onJoinWithInvite = vi.fn()
    const onConnectMachine = vi.fn()
    render(
      <QuiboNoOrgWelcome
        computerLabel="This computer"
        onCreateOrg={onCreateOrg}
        onJoinWithInvite={onJoinWithInvite}
        onConnectMachine={onConnectMachine}
      />
    )
    expect(screen.getByText('Create an organization')).toBeTruthy()
    expect(screen.getByText('Join with an invite link')).toBeTruthy()
    expect(screen.getByText('Connect to a machine on Tailscale')).toBeTruthy()
    fireEvent.click(screen.getByText('Create organization'))
    fireEvent.click(screen.getByText('Paste invite link'))
    fireEvent.click(screen.getByText('Find machines'))
    expect(onCreateOrg).toHaveBeenCalledOnce()
    expect(onJoinWithInvite).toHaveBeenCalledOnce()
    expect(onConnectMachine).toHaveBeenCalledOnce()
  })
})
