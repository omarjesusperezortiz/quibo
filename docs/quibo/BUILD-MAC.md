# Build a macOS .dmg and .zip

Not notarized and no Apple account needed. Signed ad-hoc, or with a stable local identity (see the end of this page).

## Prerequisites

The ones in [LOCAL-INSTALL.md](LOCAL-INSTALL.md#1-prerequisites), plus Rust stable with `cargo` on `PATH` ([rustup](https://rustup.rs)) for the terminal host.

## Build

From the repository root:

```sh
scripts/build-local-mac.sh --package
```

It installs dependencies, builds for this Mac's processor and does not launch or install the app. `--dry-run` prints the commands.

## Output

In `dist/`:

- `orca-macos-arm64.dmg`
- `Quibo-<version>-arm64-mac.zip`
- `mac-arm64/Quibo.app`

Intel Macs produce the `x64` equivalents.

macOS may block a copy downloaded onto another Mac; see the "damaged" note in [LOCAL-INSTALL.md](LOCAL-INSTALL.md).

## Stop the Keychain prompt after every rebuild

An ad-hoc signature changes with every build, so macOS asks again for Keychain access each time. On 21 Dec that prompt blocked the runtime. Create a stable local signing identity once:

```sh
scripts/setup-local-codesign.sh
```

It makes a self-signed "Quibo Local Code Signing" certificate in your login keychain and asks for your password once to trust it for code signing. From then on, `scripts/build-local-mac.sh` signs with it. The next launch asks for Keychain access one more time: choose **Always Allow**. Later rebuilds keep that permission. Without the identity, the script signs ad-hoc and prints a warning.
