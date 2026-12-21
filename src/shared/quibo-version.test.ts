import { expect, it } from 'vitest'
import { createQuiboBuildVersion } from '../../config/scripts/quibo-upstream-base.mjs'
import { satisfiesOrcaEngineRange } from './plugins/manifest/plugin-manifest-engine-range'
import { formatQuiboAboutVersion, parseQuiboBuildVersion } from './quibo-version'

it('round-trips a Quibo build version and gates plugins on its Orca base', () => {
  const version = createQuiboBuildVersion({
    orcaVersion: '1.4.316',
    quiboVersion: '0.12.3',
    timestamp: 1_797_840_529_265,
    commit: 'cdb501e1fa95c0ffee'
  })
  expect(version).toBe('1.4.316-quibo.0.12.3.1797840529265.cdb501e1fa95')
  expect(parseQuiboBuildVersion(version)).toEqual({
    orcaVersion: '1.4.316',
    quiboVersion: '0.12.3',
    timestamp: 1_797_840_529_265,
    commit: 'cdb501e1fa95'
  })
  expect(formatQuiboAboutVersion(version)).toBe('0.12.3 (cdb501e1fa95, Orca 1.4.316 base)')
  expect(satisfiesOrcaEngineRange(version, '>=1.4.316')).toBe(true)
  expect(satisfiesOrcaEngineRange(version, '>=1.4.317')).toBe(false)
})
