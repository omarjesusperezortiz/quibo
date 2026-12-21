# Orca wrap: phases and tasks

> **Status: proposed.** Task IDs Q-400..Q-417 are placeholders, not real tickets yet.

Constraints: Mac mini 16 GB RAM (max 5 Quibo workers), Omar's human gates (approves specs, merges, deploys), Notion is LH's source of truth, Git + DB hybrid config, 0 edits to Orca core.

```mermaid
flowchart LR
  P0["Phase 0<br/>Cleanup"] --> P1["Phase 1<br/>orcad + adapter"] --> P2["Phase 2<br/>Quotas, profiles, triggers"] --> P3["Phase 3<br/>Plugin UI + Slack + E2E"] --> P4["Phase 4<br/>Multi-machine + mobile"]
```

## Phase 0: Cleanup

| ID (proposed) | Goal | Paths | Acceptance check | Estimate | Depends on |
|---|---|---|---|---|---|
| Q-400 | Stop and clean the 14 stray Orca test daemons in /private/tmp/qv-* (~450 MB RAM) | `launchd dev.quibo.app.terminal.*, /private/tmp/qv-*` | ps shows only the real /Applications/Quibo.app daemon; free RAM > 50% | 0.2 d | — |
| Q-401 | Remove the stray ~/Applications/Quibo.app test build without touching /Applications/Quibo.app | `~/Applications/Quibo.app` | Only /Applications/Quibo.app exists; com.quibo.engine (:7741/:7742) healthy | 0.1 d | — |

## Phase 1: orcad + thin adapter

| ID (proposed) | Goal | Paths | Acceptance check | Estimate | Depends on |
|---|---|---|---|---|---|
| Q-402 | Run orcad headless as a launchd service on the Mac mini, pinned to Tailscale | `src/main/orcad/host-runtime/orcad-runtime-rpc.ts, docs/quibo/ENGINE-SETUP.md` | WebSocket RPC answers on 100.110.82.11 with no Electron open; 0 Orca core changes | 1 d | Q-400 |
| Q-403 | Create the thin RPC adapter in quibo-engine (single coupling point) | `src/packages/quibo-engine/src/orca-adapter/` | Typed adapter covers workspaces, agent-launch, terminal, orchestration with retry | 1.5 d | Q-402 |
| Q-404 | Wire quibo-engine dispatcher/runner to run agents through the adapter | `src/packages/quibo-engine/src/dispatcher/, src/packages/quibo-engine/src/runner/` | A canary ET-99xx creates a worktree, runs an agent in orcad and renews its lease every 30 s | 1.5 d | Q-403 |
| Q-405 | Subscribe quibo-engine to Orca agent-hooks for live state and questions | `src/packages/quibo-engine/src/orca-adapter/hooks.ts, src/main/agent-hooks/` | When an agent finishes or blocks, ticket state or a Needs you item updates in < 2 s | 1 d | Q-404 |
| Q-406 | Add adapter contract tests to guard upstream syncs | `src/packages/quibo-engine/src/orca-adapter/contract.test.ts` | Tests validate RPC signatures after each upstream/main merge in < 30 s | 0.5 d | Q-403 |

## Phase 2: Accounts, quotas, profiles, triggers

| ID (proposed) | Goal | Paths | Acceptance check | Estimate | Depends on |
|---|---|---|---|---|---|
| Q-407 | Set up isolated Orca profiles lh-prod and qb-personal | `src/main/orca-profiles/, src/packages/quibo-engine/src/org-config/` | LH and QB never share sessions, credentials or Claude quota | 1 d | Q-404 |
| Q-408 | Combine Orca multi-account quotas with Postgres budgets | `src/packages/quibo-engine/src/budget/, src/packages/quibo-engine/src/orca-adapter/accounts.ts` | At 85% weekly quota chores pause; at 90% Omar is notified; per-ticket caps hold | 1.5 d | Q-407 |
| Q-409 | Move Notion watcher and GitHub PR/CI triggers to Orca automations + webhooks | `src/packages/quibo/src/tickets/notion-sync.ts, src/main/automations/, src/main/webhooks/` | Green CI starts tester/review in < 5 s; Notion status is written back | 1.5 d | Q-404 |
| Q-410 | Enable orcad agent browser for LH E2E testers | `src/main/orcad/browser-providers/, src/packages/quibo-engine/src/orca-adapter/browser.ts` | Tester runs a headless E2E check in an LH worktree and saves evidence screenshots | 1 d | Q-404 |
| Q-411 | Expose ai-vault-search to workers and testers next to the KB | `src/main/ai-vault-search/, src/cli/session-search/` | Searching a past recipe (e.g. admin login) returns the snippet in < 2 s | 1 d | Q-404 |

## Phase 3: Quibo UI as Orca plugin + Slack + E2E

| ID (proposed) | Goal | Paths | Acceptance check | Estimate | Depends on |
|---|---|---|---|---|---|
| Q-412 | Package Home, Needs you, Tasks and Accounts as a bundled Orca plugin | `src/packages/quibo/src/panels/, src/main/plugins/` | Quibo.app loads all Quibo UI from the plugin with no Orca core edits | 2.5 d | Q-408 |
| Q-413 | Build All Machines view and Fleet Tree nested by org and ticket | `src/packages/quibo/src/panels/fleet-tree/` | Mac mini and MacBook shown together; workers nested under their ET-xxxx ticket | 1.5 d | Q-412 |
| Q-414 | Mirror Needs you gates to Slack #lh-factory-alerts via Orca bots | `src/main/bots/, src/packages/quibo-engine/src/approvals/` | New gate reaches Slack in < 5 s; approving requires Omar's RBAC check | 1 d | Q-412 |
| Q-415 | Full E2E flow test with 3 LH canaries (feature, bugfix, chore) in Quibo | `docs/quibo/VALIDATION-E2E.md` | All 3 types reach the merge gate unaided; mini <= 5 workers, free RAM > 30% | 1 d | Q-413, Q-414 |

## Phase 4: Multi-machine and mobile

| ID (proposed) | Goal | Paths | Acceptance check | Estimate | Depends on |
|---|---|---|---|---|---|
| Q-416 | Pair the MacBook as a second Tailscale host with a 2-worker cap | `src/main/managed-server/, src/packages/quibo-engine/src/machines/` | All Machines shows Mac mini + MacBook and opens remote sessions | 1.5 d | Q-415 |
| Q-417 | Enable mobile-desktop-relay and push to approve Needs you from the phone | `mobile/, src/main/runtime/mobile-desktop-relay/, src/main/runtime/push/` | Push notification arrives when a spec or merge gate opens | 2 d | Q-415 |
