import type React from 'react'
import { Building2, Link2, Network, Plus } from 'lucide-react'

type QuiboNoOrgWelcomeProps = {
  computerLabel: string
  onCreateOrg: () => void
  onJoinWithInvite: () => void
  onConnectMachine: () => void
}

type WelcomeAction = {
  id: string
  icon: React.ReactNode
  title: string
  description: string
  cta: string
  primary?: boolean
  onClick: () => void
}

// Shown when no organization is configured on the selected computer.
export function QuiboNoOrgWelcome({
  computerLabel,
  onCreateOrg,
  onJoinWithInvite,
  onConnectMachine
}: QuiboNoOrgWelcomeProps): React.JSX.Element {
  const actions: WelcomeAction[] = [
    {
      id: 'create',
      icon: <Building2 className="size-4" />,
      title: 'Create an organization',
      description:
        'Start a workspace for your team, connect a task board and run agents on your machines.',
      cta: 'Create organization',
      primary: true,
      onClick: onCreateOrg
    },
    {
      id: 'join',
      icon: <Link2 className="size-4" />,
      title: 'Join with an invite link',
      description: 'Paste the link a teammate shared with you to join an existing organization.',
      cta: 'Paste invite link',
      onClick: onJoinWithInvite
    },
    {
      id: 'connect',
      icon: <Network className="size-4" />,
      title: 'Connect to a machine on Tailscale',
      description:
        'Pair a computer on your tailnet that already runs Quibo and use its organizations.',
      cta: 'Find machines',
      onClick: onConnectMachine
    }
  ]

  return (
    <div
      data-testid="quibo-no-org-welcome"
      className="flex min-h-0 flex-1 items-center justify-center overflow-auto scrollbar-sleek px-8 py-10"
    >
      <div className="w-full max-w-[640px]">
        <div className="mb-6 flex size-11 items-center justify-center rounded-xl border border-[#2f2f36] bg-[#131316] text-[#ececef]">
          <Plus className="size-5" />
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight text-[#ececef]">
          Welcome to Quibo
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#a1a1aa]">
          You are not part of any organization on {computerLabel} yet. Organizations hold your
          tasks, agents and machines. Pick how you want to start.
        </p>
        <div className="mt-6 flex flex-col gap-2.5">
          {actions.map((action) => (
            <div
              key={action.id}
              className="flex items-center gap-4 rounded-[10px] border border-[#232327] bg-[#131316] px-4 py-3.5"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#1c1c20] text-[#ececef]">
                {action.icon}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-semibold text-[#ececef]">{action.title}</div>
                <div className="mt-0.5 text-[12px] text-[#8b8b94]">{action.description}</div>
              </div>
              <button
                type="button"
                onClick={action.onClick}
                className={
                  action.primary
                    ? 'shrink-0 rounded-md bg-[#ececef] px-3 py-1.5 text-[12px] font-semibold text-[#0b0b0c] hover:bg-white'
                    : 'shrink-0 rounded-md border border-[#2f2f36] px-3 py-1.5 text-[12px] font-medium text-[#ececef] hover:bg-[#1c1c20]'
                }
              >
                {action.cta}
              </button>
            </div>
          ))}
        </div>
        <p className="mt-5 font-mono text-[11px] text-[#6e6e77]">
          You can add more organizations later from the + button in the left rail.
        </p>
      </div>
    </div>
  )
}
