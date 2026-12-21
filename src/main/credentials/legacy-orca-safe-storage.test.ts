import { mkdtempSync, rmSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import type * as Os from 'node:os'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { _resetSecretStoreForTests, setSecretStore } from '../../shared/secure-storage/secret-store'

const homeState = vi.hoisted(() => ({ dir: '' }))

vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<typeof Os>()),
  homedir: () => homeState.dir
}))

// Stands in for the current "Quibo Safe Storage" key: anything it did not seal fails to open.
const { sealCurrent, openCurrent } = vi.hoisted(() => ({
  sealCurrent: (plain: string): Buffer => Buffer.from(`sealed:${plain}`, 'utf8'),
  openCurrent: (cipher: Buffer): string => {
    const text = cipher.toString('utf8')
    if (!text.startsWith('sealed:')) {
      throw new Error(
        'Error while decrypting the ciphertext provided to safeStorage.decryptString.'
      )
    }
    return text.slice('sealed:'.length)
  }
}))

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: sealCurrent,
    decryptString: openCurrent,
    getSelectedStorageBackend: () => 'gnome_libsecret'
  }
}))

import { createEncryptedApiKeyFileStore } from './encrypted-api-key-file-store'
import { createIntegrationTokenFileCache } from './integration-token-file-cache'
import {
  _setLegacyOrcaKeyForTests,
  openMacSafeStorageV10,
  rekeyLegacyOrcaCredential,
  unsealWithLegacyOrcaFallback
} from './legacy-orca-safe-storage'
import { ProtectedSecretPersistence } from './protected-secret-persistence'
import { PluginSecretsStore } from '../plugins/storage/plugin-secrets-store'

// PBKDF2-SHA1("legacy-password", "saltysalt", 1003, 16) and `openssl enc -aes-128-cbc` with a 16-space IV.
const LEGACY_KEY = Buffer.from('92d46da76d08ab7b12b882177ef46d6c', 'hex')
const LEGACY_BLOB = Buffer.concat([
  Buffer.from('v10'),
  Buffer.from('09123456313c0e465fb654a6f18af6b0a5f5770f9d5f0fc305bab645ab6cfa5a', 'hex')
])
const TOKEN = 'ntn_test_token_123'

describe('legacy orca safeStorage re-key', () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'quibo-legacy-safe-storage-'))
    homeState.dir = dir
    setSecretStore({
      isEncryptionAvailable: () => true,
      encryptString: sealCurrent,
      decryptString: openCurrent,
      describeProtectionGap: () => null
    })
    _setLegacyOrcaKeyForTests(LEGACY_KEY)
  })

  afterEach(() => {
    _setLegacyOrcaKeyForTests(undefined)
    _resetSecretStoreForTests()
    rmSync(dir, { recursive: true, force: true })
  })

  it('opens a Chromium v10 blob only with the key that sealed it', () => {
    expect(openMacSafeStorageV10(LEGACY_BLOB, LEGACY_KEY)).toBe(TOKEN)
    expect(openMacSafeStorageV10(LEGACY_BLOB, Buffer.alloc(16, 1))).toBeNull()
  })

  it('leaves the file untouched when the old key does not open it', async () => {
    const path = join(dir, 'notion-token.enc')
    await writeFile(path, LEGACY_BLOB)
    expect(await rekeyLegacyOrcaCredential('Notion', path, async () => Buffer.alloc(16, 1))).toBe(
      false
    )
    expect((await readFile(path)).equals(LEGACY_BLOB)).toBe(true)
  })

  it('integration token files: re-seals on first read', async () => {
    const path = join(dir, 'jira-token.enc')
    await writeFile(path, LEGACY_BLOB)
    const cache = createIntegrationTokenFileCache({ service: 'Jira', filePath: () => path })

    expect(await cache.read('site')).toBe(TOKEN)
    expect(openCurrent(await readFile(path))).toBe(TOKEN)
  })

  it('encrypted API-key files: re-seals on first read', async () => {
    const store = createEncryptedApiKeyFileStore({
      fileName: 'deepseek-api-key.enc',
      envelopePrefix: 'orca-deepseek-api-key:v1:',
      providerLabel: 'DeepSeek',
      logScope: 'deepseek'
    })
    const { path, envelopePrefix } = store.envelopeFile()
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, `${envelopePrefix}encrypted:${LEGACY_BLOB.toString('base64')}`)

    expect(await store.read()).toBe(TOKEN)
    const rewritten = (await readFile(path, 'utf8')).slice(`${envelopePrefix}encrypted:`.length)
    expect(openCurrent(Buffer.from(rewritten, 'base64'))).toBe(TOKEN)
  })

  it('plugin secret vaults: re-seals on first read', async () => {
    const store = new PluginSecretsStore(dir, 'acme.plugin')
    expect(store.set('other', 'kept').ok).toBe(true)
    const path = join(dir, 'acme.plugin', 'secrets.json.enc')
    const vault = JSON.parse(await readFile(path, 'utf8'))
    vault.ciphertexts.token = LEGACY_BLOB.toString('base64')
    await writeFile(path, JSON.stringify(vault))

    expect(store.get('token')).toEqual({ ok: true, value: TOKEN })
    const { ciphertexts } = JSON.parse(await readFile(path, 'utf8'))
    expect(openCurrent(Buffer.from(ciphertexts.token, 'base64'))).toBe(TOKEN)
    expect(store.get('other')).toEqual({ ok: true, value: 'kept' })
  })

  it('protected profile secrets: opens and makes the next save re-seal', () => {
    const secrets = new ProtectedSecretPersistence()
    const slot = 'settings.httpProxyUrl'

    expect(secrets.decryptWithStatus(slot, LEGACY_BLOB.toString('base64'))).toEqual({
      plaintext: TOKEN,
      status: 'decrypted'
    })
    expect(secrets.hasPendingEncryption()).toBe(true)
    expect(secrets.encrypt(slot, TOKEN).blob).toBe(sealCurrent(TOKEN).toString('base64'))
  })

  it('one-off sealed values: falls back to the old key and keeps the original error otherwise', () => {
    expect(unsealWithLegacyOrcaFallback(LEGACY_BLOB, openCurrent)).toBe(TOKEN)
    _setLegacyOrcaKeyForTests(Buffer.alloc(16, 1))
    expect(() => unsealWithLegacyOrcaFallback(LEGACY_BLOB, openCurrent)).toThrow(
      'Error while decrypting'
    )
  })
})
