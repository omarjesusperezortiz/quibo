# Branding overlay

Users see "Quibo", but the Orca-owned files in `src/cli` and `src/shared` keep upstream's text, "Orca" included. Builds and tests put the name in, so upstream changes to those files merge without a rename conflict.

The name and every rule live in [`config/quibo-branding/quibo-branding.mjs`](../../config/quibo-branding/quibo-branding.mjs).

## What it does

- Turns the whole word `Orca` into `Quibo`, and `an Orca` into `a Quibo`, in JS/TS sources under `src/cli` and `src/shared`. Identifiers such as `ORCA_HOME` or `openInOrca` are untouched.
- Leaves paths, file names and `owner/repo` alone, plus the `KEEP` list: text that is parsed or names something real, such as the `[Orca: …]` marker, `X-Orca-*` headers, `Orca Computer Use` and the `'Orca'` data folder.
- Skips the files in `UNBRANDED_SOURCES`.

Write new text in those folders with "Orca". If a string must stay "Orca" for users, add it to `KEEP` and say why.

## Where it runs

| Output                                       | Hook                                                                  |
| -------------------------------------------- | --------------------------------------------------------------------- |
| Desktop app, web client, sandboxed scripts   | Vite plugin                                                           |
| `orca` CLI                                   | `brandEmittedCli`, after `build-cli.mjs` emits                        |
| Headless server, WSL guest, phone's web page | esbuild plugin                                                        |
| Phone app                                    | Babel plugin (`mobile/babel.config.js`)                               |
| Tests                                        | Vite plugin in both Vitest configs; test files are branded too        |
| Localization checks                          | `brandSource` on each file read, to match the Quibo text in `en.json` |

Not covered: the Bun-compiled targets (`build-cli-bun-aot`, `build-orcad-bun`, `build-desktop-bun-aot-runtime`) may skip these hooks and say "Orca". The Mac build doesn't ship them. Plugin schemas, typings and docs are generated from the sources and keep upstream's text.

## Moving another folder over

1. Restore upstream's text in the folder, keeping real Quibo changes.
2. Add the folder to `BRANDED_SOURCE` and to the esbuild filter.
3. Run `node config/quibo-branding/verify-upstream-text.mjs <last synced upstream commit> <folder>`. It fails on any line that differs only by name. The last sync (#348) is `53042fb6dba`.
4. Build before and after, and compare the text. Anything parsed, stored or used as a path belongs in `KEEP`.
