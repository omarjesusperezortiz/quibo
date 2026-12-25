#!/bin/bash
# Authorizes /Applications/Quibo.app to read "Quibo Safe Storage" in login.keychain-db
# without triggering a macOS SecurityAgent prompt after a local rebuild/reinstall.
#
# Usage:
#   printf '%s\n' "$LOGIN_PASS" | quibo-keychain-allow.sh [/Applications/Quibo.app]
#   QUIBO_LOGIN_KEYCHAIN_PASS="$LOGIN_PASS" quibo-keychain-allow.sh [/Applications/Quibo.app]
#
# Never stores or prints the password.
set -euo pipefail

APP_PATH="${1:-/Applications/Quibo.app}"
KEYCHAIN="${QUIBO_LOGIN_KEYCHAIN:-$HOME/Library/Keychains/login.keychain-db}"
SERVICE="Quibo Safe Storage"
ACCOUNT="Quibo Key"

if [ ! -d "$APP_PATH" ]; then
  echo "App bundle not found: $APP_PATH" >&2
  exit 1
fi

PASS="${QUIBO_LOGIN_KEYCHAIN_PASS:-}"
if [ -z "$PASS" ]; then
  if [ -t 0 ]; then
    echo "Pass login keychain password via QUIBO_LOGIN_KEYCHAIN_PASS or stdin." >&2
    exit 1
  fi
  IFS= read -r PASS || true
fi
if [ -z "$PASS" ]; then
  echo "Empty login keychain password." >&2
  exit 1
fi

CDHASH="$(codesign -dvvv "$APP_PATH" 2>&1 | awk -F= '/^CDHash=/{print $2}')"
if [ -z "$CDHASH" ]; then
  echo "Could not read CDHash from $APP_PATH" >&2
  exit 1
fi

security unlock-keychain -p "$PASS" "$KEYCHAIN"

# 1. Ensure APP_PATH (designated requirement for Quibo Local Signing) is in the decrypt ACL (idempotent).
QUIBO_KC_PASS="$PASS" QUIBO_APP_PATH="$APP_PATH" QUIBO_KC_PATH="$KEYCHAIN" swift - <<'SWIFT' 2>/dev/null
import Foundation
import Security
import Darwin

SecKeychainSetUserInteractionAllowed(false)

let env = ProcessInfo.processInfo.environment
guard let pass = env["QUIBO_KC_PASS"], !pass.isEmpty,
      let appPath = env["QUIBO_APP_PATH"],
      let kcPath = env["QUIBO_KC_PATH"] else { exit(1) }

typealias SetAccessWithPasswordFn = @convention(c) (SecKeychainItem, SecAccess, UInt32, UnsafeRawPointer) -> OSStatus
let handle = dlopen("/System/Library/Frameworks/Security.framework/Security", RTLD_LAZY)
guard let sym = dlsym(handle, "SecKeychainItemSetAccessWithPassword") else { exit(2) }
let setAccessWithPassword = unsafeBitCast(sym, to: SetAccessWithPasswordFn.self)

var keychain: SecKeychain?
guard SecKeychainOpen(kcPath, &keychain) == errSecSuccess else { exit(3) }

var itemRef: SecKeychainItem?
let svc = "Quibo Safe Storage"
let acct = "Quibo Key"
let stFind = SecKeychainFindGenericPassword(keychain, UInt32(svc.utf8.count), svc, UInt32(acct.utf8.count), acct, nil, nil, &itemRef)
if stFind == errSecItemNotFound { exit(0) }
guard stFind == errSecSuccess, let item = itemRef else { exit(4) }

var access: SecAccess?
guard SecKeychainItemCopyAccess(item, &access) == errSecSuccess, let acc = access else { exit(5) }

var aclList: CFArray?
guard SecAccessCopyACLList(acc, &aclList) == errSecSuccess, let acls = aclList as? [SecACL] else { exit(6) }

var trustedApp: SecTrustedApplication?
guard SecTrustedApplicationCreateFromPath(appPath, &trustedApp) == errSecSuccess, let app = trustedApp else { exit(7) }

var newData: CFData?
SecTrustedApplicationCopyData(app, &newData)
let newBytes = newData as Data?

var changed = false
for acl in acls {
    let auths = SecACLCopyAuthorizations(acl) as? [String] ?? []
    if auths.contains("ACLAuthorizationDecrypt") {
        var appList: CFArray?
        var desc: CFString?
        var promptSel = SecKeychainPromptSelector()
        SecACLCopyContents(acl, &appList, &desc, &promptSel)
        var apps = (appList as? [SecTrustedApplication]) ?? []
        let alreadyPresent = apps.contains { existing in
            var d: CFData?
            SecTrustedApplicationCopyData(existing, &d)
            return (d as Data?) == newBytes
        }
        if !alreadyPresent {
            apps.append(app)
            if SecACLSetContents(acl, apps as CFArray, desc ?? (svc as CFString), promptSel) == errSecSuccess {
                changed = true
            }
        }
    }
}

if changed {
    let st: OSStatus = pass.withCString { cstr in
        setAccessWithPassword(item, acc, UInt32(pass.utf8.count), cstr)
    }
    if st != errSecSuccess { exit(8) }
}
SWIFT

# 2. Update XARA partition list with the new build CDHash.
security set-generic-password-partition-list \
  -S "apple-tool:,apple:,cdhash:$CDHASH" \
  -s "$SERVICE" -a "$ACCOUNT" \
  -k "$PASS" "$KEYCHAIN" >/dev/null

unset PASS
echo "Allowed $APP_PATH (cdhash:$CDHASH) for \"$SERVICE\"."
