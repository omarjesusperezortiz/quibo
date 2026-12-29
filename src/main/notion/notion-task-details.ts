import type { NotionTaskDetailId, NotionTaskDetails } from '../../shared/notion/notion-tasks'
import { isNotionObjectId } from '../../shared/notion/notion-task-source'
import type { NotionPage } from './tasks'

/** A board names its own properties, so each detail is found by the usual names, in English or Spanish. */
const NAMES: Record<NotionTaskDetailId, RegExp> = {
  type: /^(task |issue )?type$|^tipo$/,
  epic: /^epics?$|^epicas?$/,
  sprint: /^sprints?$/,
  due: /^(due|due date|deadline|fecha limite|vencimiento)$/,
  points: /^(story )?points?$|^estimate$|^puntos$|^estimacion$/
}
const DETAIL_IDS: readonly NotionTaskDetailId[] = ['type', 'epic', 'sprint', 'due', 'points']

const plainName = (name: string): string =>
  name
    .normalize('NFD')
    .replaceAll(/[^\p{L}\p{N} ]/gu, '')
    .trim()
    .toLowerCase()

function detailProperties(page: NotionPage) {
  const properties = Object.entries(page.properties ?? {})
  return DETAIL_IDS.flatMap((id) => {
    const found = properties.find(([name]) => NAMES[id].test(plainName(name)))
    return found ? [{ id, property: found[1] }] : []
  })
}

const relatedIds = (relation: { id?: unknown }[] | undefined): string[] =>
  (relation ?? []).flatMap(({ id }) => (typeof id === 'string' && isNotionObjectId(id) ? id : []))

/** The pages whose titles the details need. */
export const detailPageIds = (page: NotionPage): string[] =>
  detailProperties(page).flatMap(({ property }) => relatedIds(property.relation))

const names = (values: ({ name?: unknown } | null | undefined)[]): string[] =>
  values.flatMap((value) => (typeof value?.name === 'string' && value.name ? value.name : []))

/** Only the details this board has a property for; null is an empty one. */
export function readTaskDetails(
  page: NotionPage,
  relationNames: ReadonlyMap<string, string>
): NotionTaskDetails {
  return Object.fromEntries(
    detailProperties(page).map(({ id, property }) => {
      const texts = [
        ...names([property.select, property.status, ...(property.multi_select ?? [])]),
        ...relatedIds(property.relation).flatMap((pageId) => relationNames.get(pageId) ?? []),
        ...(typeof property.number === 'number' ? [String(property.number)] : []),
        ...(typeof property.date?.start === 'string' ? [property.date.start] : [])
      ]
      return [id, texts.join(', ') || null]
    })
  )
}
