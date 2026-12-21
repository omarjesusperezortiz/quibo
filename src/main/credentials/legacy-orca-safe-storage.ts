import { createDecipheriv, pbkdf2Sync } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { runProcess, runProcessSync } from '@orca/process-host'
import type { ProcessResult, ProcessSpec } from '@orca/process-host/process-spec'
import type { IntegrationCredentialService } from '../../shared/secure-storage/integration-credential-errors'
import {
  CredentialDecryptionError,
  readStoredCredentialToken,
  writeEncryptedCredential
} from './integration-credential-file'

// Why: before #340 the app had no productName, so macOS safeStorage sealed secrets under this keychain entry.
const LEGACY_KEYCHAIN_SERVICE = 'orca Safe Storage'
const LEGACY_KEYCHAIN_ACCOUNT = 'orca Key'
const V10_PREFIX = Buffer.from('v10')
const CBC_IV = Buffer.alloc(16, ' ')
const KEYCHAIN_SPEC: ProcessSpec = {
  program: '/usr/bin/security',
  args: [
    'find-generic-password',
    '-s',
    LEGACY_KEYCHAIN_SERVICE,
    '-a',
    LEGACY_KEYCHAIN_ACCOUNT,
    '-w'
  ],
  timeoutMs: 30_000
}

function isV10(cipher: Buffer): boolean {
  return cipher.subarray(0, V10_PREFIX.length).equals(V10_PREFIX)
}

/** Opens a Chromium macOS v10 safeStorage blob; null when it is not one or the key does not fit. */
export function openMacSafeStorageV10(cipher: Buffer, key: Buffer): string | null {
  if (!isV10(cipher)) {
    return null
  }
  let plain: Buffer
  try {
    const decipher = createDecipheriv('aes-128-cbc', key, CBC_IV)
    plain = Buffer.concat([decipher.update(cipher.subarray(V10_PREFIX.length)), decipher.final()])
  } catch {
    return null
  }
  // A wrong key can still pass the padding check; real secrets are text without stray control bytes.
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(plain)
    return [...text].some(
      (char) => (char < ' ' && char !== '\t' && char !== '\n' && char !== '\r') || char === '\u007f'
    )
      ? null
      : text
  } catch {
    return null
  }
}

type LegacyKeyReader = () => Promise<Buffer | null>

// Why: cached for the process so undecryptable secrets ask for keychain access at most once.
let legacyKey: { key: Buffer | null } | null = null
let legacyKeyLoading: Promise<Buffer | null> | null = null

function keyFromKeychainResult(result: ProcessResult): Buffer | null {
  const password = result.stdout.trim()
  if (result.code !== 0 || result.timedOut || !password) {
    return null
  }
  // Chromium's macOS OSCrypt derivation.
  return pbkdf2Sync(password, 'saltysalt', 1003, 16, 'sha1')
}

const readLegacyOrcaKey: LegacyKeyReader = () => {
  if (legacyKey) {
    return Promise.resolve(legacyKey.key)
  }
  if (process.platform !== 'darwin') {
    return Promise.resolve(null)
  }
  legacyKeyLoading ??= runProcess(KEYCHAIN_SPEC)
    .then(keyFromKeychainResult, () => null)
    .then((key) => {
      legacyKey ??= { key }
      return legacyKey.key
    })
  return legacyKeyLoading
}

function readLegacyOrcaKeySync(): Buffer | null {
  if (legacyKey) {
    return legacyKey.key
  }
  if (process.platform !== 'darwin') {
    return null
  }
  let key: Buffer | null = null
  try {
    key = keyFromKeychainResult(runProcessSync(KEYCHAIN_SPEC))
  } catch {}
  legacyKey = { key }
  return key
}

/** Test-only: pin the pre-#340 key instead of reading the macOS keychain. */
export function _setLegacyOrcaKeyForTests(key: Buffer | null | undefined): void {
  legacyKey = key === undefined ? null : { key }
  legacyKeyLoading = null
}

/** Opens a secret sealed under the pre-#340 keychain key; null when it was not. */
export async function openLegacyOrcaSecret(cipher: Buffer): Promise<string | null> {
  if (!isV10(cipher)) {
    return null
  }
  const key = await readLegacyOrcaKey()
  return key ? openMacSafeStorageV10(cipher, key) : null
}

/** Synchronous openLegacyOrcaSecret for stores that only unseal synchronously; may block on a keychain prompt once. */
export function openLegacyOrcaSecretSync(cipher: Buffer): string | null {
  if (!isV10(cipher)) {
    return null
  }
  const key = readLegacyOrcaKeySync()
  return key ? openMacSafeStorageV10(cipher, key) : null
}

/** Re-seals a credential written under the pre-#340 keychain key with the current one; false when it was not. */
export async function rekeyLegacyOrcaCredential(
  service: IntegrationCredentialService,
  path: string,
  readKey: LegacyKeyReader = readLegacyOrcaKey
): Promise<boolean> {
  let cipher: Buffer
  try {
    cipher = await readFile(path)
  } catch {
    return false
  }
  if (!isV10(cipher)) {
    return false
  }
  const key = await readKey()
  const token = key ? openMacSafeStorageV10(cipher, key) : null
  if (!token) {
    return false
  }
  await writeEncryptedCredential(service, path, token)
  return true
}

/** Reads an integration credential file, re-sealing it once if it predates #340. Same contract as readStoredCredentialToken. */
export async function readIntegrationCredentialFile(
  service: IntegrationCredentialService,
  path: string
): Promise<string | null> {
  try {
    return await readStoredCredentialToken(service, await readFile(path))
  } catch (error) {
    if (
      !(error instanceof CredentialDecryptionError) ||
      !(await rekeyLegacyOrcaCredential(service, path))
    ) {
      throw error
    }
    return readStoredCredentialToken(service, await readFile(path))
  }
}

/** Runs a synchronous unseal, falling back to the pre-#340 key; rethrows the original failure when that does not open it either. */
export function unsealWithLegacyOrcaFallback(
  cipher: Buffer,
  unseal: (cipher: Buffer) => string
): string {
  try {
    return unseal(cipher)
  } catch (error) {
    // An unreachable keychain would also refuse (or hang on) the old entry.
    const unavailable = error instanceof Error && error.message.startsWith('secrets_unavailable:')
    const legacy = unavailable ? null : openLegacyOrcaSecretSync(cipher)
    if (legacy === null) {
      throw error
    }
    return legacy
  }
}
