# Pairing over Tailscale

Settings → Remote Quibo servers → **Found on your tailnet** lists the Quibo servers on your tailnet. Click **Pair** to add one. Pasting an access link still works as before.

## What the server needs

- Its runtime listens on its Tailscale address: set `runtimeBindHost` in `<userData>/quibo-settings.json`, or set `QUIBO_RUNTIME_BIND_HOST`. A runtime on loopback or on every interface never answers discovery or pairing.
- The port is the default 6768.

## How it works

1. The client reads its peers from `tailscale status --json` and sends `GET /quibo/tailnet/hello` to each online peer. The hello carries no secrets.
2. **Pair** sends `POST /quibo/tailnet/pair-request` with the client's device name. The server runs `tailscale whois` on the source address.
   - If the client is signed in to the same Tailscale account (`UserProfile.LoginName` matches), the request is approved without a prompt.
   - Otherwise the server shows an Allow/Deny dialog for 60 seconds. Tagged nodes and nodes shared from another tailnet always get the dialog. A headless `serve` has no dialog, so it denies them.
3. When the request is approved, the server returns a normal runtime access link (the same as `quibo pair`). The client saves it the same way as a pasted link.

## Safety limits

- These endpoints answer only when the listener is bound to an address in 100.64.0.0/10, and only to requests from that range.
- Pair requests are limited to 5 per minute from one source and 20 per minute in total. Only one dialog can be open per source.
- The access link travels inside Tailscale's WireGuard tunnel.
