#!/bin/bash
# Tests scripts/quibo/quibo-install-built-app.sh against a fake Mac: every command that touches the
# system (open, pgrep, pkill, osascript, curl, pnpm, ...) is a stub, and the app lives in a temp folder.
# Run: bash scripts/quibo/quibo-install-built-app.test.sh
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
script="$here/quibo-install-built-app.sh"
failures=0

setup() {
  work="$(mktemp -d)"
  export HOME="$work/home"
  export STUB="$work/stub"
  mkdir -p "$HOME/.local/bin" "$HOME/Library/Logs" "$STUB/bin" "$work/repo/dist/mac-arm64/Quibo.app" "$work/Applications/Quibo.app"
  printf '#!/bin/bash\nexit 0\n' > "$HOME/.local/bin/quibo-engine"
  chmod +x "$HOME/.local/bin/quibo-engine"
  for cmd in codesign xattr rsync osascript pkill; do
    printf '#!/bin/bash\nexit 0\n' > "$STUB/bin/$cmd"
  done
  printf '#!/bin/bash\necho 1.0.0\n' > "$STUB/bin/defaults"
  printf '#!/bin/bash\nexit 1\n' > "$STUB/bin/pgrep"
  printf '#!/bin/bash\nmkdir -p "$2" && cp -R "$1/." "$2/"\n' > "$STUB/bin/ditto"
  # Each launch is logged; LAUNCH_SHOWS_WINDOW says from which launch on the window opens.
  cat > "$STUB/bin/open" <<'EOF'
#!/bin/bash
echo launch >> "$STUB/launches"
EOF
  # The debugging port: /json/version always replies (as it did while the Keychain prompt blocked
  # the start), /json/list lists the window only once a launch opened it.
  # WINDOW_LOST_AT_SMOKE: the first launch opens the window, it is gone when the smoke runs, and the
  # next launch opens it again.
  cat > "$STUB/bin/curl" <<'EOF'
#!/bin/bash
url=""
for arg in "$@"; do case "$arg" in http*) url="$arg";; esac; done
launches=$(cat "$STUB/launches" 2>/dev/null | wc -l | tr -d ' ')
smokes=$(cat "$STUB/smokes" 2>/dev/null | wc -l | tr -d ' ')
window=0
if [[ "${WINDOW_LOST_AT_SMOKE:-0}" == 1 ]]; then
  if [[ "$launches" -ge 2 ]] || [[ "$launches" -ge 1 && "$smokes" -eq 0 ]]; then window=1; fi
elif [[ "$launches" -ge "${LAUNCH_SHOWS_WINDOW:-1}" ]]; then
  window=1
fi
case "$url" in
  */json/version) echo '{ "Browser": "Chrome/156" }' ;;
  */json/list)
    if [[ "$window" == 1 ]]; then
      echo '[ { "type": "page", "url": "file:///index.html" } ]'
    else
      echo '[]'
    fi ;;
esac
EOF
  # The smoke passes only when the window is listed.
  cat > "$STUB/bin/pnpm" <<'EOF'
#!/bin/bash
echo smoke >> "$STUB/smokes"
if curl -s http://127.0.0.1:9229/json/list | grep -q '"type": "page"'; then
  echo "6 passed"
  exit 0
fi
echo "smoke:real-app: CDP on port 9229 not ready after 30000 ms: no answer"
exit 2
EOF
  chmod +x "$STUB/bin/"*
  export PATH="$STUB/bin:$PATH"
  export QUIBO_BUILD_CHECKOUT="$work/repo"
  export QUIBO_INSTALL_APP="$work/Applications/Quibo.app"
  export QUIBO_INSTALL_ANSWER_SECONDS=2
  unset TERM_PROGRAM || true
}

run_install() {
  bash "$script" > "$work/out.txt" 2>&1
  echo $? > "$work/code"
}

count() { if [[ -f "$STUB/$1" ]]; then wc -l < "$STUB/$1" | tr -d ' '; else echo 0; fi; }

check() {
  local name="$1" want_code="$2" want_launches="$3" want_smokes="$4"
  local code launches smokes
  code="$(cat "$work/code")"
  launches="$(count launches)"; launches=${launches:-0}
  smokes="$(count smokes)"; smokes=${smokes:-0}
  if [[ "$code" == "$want_code" && "$launches" == "$want_launches" && "$smokes" == "$want_smokes" ]]; then
    echo "PASS $name"
  else
    echo "FAIL $name: exit $code (want $want_code), launches $launches (want $want_launches), smokes $smokes (want $want_smokes)"
    sed 's/^/    /' "$work/out.txt"
    failures=$((failures + 1))
  fi
  rm -rf "$work"
}

# A normal start: one launch, one smoke, success.
setup
LAUNCH_SHOWS_WINDOW=1 run_install
check "healthy start runs the smoke once" 0 1 1

# The Keychain prompt blocks the first start: /json/version replies but no window opens.
# The script must relaunch, and the smoke then passes.
setup
LAUNCH_SHOWS_WINDOW=2 run_install
check "blocked start is relaunched before the smoke" 0 2 1

# The window disappears before the smoke: the smoke fails, the script relaunches and runs it again.
setup
WINDOW_LOST_AT_SMOKE=1 run_install
check "smoke that finds no window relaunches and retries" 0 2 2

exit $failures
