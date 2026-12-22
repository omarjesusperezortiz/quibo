import { existsSync, readFileSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { syncLocalePluralForms } from '../../locale-catalog/locale-plural-forms.mjs'
import { LOCALIZATION_SURFACES } from './localization-surfaces.mjs'

const QUIBO_CATALOG_DIR = path.join('src', 'renderer', 'src', 'i18n', 'quibo')

function quiboCatalogPath(root, locale) {
  return path.join(root, QUIBO_CATALOG_DIR, `${locale}.json`)
}

export function mergeDisjointCatalogs(orca, quibo, prefix = '') {
  const merged = { ...orca }
  for (const [name, value] of Object.entries(quibo)) {
    const key = prefix ? `${prefix}.${name}` : name
    if (!Object.hasOwn(orca, name)) {
      merged[name] = value
    } else if (typeof orca[name] === 'object' && typeof value === 'object') {
      merged[name] = mergeDisjointCatalogs(orca[name], value, key)
    } else {
      throw new Error(`${key} is in both Orca's and Quibo's catalog; keep it in exactly one.`)
    }
  }
  return merged
}

/** The strings a locale renders: Orca's catalog plus Quibo's own (none in fixture roots). */
export function withQuiboCatalog(root, locale, orcaCatalog) {
  const file = quiboCatalogPath(root, locale)
  return existsSync(file)
    ? mergeDisjointCatalogs(orcaCatalog, JSON.parse(readFileSync(file, 'utf8')))
    : orcaCatalog
}

/** Quibo's own strings for a surface; undefined when `readCatalogFile` rejects the file. */
export async function readQuiboCatalog(root, surface, locale, readCatalogFile) {
  const file = quiboCatalogPath(root, locale)
  return surface === LOCALIZATION_SURFACES.desktop && existsSync(file) ? readCatalogFile(file) : {}
}

/** syncLocalePluralForms for Orca's then Quibo's file of one locale, returning them merged. */
export async function syncPlurals(orcaPath, orcaCatalog, quiboCatalog, fix) {
  const orca = await syncLocalePluralForms(orcaPath, orcaCatalog, fix)
  const quiboPath = path.join(path.dirname(orcaPath), '..', 'quibo', path.basename(orcaPath))
  const quibo = await syncLocalePluralForms(quiboPath, quiboCatalog, fix)
  return orca.ok && quibo.ok
    ? { ok: true, catalog: mergeDisjointCatalogs(orca.catalog, quibo.catalog) }
    : { ok: false }
}

// Upstream's keys arrive with its en.json, so a desktop key missing from both catalogs is Quibo's.
export async function writeMissingEnglish(root, surface, orcaCatalog, quiboCatalog, addMissing) {
  const desktop = surface === LOCALIZATION_SURFACES.desktop
  const catalog = desktop ? quiboCatalog : orcaCatalog
  const file = desktop
    ? quiboCatalogPath(root, 'en')
    : path.join(root, surface.localesDir, 'en.json')
  const added = addMissing(catalog)
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8')
  const label = path.relative(root, file).split(path.sep).join('/')
  console.log(`Added ${added} missing localization key(s) to ${label}.`)
  return mergeDisjointCatalogs(orcaCatalog, quiboCatalog)
}
