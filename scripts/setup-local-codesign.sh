#!/usr/bin/env bash
# One-time: create a stable self-signed code-signing identity so local Quibo rebuilds keep the same
# designated requirement and macOS stops re-asking for Keychain access after every build.
set -euo pipefail

name="${QUIBO_LOCAL_SIGN_IDENTITY:-Quibo Local Code Signing}"
keychain="$HOME/Library/Keychains/login.keychain-db"

[[ "$(uname -s)" == Darwin ]] || { echo "This script only runs on macOS." >&2; exit 1; }

if security find-certificate -c "$name" "$keychain" >/dev/null 2>&1; then
  echo "Identity \"$name\" already exists; nothing to do."
  exit 0
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
password="$(openssl rand -hex 16)"

cat >"$work/cert.cnf" <<CNF
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = $name
[ext]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature
extendedKeyUsage = critical, codeSigning
CNF

openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -config "$work/cert.cnf" \
  -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
# -legacy keeps the PKCS#12 readable by macOS `security` with OpenSSL 3.
openssl pkcs12 -export -legacy -inkey "$work/key.pem" -in "$work/cert.pem" \
  -name "$name" -passout "pass:$password" -out "$work/identity.p12" 2>/dev/null ||
  openssl pkcs12 -export -inkey "$work/key.pem" -in "$work/cert.pem" \
    -name "$name" -passout "pass:$password" -out "$work/identity.p12"

security import "$work/identity.p12" -k "$keychain" -P "$password" -T /usr/bin/codesign
echo "Trusting \"$name\" for code signing (macOS asks for your password once)..."
security add-trusted-cert -r trustRoot -p codeSign -k "$keychain" "$work/cert.pem"

echo "Created \"$name\". scripts/build-local-mac.sh now signs with it."
echo "The first launch of a build signed this way asks for Keychain access once; choose Always Allow."
