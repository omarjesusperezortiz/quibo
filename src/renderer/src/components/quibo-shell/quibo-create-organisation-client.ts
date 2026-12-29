import {
  QuiboCreatedOrganisationSchema,
  type QuiboCreatedOrganisation
} from '../../../../shared/quibo/create-organisation'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'
import {
  checkNewOrganisationName,
  saveOrganisation,
  type SaveOrganisationResult
} from './quibo-organisation-settings'

// Longer than this computer gives the engine to make it.
const TIMEOUT = { timeoutMs: 180_000 }

export type NewOrganisationResult =
  | { status: 'saved' }
  | Exclude<QuiboCreatedOrganisation, { status: 'created' }>
  /** Nothing was made. */
  | {
      status: 'refused'
      problem: NonNullable<Awaited<ReturnType<typeof checkNewOrganisationName>>>
    }
  /** It was made, but this computer did not keep how to reach it. */
  | {
      status: 'not-saved'
      engineUrl: string
      engineTokenFile: string
      result: Extract<SaveOrganisationResult, { ok: false }>
    }

/** Makes an organisation on this computer and connects Quibo to it. */
export async function createOrganisation(name: string): Promise<NewOrganisationResult> {
  const problem = await checkNewOrganisationName(name)
  if (problem) {
    return { status: 'refused', problem }
  }
  try {
    const made = QuiboCreatedOrganisationSchema.parse(
      await callRuntimeRpc<unknown>(
        { kind: 'local' },
        'quibo.createOrganisation',
        { name },
        TIMEOUT
      )
    )
    if (made.status !== 'created') {
      return made
    }
    const { engineUrl, engineTokenFile } = made
    const result = await saveOrganisation({ name, engineUrl, engineTokenFile })
    return result.ok
      ? { status: 'saved' }
      : { status: 'not-saved', engineUrl, engineTokenFile, result }
  } catch (error) {
    return { status: 'failed', error: error instanceof Error ? error.message : String(error) }
  }
}
