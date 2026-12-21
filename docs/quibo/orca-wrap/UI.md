# Orca wrap: UI proposal

> All images below are **proposal mockups, not the built app.**

Layout kept from the approved direction: layout B (Command Deck), All Machines view, terminal-style Fleet Tree, org rail always visible (also inside Settings), dark theme.

## Home: Control room (layout B, Command Deck)

![Home: Control room (layout B, Command Deck) (proposal mockup)](./screens/01-home-command-deck.png)

*Proposal mockup, not the built app.* Needs you, running agents on Mac mini and MacBook, Notion sprint, Orca automations, fleet health and Claude weekly quota.

## Needs you: signed human gates mirrored to Slack

![Needs you: signed human gates mirrored to Slack (proposal mockup)](./screens/02-needs-you.png)

*Proposal mockup, not the built app.* Merge gate, spec gate and agent question, stored as signed approvals in Postgres.

## Tasks: Notion board + per-type flow detail

![Tasks: Notion board + per-type flow detail (proposal mockup)](./screens/03-tasks-ticket-flow.png)

*Proposal mockup, not the built app.* Tickets by type (feature, bugfix, chore) with the step pipeline, lease, worktree and spend.

## All Machines and Agents: Fleet Tree by org and ticket

![All Machines and Agents: Fleet Tree by org and ticket (proposal mockup)](./screens/04-all-machines-fleet-tree.png)

*Proposal mockup, not the built app.* Terminal-style tree across Mac mini and MacBook, live session with agent-hooks, ticket context.

## Automations: cron and webhooks run by Orca

![Automations: cron and webhooks run by Orca (proposal mockup)](./screens/05-automations.png)

*Proposal mockup, not the built app.* Notion watcher, GitHub PR/CI webhook, lease sweep and daily summary, with run history.

## Accounts and quotas: Orca multi-account + Quibo caps

![Accounts and quotas: Orca multi-account + Quibo caps (proposal mockup)](./screens/06-accounts-quotas.png)

*Proposal mockup, not the built app.* Per-profile Claude quotas (LH vs personal), auto-switch, and Postgres budget caps.

## Settings and Org: org rail always visible

![Settings and Org: org rail always visible (proposal mockup)](./screens/07-settings-org.png)

*Proposal mockup, not the built app.* Org RBAC, wrapped orcad over Tailscale, and integrations. Settings covers the app sidebar, not the org rail.
