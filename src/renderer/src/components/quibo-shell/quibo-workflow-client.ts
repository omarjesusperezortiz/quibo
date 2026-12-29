import {
  QuiboWorkflowChangeSchema,
  type QuiboWorkflowChange
} from '../../../../shared/quibo/org-workflows'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { hasRuntimeRpcErrorCode } from '../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import type {
  QuiboSaveWorkflowArgs,
  QuiboSetWorkflowOptionsArgs
} from '../../../../shared/rpc-contract/quibo/workflow-params'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'

// It reads the workflow and then saves it.
const TIMEOUT = { timeoutMs: 20_000 }

async function changeRpc(
  target: RuntimeClientTarget,
  method: 'quibo.saveWorkflow' | 'quibo.setWorkflowOptions',
  args: QuiboSaveWorkflowArgs | QuiboSetWorkflowOptionsArgs
): Promise<QuiboWorkflowChange> {
  try {
    return QuiboWorkflowChangeSchema.parse(
      await callRuntimeRpc<unknown>(target, method, args, TIMEOUT)
    )
  } catch (error) {
    return hasRuntimeRpcErrorCode(error, 'method_not_found')
      ? { status: 'needs-update', part: 'computer' }
      : { status: 'unavailable', error: '' }
  }
}

export const saveQuiboWorkflowRpc = (
  target: RuntimeClientTarget,
  args: QuiboSaveWorkflowArgs
): Promise<QuiboWorkflowChange> => changeRpc(target, 'quibo.saveWorkflow', args)

export const setQuiboWorkflowOptionsRpc = (
  target: RuntimeClientTarget,
  args: QuiboSetWorkflowOptionsArgs
): Promise<QuiboWorkflowChange> => changeRpc(target, 'quibo.setWorkflowOptions', args)
