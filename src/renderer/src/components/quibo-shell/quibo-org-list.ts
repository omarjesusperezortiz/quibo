import type { QuiboOrgSummary } from '../../../../shared/quibo/control-room-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { listQuiboOrgsRpc } from './quibo-runtime-client'

// Lists orgs on the target, falling back to this computer when a remote host has no control room.
export async function listOrgsWithLocalFallback(
  target: RuntimeClientTarget
): Promise<{ controlTarget: RuntimeClientTarget; orgs: QuiboOrgSummary[] }> {
  try {
    return { controlTarget: target, orgs: await listQuiboOrgsRpc(target) }
  } catch (err) {
    if (target.kind !== 'environment') {
      throw err
    }
    const controlTarget: RuntimeClientTarget = { kind: 'local' }
    return { controlTarget, orgs: await listQuiboOrgsRpc(controlTarget) }
  }
}
