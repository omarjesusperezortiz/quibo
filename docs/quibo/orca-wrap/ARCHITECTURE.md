# Orca wrap: final architecture

Rule: **Quibo decides, Orca executes.** No file in Orca's core is modified.

## 1. Where things live

```mermaid
flowchart LR
  subgraph Mini["Mac mini (24/7, 16 GB, max 5 workers)"]
    subgraph Quibo["Outer layer: Quibo (our code)"]
      QE["quibo-engine :7741 QB / :7742 LH<br/>flows, leases, gates, RBAC, budgets, Notion sync"]
      PG[("PostgreSQL 17<br/>quibo + quibo_lh")]
      AD["Thin adapter (RPC / CLI)<br/>only coupling point"]
      QE --> PG
      QE --> AD
    end
    subgraph Orca["Inner core: Orca (unmodified)"]
      ORCAD["orcad headless<br/>WebSocket RPC pinned to Tailscale"]
      CORE["daemon + orchestration + workspaces"]
      AUTO["automations + webhooks + bots"]
      UTIL["claude-accounts + rate-limits + agent-hooks + browser + ai-vault"]
      SQ[("SQLite local<br/>ephemeral run state")]
      ORCAD --> CORE
      ORCAD --> AUTO
      ORCAD --> UTIL
      CORE --> SQ
    end
    AD --> ORCAD
  end
  subgraph MacBook["Omar's MacBook"]
    APP["Quibo.app<br/>Orca + Quibo plugin UI"]
    LORCAD["orcad local (optional, max 2 workers)"]
  end
  subgraph Cloud["Cloud"]
    NO["Notion (LH source of truth)"]
    GH["GitHub (PRs, CI, webhooks)"]
    SL["Slack #lh-factory-alerts"]
  end
  APP --> QE
  APP --> ORCAD
  QE --> NO
  AUTO --> GH
  AUTO --> SL
```

## 2. An LH ticket from Notion to merge

```mermaid
sequenceDiagram
  participant N as Notion
  participant E as quibo-engine
  participant A as Adapter
  participant O as orcad + agent
  participant G as GitHub
  participant Y as Needs you + Slack
  participant M as Omar
  N->>E: 1. New ticket ET-xxxx (watcher 30s)
  E->>E: 2. Claim with 5 min lease, check budget
  E->>A: 3. dispatchStep(ticket, role, profile lh-prod)
  A->>O: 4. RPC workspaces.create + agent-launch
  O->>G: 5. Worker opens PR, CI runs
  G->>O: 6. CI green webhook (instant)
  O-->>E: 7. agent-hooks: tester PASS, review OK
  E->>Y: 8. Open merge gate, mirror to Slack
  M->>Y: 9. Approve (RBAC-signed)
  Y->>E: 10. Store signed approval
  E->>G: 11. Merge PR
  E->>N: 12. Set status Done
```

## 3. Multi-machine over Tailscale

```mermaid
flowchart LR
  subgraph MB["MacBook"]
    UI["Quibo.app plugin UI"]
    LO["orcad local (optional)"]
  end
  TS(["Tailscale network<br/>encrypted, no public ports"])
  subgraph MM["Mac mini"]
    QE["quibo-engine :7741 / :7742"]
    PG[("Postgres 17")]
    OD["orcad headless<br/>100.110.82.11"]
  end
  UI -->|HTTP / WS| TS
  LO -.->|remote runner| TS
  TS -->|Quibo API| QE
  TS -->|live terminals| OD
  QE -->|SQL + leases| PG
  QE -->|adapter RPC| OD
```

## 4. Data ownership

One owner per piece of data. Never two sources of truth.

| Domain | Owner | Store | Why |
|---|---|---|---|
| Orgs, members, roles, RBAC, invites | quibo-engine | Postgres 17 | Orca is single-user with local SQLite |
| Factory tickets, flows, leases | quibo-engine | Postgres 17 + Notion (LH) | Notion is LH's source of truth; Postgres holds claims and steps |
| Human gates and audit | quibo-engine | Postgres 17 (signed events) | Each approval is tied to a person |
| Budgets and spend caps | quibo-engine | Postgres 17 | Stops runaway agents and quota burn |
| Workflows, roles, skills, rules | Git (org-config) | Git repo + DB copy | Git + DB hybrid |
| Worktrees, terminals, agent sessions | Orca (orcad + daemon) | SQLite local | Mature PTY, reconnect and crash recovery |
| Claude accounts, quotas, auto-switch | Orca (claude-accounts, rate-limits) | Orca profile | Quibo only reads usage to apply its rules |
| Cron, webhooks, Slack bots, browser, AI Vault | Orca | SQLite local | Mature infrastructure we trigger, not rewrite |

## 5. Adapter contract

All Quibo ↔ Orca traffic goes through `src/packages/quibo-engine/src/orca-adapter/` (proposed).

| Quibo operation | Orca interface | Orca path |
|---|---|---|
| Create / clean worktree per ticket | RPC `workspaces.*` + workspace-hooks (`orca.yaml`) | `src/main/runtime/rpc/methods/workspaces/` |
| Launch worker, tester, reviewer | RPC `agent-launch.*`, `terminal.*`, `structured-sessions.*` | `src/main/runtime/rpc/methods/agent-launch/` |
| Sub-agents / DAG (optional) | RPC `orchestration.*` | `src/main/runtime/rpc/methods/orchestration/` |
| Live agent state and questions | agent-hooks events | `src/main/agent-hooks/` |
| Claude quota and active account | RPC `accounts.*` + rate-limits | `src/main/runtime/rpc/methods/accounts/` |
| Notion/GitHub triggers, Slack notices | RPC `automations.*`, webhooks, bots / Slack CLI | `src/main/automations/`, `src/main/webhooks/`, `src/main/bots/` |

Transport: `orcad` starts `OrcaRuntimeRpcServer` with WebSocket enabled and a pinned bind host (`src/main/orcad/host-runtime/orcad-runtime-rpc.ts`). The CLI (`src/cli/`) and plugin SDK (`src/main/plugins/`) are secondary entry points.

## 6. RBAC

Orca's RPC runs with automation/CLI identity and has no per-member permissions (`src/main/plugins/runtime/plugin-runtime-rpc.ts`). quibo-engine checks the member's role, and Omar's signature for gates, before it sends any command to `orcad`. Human gates stay with Omar: spec approval, merge, deploy.

## 7. Per-org Orca profiles

`orcad` serves one profile per instance (`src/main/orcad/orcad-served-profile.ts`). Use one isolated profile per org:

| Profile | Org | Claude account |
|---|---|---|
| `lh-prod` | Learning Heroes | LH company account |
| `qb-personal` | Quibo | Omar's personal account |

Sessions, credentials and quotas never mix.

## 8. Hardware limits

Mac mini, 16 GB RAM: hard cap of 5 concurrent workers in quibo-engine. Pause chores when free RAM drops under 25% or weekly quota passes 85%.

## 9. Upstream sync strategy

- Orca moves fast (last 30 days: ~1,000 commits in `runtime/rpc`, ~400 in `runtime/orchestration`).
- We do not edit Orca's core, so `upstream/main` merges stay clean.
- Adapter contract tests (`orca-adapter/contract.test.ts`, proposed) run after every upstream merge and flag any RPC signature change.
- Quibo UI moves into a bundled Orca plugin so it stops touching `src/main/` and `src/renderer/`.
