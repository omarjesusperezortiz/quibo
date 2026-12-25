#!/bin/bash
# Installs the app already built in ~/quibo-release (or $QUIBO_BUILD_CHECKOUT) into /Applications, restarts Quibo and runs
# the real-app smoke. Run it from Terminal.app: sessions inside Quibo may end with the restart.
# Usage: quibo-install-built-app.sh [--force]   (--force: go on although engine runs are in flight)
#
# After a local rebuild the new build has a new code signature, so macOS asks about the "Quibo Safe Storage"
# Keychain item. That prompt blocks the main thread at startup: the debugging port 9229 accepts connections but
# never answers, and terminal calls time out. So the new build is allowed in the Keychain before it is launched
# (when the login keychain password is available), and if the app still does not answer, it is force-quit and
# launched again.
set -euo pipefail
# A bare SSH shell has no node or pnpm on its PATH.
export PATH="$HOME/.local/share/fnm/aliases/default/bin:$PATH"
command -v pnpm >/dev/null || { echo "pnpm not found, nothing changed."; exit 1; }
repo="${QUIBO_BUILD_CHECKOUT:-$HOME/quibo-release}"
new="$repo/dist/mac-arm64/Quibo.app"
# QUIBO_INSTALL_APP is only for the test of this script.
app="${QUIBO_INSTALL_APP:-/Applications/Quibo.app}"
backups="$HOME/quibo-app-backups"
here="$(cd "$(dirname "$0")" && pwd)"
answer_seconds="${QUIBO_INSTALL_ANSWER_SECONDS:-45}"
# Signs the staged app, helpers included, with the stable "Quibo Local Signing" identity, so every
# installed build has the same designated requirement and the Keychain access list keeps trusting it.
# Without that identity on this Mac the build keeps the signature it was built with.
sign_stable() {
  local target="$1"
  local name="${QUIBO_SIGN_IDENTITY:-Quibo Local Signing}"
  local kc="${QUIBO_SIGN_KEYCHAIN:-$HOME/Library/Keychains/quibo-signing.keychain-db}"
  local pass_file="${QUIBO_SIGN_KEYCHAIN_PASS_FILE:-$HOME/.quibo-signing-keychain-pass}"
  local sha=""
  [[ "$name" == - ]] && name="Quibo Local Signing"
  if [[ -f "$kc" && -f "$pass_file" ]]; then
    security unlock-keychain -p "$(cat "$pass_file")" "$kc" >/dev/null 2>&1 || true
    sha="$(security find-identity -p codesigning "$kc" 2>/dev/null | awk -v n="\"$name\"" 'index($0, n) { print $2; exit }' || true)"
  fi
  if [[ -n "$sha" ]]; then
    codesign --force --deep --sign "$sha" --keychain "$kc" "$target"
  elif security find-identity -p codesigning 2>/dev/null | grep -Fq "\"$name\""; then
    codesign --force --deep --sign "$name" "$target"
  else
    echo "No \"$name\" identity on this Mac; keeping the signature the build came with."
    codesign --verify --deep "$target"
    return 0
  fi
  codesign --verify --deep "$target"
  echo "Signed the new build with \"$name\"."
}

version() { defaults read "$1/Contents/Info" CFBundleShortVersionString; }

codesign --verify --deep "$new"
running="$("$HOME/.local/bin/quibo-engine" list | awk '$2 == "running"')"
if [[ -n "$running" && "${1:-}" != --force ]]; then
  echo "Engine runs in flight, nothing changed:"; echo "$running"; exit 1
fi
# A ticket can say needs-owner while its agent still works; the restart would end that agent.
busy=""
for n in $("$HOME/.local/bin/quibo-engine" list | awk '$2 == "needs-owner" {sub("#", "", $1); print $1}'); do
  if [[ -n "$(find -L "$HOME/Library/Application Support/Quibo/claude-profiles"/*/home/projects -maxdepth 2 -path "*ticket-$n-*" -name '*.jsonl' -mmin -3 2>/dev/null)" ]]; then busy="$busy #$n"; fi
done
if [[ -n "$busy" && "${1:-}" != --force ]]; then
  echo "Agents still at work on:$busy (their tickets say needs-owner). Nothing changed."; exit 1
fi
if pgrep -f 'scripts/build-local-mac.sh' >/dev/null; then
  echo "A build is being written to $repo/dist. Nothing changed."; exit 1
fi
if [[ "${TERM_PROGRAM:-}" == *[Oo]rca* || "${TERM_PROGRAM:-}" == *[Qq]uibo* ]]; then
  echo "This is a terminal inside Quibo; run it from Terminal.app."; exit 1
fi
backup="$backups/Quibo-$(version "$app").app"
echo "Installing $(version "$new") over $(version "$app")"
mkdir -p "$backups"
rm -rf "$app.new"
ditto "$new" "$app.new"
xattr -cr "$app.new"
sign_stable "$app.new"


osascript -e 'tell application "Quibo" to quit'
for _ in $(seq 30); do pgrep -f "$app/Contents/MacOS/Quibo" >/dev/null || break; sleep 1; done
if pgrep -f "$app/Contents/MacOS/Quibo" >/dev/null; then
  echo "Quibo did not quit within 30 s; nothing was replaced."; rm -rf "$app.new"; exit 1
fi
# Settings and encrypted tokens, saved while the app is closed; private to this user.
data="$backups/data-$(date +%Y%m%d-%H%M%S)"
mkdir -m 700 "$data"
for dir in Quibo orca; do
  [[ -d "$HOME/Library/Application Support/$dir" ]] || continue
  if ! rsync -a --no-specials --no-devices "$HOME/Library/Application Support/$dir" "$data/"; then
    echo "Could not back up the app data; nothing was replaced."; rm -rf "$app.new"; open -g "$app"; exit 1
  fi
done
echo "App data saved in $data"
[[ -e "$backup" ]] && backup="$backup.$(date +%s)"
mv "$app" "$backup"
mv "$app.new" "$app" || { mv "$backup" "$app"; echo "Install failed; old app restored."; exit 1; }
echo "Old app kept at $backup"

# Allows the new build to read its Keychain item without a prompt. Needs the login keychain password in
# QUIBO_LOGIN_KEYCHAIN_PASS; without it, the hang check below still recovers a blocked start.
allow_keychain() {
  local script="$here/quibo-keychain-allow.sh"
  [[ -x "$script" ]] || script="$HOME/projects/personal/quibo-ops/bin/quibo-keychain-allow.sh"
  if [[ -z "${QUIBO_LOGIN_KEYCHAIN_PASS:-}" ]]; then
    echo "QUIBO_LOGIN_KEYCHAIN_PASS is not set; not changing the Keychain access of the new build."
    return 0
  fi
  if [[ -x "$script" ]] && "$script" "$app"; then
    echo "New build allowed to read its Keychain item."
  else
    echo "Could not allow the new build in the Keychain; a prompt may block the start."
  fi
}

# Answered means the debugging port lists the app window, which is what the smoke needs. While the
# Keychain prompt blocks the start, /json/version can still reply although no window ever opens
# (install of 25 Dec 02:23), so /json/version alone does not show that Quibo started.
answers() {
  for _ in $(seq "$1"); do
    if curl -s -m 2 http://127.0.0.1:9229/json/list | grep -Eq '"type":[[:space:]]*"page"'; then
      return 0
    fi
    sleep 1
  done
  return 1
}

launch() {
  open -g "$app" --args --remote-debugging-port=9229 --remote-debugging-address=127.0.0.1
}

force_quit() {
  osascript -e 'tell application "Quibo" to quit' >/dev/null 2>&1 || true
  for _ in $(seq 10); do pgrep -x Quibo >/dev/null || return 0; sleep 1; done
  # A main thread blocked on the Keychain prompt does not answer a normal quit.
  pkill -9 -x Quibo || true
  sleep 2
  # The prompt of the killed app would otherwise stay on screen.
  pkill -x SecurityAgent || true
}

# Waits for CDP, and when it stays silent, force-quits, allows the build in the Keychain and launches again.
# Returns non-zero when the app still does not answer after the relaunch.
ensure_answering() {
  launch
  if answers "$answer_seconds" && sleep 5 && answers 5; then
    return 0
  fi
  echo "Quibo does not show its window on port 9229; force-quitting and launching it again."
  force_quit
  allow_keychain
  launch
  if answers 60 && sleep 5 && answers 5; then
    echo "Quibo answers after the relaunch."
    return 0
  fi
  return 1
}

allow_keychain
if ! ensure_answering; then
  echo "Installed, but the app still does not answer after a relaunch."
  if [[ -z "${QUIBO_LOGIN_KEYCHAIN_PASS:-}" ]]; then
    echo "The start is blocked by the Keychain prompt for the new build. Allow it with quibo-keychain-allow.sh"
    echo "(QUIBO_LOGIN_KEYCHAIN_PASS), then relaunch Quibo with CDP."
  fi
  echo "Then run: cd $repo && pnpm smoke:real-app --app $app"
  exit 1
fi
smoke() {
  cd "$repo"
  pnpm smoke:real-app --app "$app" 2>&1 | tee "$HOME/Library/Logs/quibo-real-app-smoke.log"
}

# The start can still block after the checks above. When the smoke fails and the window is not
# listed, relaunch once and run the smoke again. A smoke that fails while the window is listed
# is a real failure and is reported as it is.
if smoke; then
  exit 0
fi
if answers 3; then
  exit 1
fi
echo "The smoke found no Quibo window on port 9229; force-quitting and launching Quibo again."
force_quit
allow_keychain
if ! ensure_answering; then
  echo "Installed, but Quibo still shows no window on port 9229 after a relaunch."
  exit 1
fi
smoke
