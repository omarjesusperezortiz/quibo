import { z } from 'zod'
import {
  CLOUD_STATUS_BRANCH,
  CLOUD_STATUS_SCRIPT_PATH
} from '../../../shared/quibo/cloud-status/cloud-status-paths'
import {
  CloudStatusFileSchema,
  cloudStatusFile
} from '../../../shared/quibo/cloud-status/cloud-status-reporter'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import { queryGitHub } from './cloud-session-github'

export type CloudStatusFile = z.infer<typeof CloudStatusFileSchema>
export type RepositoryCloudStatus = {
  /** The default branch has the hooks. */
  installed: boolean
  files: Map<string, CloudStatusFile>
}

const ReplySchema = lazyZodSchema(() =>
  z.object({
    data: z.object({
      repository: z.record(
        z.string(),
        z.object({ oid: z.string().optional(), text: z.string().nullish() }).nullable()
      )
    })
  })
)

function parseFile(text: string | null | undefined): CloudStatusFile | null {
  try {
    return CloudStatusFileSchema.parse(JSON.parse(text ?? ''))
  } catch {
    return null
  }
}

/** What the sessions of one repository reported. Throws when GitHub cannot be read. */
export async function readRepositoryCloudStatus(
  repo: string,
  ids: readonly string[]
): Promise<RepositoryCloudStatus> {
  const [owner, name] = repo.split('/')
  // Checked ids only, so nothing from a file on disk can change the query.
  const files = ids
    .map(
      (id, i) =>
        `s${i}: object(expression: "${CLOUD_STATUS_BRANCH}:${cloudStatusFile(id)}") { ... on Blob { text } }`
    )
    .join('\n')
  const { data } = await queryGitHub(
    ReplySchema,
    `query($owner: String!, $name: String!) {
      repository(owner: $owner, name: $name) {
        script: object(expression: "HEAD:${CLOUD_STATUS_SCRIPT_PATH}") { oid }
        ${files}
      }
    }`,
    { owner, name }
  )
  return {
    installed: Boolean(data.repository.script),
    files: new Map(
      ids.flatMap((id, i) => {
        const file = parseFile(data.repository[`s${i}`]?.text)
        return file ? [[id, file] as const] : []
      })
    )
  }
}
