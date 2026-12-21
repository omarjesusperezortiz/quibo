# Phase 2 design: Slack Socket Mode ingress in quibo-engine

> **Status: planning design doc only.** Do not create a Slack app or external accounts without Omar's explicit action.

## Why

- Orca's built-in Slack connector routes through Orca Cloud (`connector-cloud`) and inherits Orca Bots' broad default access.
- Running **Slack Socket Mode** directly inside `quibo-engine` on the Mac mini gives us:
  1. **Zero Orca Cloud dependency** (outbound WebSocket directly to Slack).
  2. **Zero public inbound ports** (safe behind home NAT / Tailscale).
  3. **Strict deny-by-default RBAC** in `quibo-engine` before any message reaches an Orca Bot or resolves a human gate.

## Flow

```mermaid
flowchart LR
  SL["Slack (#lh-factory-alerts / DM)"] <-->|Socket Mode WS| SM["quibo-engine Slack ingress"]
  SM --> RBAC["Least-privilege RBAC + Postgres member map"]
  RBAC -->|Denied| IGN["Log audit & refuse"]
  RBAC -->|Read / query| AD["Orca Adapter (lh-prod)"]
  RBAC -->|Omar signed gate| PG[("Postgres signed approval")]
  PG --> AD
```

## Components (proposed under `src/packages/quibo-engine/src/slack/`)

| File (proposed) | Responsibility |
|---|---|
| `socket-client.ts` | Maintains outbound Slack Socket Mode WebSocket using `SLACK_APP_TOKEN` (`xapp-...`), acknowledges envelopes within 3 s, reconnects with backoff. |
| `member-map.ts` | Maps Slack `user_id` + `team_id` to a Postgres `org_id`, `member_id`, and `OrcaRole`. Unmapped users default to `anonymous` (denied). |
| `needs-you-mirror.ts` | Posts new `Needs you` gates (spec, merge, deploy, agent question) to the org's configured channel (e.g. `#lh-factory-alerts`) using `SLACK_BOT_TOKEN` (`xoxb-...`). |
| `gate-actions.ts` | Handles interactive button/reply approvals: verifies `caller.role === 'owner'`, records a signed Postgres approval event first, then calls `adapter.resolveHumanGate`. |

## Security & RBAC rules

- **Default deny:** any Slack user not explicitly mapped in Postgres is rejected and audited.
- **No full-access inheritance:** `slack-member` can only query status (`read`); only `owner` (Omar) can approve human gates (`spec`, `merge`, `deploy`).
- **Per-org scoping:** one Slack app / channel binding per org (`lh-prod` vs `qb-personal`), never shared.
- **Secrets:** `SLACK_APP_TOKEN` and `SLACK_BOT_TOKEN` live in the host's encrypted secret store / env only — never committed or printed.

## Prerequisites needing Omar

1. Create a Slack App in the Learning Heroes workspace with **Socket Mode enabled**.
2. Grant minimal scopes: `chat:write`, `channels:history`, `app_mentions:read`, `im:history`, plus App-Level Token scope `connections:write`.
3. Provide `SLACK_APP_TOKEN` and `SLACK_BOT_TOKEN` to the Mac mini secret store and invite the bot to `#lh-factory-alerts`.
