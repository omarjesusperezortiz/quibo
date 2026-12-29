import {
  QuiboCreatedOrganisationSchema,
  type QuiboCreatedOrganisation
} from '../../../../shared/quibo/create-organisation'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { hasRuntimeRpcErrorCode } from '../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'

// Longer than a computer gives its engine to make it.
const TIMEOUT = { timeoutMs: 180_000 }

export type NewOrganisationResult =
  | QuiboCreatedOrganisation
  /** Quibo on that computer cannot create organisations yet. */
  | { status: 'old-quibo' }

/** Makes an organisation on that computer, which also keeps how to reach it. */
export async function createOrganisation(
  target: RuntimeClientTarget,
  name: string
): Promise<NewOrganisationResult> {
  try {
    return QuiboCreatedOrganisationSchema.parse(
      await callRuntimeRpc<unknown>(target, 'quibo.createOrganisation', { name }, TIMEOUT)
    )
  } catch (error) {
    return hasRuntimeRpcErrorCode(error, 'method_not_found')
      ? { status: 'old-quibo' }
      : { status: 'failed', error: error instanceof Error ? error.message : String(error) }
  }
}
