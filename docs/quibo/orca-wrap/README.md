# Orca wrap plan

This folder holds the plan for making Quibo the outer layer that wraps Orca. Orca's code stays unmodified inside it.

- **Quibo decides:** orgs, members, RBAC, ticket flows (feature/bugfix/chore), signed human gates, Needs you, budgets, Notion sync, and the headless engine service (Postgres).
- **Orca executes:** worktrees, terminals, agent sessions, accounts and quotas, automations, webhooks, bots and the browser, through `orcad` and its RPC.

## Index

| File | What it covers |
|---|---|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Final architecture diagrams, data ownership, adapter contract, RBAC, per-org profiles, upstream sync |
| [PLAN.md](./PLAN.md) | Phases 0–4 and proposed tasks Q-400..Q-417 |
| [UI.md](./UI.md) | Proposed UI screens (mockups) |
| [screens/](./screens/) | Proposal mockup PNGs |

## How to update

- Docs-only changes to the wrap plan go in this folder, in English, through a PR. Omar merges.
- The Quibo Page "Quibo sobre Orca" is a view of these files. When the plan changes, update these files first, then refresh the Page.
- Task IDs Q-400..Q-417 are **proposed**. Replace them with real IDs once the tickets exist.

## Phase status

| Phase | Name | Status |
|---|---|---|
| 0 | Cleanup | Proposed |
| 1 | orcad + thin adapter | Proposed |
| 2 | Accounts, quotas, profiles, triggers | Proposed |
| 3 | Quibo UI as Orca plugin + Slack + E2E | Proposed |
| 4 | Multi-machine and mobile | Proposed |
