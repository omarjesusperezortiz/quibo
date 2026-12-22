import de from '../../renderer/src/i18n/quibo/de.json'
import en from '../../renderer/src/i18n/quibo/en.json'
import es from '../../renderer/src/i18n/quibo/es.json'
import fr from '../../renderer/src/i18n/quibo/fr.json'
import ja from '../../renderer/src/i18n/quibo/ja.json'
import ko from '../../renderer/src/i18n/quibo/ko.json'
import pt from '../../renderer/src/i18n/quibo/pt.json'
import ru from '../../renderer/src/i18n/quibo/ru.json'
import tr from '../../renderer/src/i18n/quibo/tr.json'
import zh from '../../renderer/src/i18n/quibo/zh.json'
import zhHant from '../../renderer/src/i18n/quibo/zh-Hant.json'
import { isCatalogObject } from './i18n-catalog-object'
import type { SupportedUiLocale } from './ui-locale'

type Catalog = Record<string, unknown>

export const QUIBO_CATALOGS: Record<SupportedUiLocale, Catalog> = {
  de,
  en,
  es,
  fr,
  ja,
  ko,
  pt,
  ru,
  tr,
  zh,
  'zh-Hant': zhHant
}

const isBuiltInLocale = (locale: string): locale is SupportedUiLocale =>
  Object.hasOwn(QUIBO_CATALOGS, locale)

function mergeCatalogs(orca: Catalog, quibo: Catalog): Catalog {
  const merged = { ...orca }
  for (const [key, value] of Object.entries(quibo)) {
    const existing = merged[key]
    merged[key] =
      isCatalogObject(existing) && isCatalogObject(value) ? mergeCatalogs(existing, value) : value
  }
  return merged
}

/** Adds Quibo's own strings to an Orca catalog; verify:localization-catalogs keeps the two disjoint. */
export function withQuiboCatalog(locale: string, orcaCatalog: Catalog): Catalog {
  const quibo = isBuiltInLocale(locale) ? QUIBO_CATALOGS[locale] : {}
  return mergeCatalogs(orcaCatalog, quibo)
}
