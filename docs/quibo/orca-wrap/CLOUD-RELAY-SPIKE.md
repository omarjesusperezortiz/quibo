# Cloud-relay spike: Orca Bots & orcad over Tailscale

**Date:** 2026-12-21  
**Status:** Verified in code (read-only inspection of `omarjesusperezortiz/quibo` HEAD)

## Question

Orca Bots relay external requests through Orca's cloud. Can we run Orca Bots, automations, and `orcad` per organization over Tailscale **without** depending on Orca's cloud relay?

## Verified findings

| Subsystem | Needs Orca cloud? | Evidence in repo |
|---|---|---|
| `orcad` headless WebSocket RPC | **No** | `src/main/orcad/host-runtime/orcad-runtime-rpc.ts` binds directly to `pinnedBindHost` (e.g. Tailscale IP `100.110.82.11`) with `enableWebSocket: true`. |
| Orca Bots core (`SOUL.md`, `MEMORY.md`, `bots.groups.*`, background runs, self-scheduling) | **No** | `src/main/bots/bot-controller.ts`, `bot-preamble.ts`, `bot-background-run.ts` run locally on the host. |
| Automations (cron, catch-up, local webhooks) | **No** | `src/main/automations/` and `src/main/webhooks/` run locally. |
| Local chat connectors (Telegram, Lark, iMessage) | **No** | `src/main/local-connectors/admission.ts` handles admission and delivery directly on the host. |
| Orca's built-in Slack & GitHub PR-watch bot connectors | **Yes** | `src/main/bots/bot-access-host.ts`, `bot-item-slack-drain.ts`, `bot-pr-watch-triggers.ts` drain via `src/main/connector-cloud/bots-cloud-client.ts`. |
| Mobile cloud relay (`orcad-relay.ts`) | **Only off-Tailscale** | `src/main/orcad/orcad-relay.ts` is a fallback when a phone has no direct path; over Tailscale clients connect directly to `orcad`'s WS. |

## Recommendation for Quibo

1. **All core orchestration, Bots, automations, and MacBook ↔ Mac mini traffic:** run **100% over Tailscale** with zero Orca cloud relay.
2. **Slack for Learning Heroes (`#lh-factory-alerts` and Needs you):** choose between:
   - **Option A (recommended — zero Orca cloud + strict RBAC):** connect a dedicated Slack App using **Slack Socket Mode** (outbound WebSocket from `quibo-engine`, no public ports, no Orca cloud). `quibo-engine` checks least-privilege RBAC before forwarding any Slack message to `orcad`'s LH Lead Bot.
   - **Option B (fastest — uses Orca cloud):** enable Orca's built-in Slack connector in `lh-prod` via `connector-cloud`, accepting the cloud relay and restricting the Slack allowlist to Omar only.
