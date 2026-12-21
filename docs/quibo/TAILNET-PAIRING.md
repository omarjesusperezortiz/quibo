# Pair two Macs over Tailscale

Pair your MacBook with your Mac mini in one click, with no link to copy.

## On the Mac mini (the server)

Set its runtime to listen on its Tailscale address. In `<userData>/quibo-settings.json` add `"runtimeBindHost": "100.x.y.z"` (its address from `tailscale ip -4`), or set `QUIBO_RUNTIME_BIND_HOST`, then restart Quibo. If Tailscale isn't up yet at login, Quibo listens on loopback rather than on every interface.

## On the MacBook

Open **Settings > Remote Quibo servers**. Under **Found on your tailnet**, click **Pair** next to the Mac mini. Pasting a pairing link still works as before.

## How it works

1. The MacBook reads `tailscale status --json` and keeps peers that are online. It asks each one for `GET http://<tailnet ip>:6768/quibo/v1/hello`. That reply contains no secrets.
2. **Pair** sends `POST /quibo/v1/pairing-request` with the MacBook's name and a random nonce. Then the MacBook polls `GET /quibo/v1/pairing-request/<id>` with that nonce.
3. The Mac mini runs `tailscale whois` on the caller's address:
   - **Pairs without asking** only if the caller is a non-shared peer on this tailnet, owned by the same Tailscale login as the Mac mini.
   - **Asks first** if the caller is any other peer on this tailnet. The Mac mini shows an Approve/Deny prompt. A headless `quibo serve` denies.
   - **Denies** any address that `tailscale status` doesn't list, and any call that `tailscale whois` can't answer.
4. Once approved, the Mac mini returns a normal pairing offer, the same one `quibo pair` prints. The MacBook saves it the same way as a pasted link. The poll that returns the offer is the last one: the Mac mini forgets the request after it.

## Safety

- These routes exist only when the runtime is bound to a Tailscale (100.64.0.0/10) address. Loopback, LAN and `0.0.0.0` binds don't have them.
- Calls from outside 100.64.0.0/10 are refused, and so are browser calls (any `Origin` header).
- Each address can send 3 pairing requests a minute, with 10 a minute across all addresses. At most 8 requests can be open at once, one per address, and each expires after 2 minutes.
