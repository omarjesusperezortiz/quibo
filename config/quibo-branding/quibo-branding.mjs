// Orca-owned sources keep upstream's text; builds and tests put the Quibo name in. See docs/quibo/BRANDING.md.
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const APP_NAME = 'Quibo'

// Not import.meta.dirname: electron-vite bundles its config and only keeps import.meta.url per file.
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

// Later slices add their folder here once its files are back to upstream text.
const BRANDED_SOURCE = /^src\/(?:cli|shared)\/.*\.[cm]?[jt]sx?$/

const UNBRANDED_SOURCES = new Set([
  // Generated from skill guides that are verified byte for byte.
  'src/cli/skills/bundled-skill-guides.ts',
  // Bots repeat this line word for word, and src/main still pins it.
  'src/shared/bots/bot-connector-offer-thread-note.ts'
])

/** Text that is parsed, or names a real path, header, font or helper app: renaming it breaks installs. */
const KEEP = [
  String.raw`\[Orca: `,
  'lines outside the markers come from Orca',
  'started by Orca, the multi-agent IDE',
  'Get your task from Orca by running',
  'Orca Computer Use',
  'Orca Nerd Font',
  'X-Orca-',
  String.raw`Orca-\*\.ips`,
  // Path segments and folder names: join(root, 'Orca', …).
  "'Orca', ",
  // Patterns that already accept both names.
  String.raw`Orca(?: Mobile)?\|`
]

// Source text spells a newline `\\n`, whose `n` hides the word boundary. Paths, file names and owner/repo stay as written.
const START = String.raw`(?:\b|(?<=\\[nrt]))(?<![\\/])`
const END = String.raw`\b(?!\\\\|/[\w.]|\.[A-Za-z]|-[A-Z])`
const NAME = new RegExp(
  String.raw`(${KEEP.join('|')})|${START}([Aa])n Orca${END}|${START}Orca${END}`,
  'g'
)

/** @param {string} text */
export function brandText(text) {
  return text.replace(NAME, (match, kept, article) =>
    kept ? match : article ? `${article} ${APP_NAME}` : APP_NAME
  )
}

/** @param {string} file absolute path or bundler id */
export function isBrandedSource(file) {
  const path = relative(ROOT, file.split('?')[0]).replaceAll('\\', '/')
  return BRANDED_SOURCE.test(path) && !UNBRANDED_SOURCES.has(path.replace('.test.', '.'))
}

/**
 * @param {string} file
 * @param {string} code
 */
export function brandSource(file, code) {
  return isBrandedSource(file) ? brandText(code) : code
}

/** Runs before other transforms, on source text. Names never add or remove lines. */
export function quiboBrandingVitePlugin() {
  /** @type {import('vite').Plugin} */
  const plugin = {
    name: 'quibo-branding',
    enforce: 'pre',
    // Vite builds workers with their own plugin list.
    config(config) {
      const workerPlugins = config.worker?.plugins
      config.worker = {
        ...config.worker,
        plugins: () => [plugin, ...(workerPlugins?.() ?? [])]
      }
    },
    transform(code, id) {
      const branded = brandSource(id, code)
      return branded === code ? null : { code: branded, map: null }
    }
  }
  return plugin
}

/**
 * Adds the overlay to every process of the desktop build.
 * @param {import('electron-vite').UserConfig} config
 * @returns {import('electron-vite').UserConfig}
 */
export function withQuiboBranding(config) {
  const branded = { ...config }
  for (const name of /** @type {const} */ (['main', 'preload', 'renderer'])) {
    const section = config[name]
    branded[name] = { ...section, plugins: [quiboBrandingVitePlugin(), section?.plugins] }
  }
  return branded
}

export const quiboBrandingEsbuildPlugin = {
  name: 'quibo-branding',
  /** @param {import('esbuild').PluginBuild} build */
  setup(build) {
    build.onLoad({ filter: /[\\/]src[\\/](?:cli|shared)[\\/].*\.[cm]?[jt]sx?$/ }, async (args) => {
      if (!isBrandedSource(args.path)) {
        return null
      }
      const loader = /** @type {import('esbuild').Loader} */ (
        extname(args.path).replace(/^\.[cm]?/, '')
      )
      return { contents: brandText(await readFile(args.path, 'utf8')), loader }
    })
  }
}

/** Metro has no source hook of its own, so the phone app brands what Babel parses. */
export function quiboBrandingBabelPlugin() {
  return {
    name: 'quibo-branding',
    /**
     * @param {string} code
     * @param {{ sourceFileName?: string }} options
     * @param {(code: string, options: object) => unknown} parse
     */
    parserOverride: (code, options, parse) =>
      parse(brandSource(options.sourceFileName ?? '', code), options)
  }
}

/**
 * The CLI is emitted by the TypeScript compiler, which takes no plugins, so its output is branded instead.
 * @param {string} outDir
 */
export function brandEmittedCli(outDir) {
  for (const folder of ['cli', 'shared']) {
    const emitted = join(outDir, folder)
    for (const file of existsSync(emitted) ? globSync('**/*.js', { cwd: emitted }) : []) {
      const path = join(emitted, file)
      const code = readFileSync(path, 'utf8')
      const branded = brandSource(join(ROOT, 'src', folder, file.replace(/\.js$/, '.ts')), code)
      if (branded !== code) {
        writeFileSync(path, branded)
      }
    }
  }
}
