// Inverse of createQuiboBuildVersion in config/scripts/quibo-upstream-base.mjs.
const QUIBO_BUILD_VERSION = /^(\d+\.\d+\.\d+)-quibo\.(\d+\.\d+\.\d+)\.(\d+)\.([0-9A-Za-z-]+)$/

export type QuiboBuildVersion = {
  orcaVersion: string
  quiboVersion: string
  timestamp: number
  commit: string
}

export function parseQuiboBuildVersion(appVersion: string): QuiboBuildVersion | null {
  const match = QUIBO_BUILD_VERSION.exec(appVersion)
  if (!match) {
    return null
  }
  return {
    orcaVersion: match[1]!,
    quiboVersion: match[2]!,
    timestamp: Number(match[3]),
    commit: match[4]!
  }
}

/** About panel text: the Quibo release first, the Orca base it is built on second. */
export function formatQuiboAboutVersion(appVersion: string): string {
  const build = parseQuiboBuildVersion(appVersion)
  return build
    ? `${build.quiboVersion} (${build.commit}, Orca ${build.orcaVersion} base)`
    : appVersion
}
