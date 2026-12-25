import {
  CloudStatusSetupSchema,
  type CloudStatusSetup
} from '../../../../shared/quibo/cloud-status/cloud-status-setup'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { hasRuntimeRpcErrorCode } from '../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import type { QuiboLaunchCloudSessionArgs } from '../../../../shared/rpc-contract/quibo/cloud-session-params'
import type { Translate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '../../runtime/rpc/calls/runtime-rpc-call'

const READ_TIMEOUT = { timeoutMs: 20_000 }
/** Claude has a minute to answer on the computer itself. */
const CLAUDE_TIMEOUT = { timeoutMs: 90_000 }

export async function getCloudStatusSetupRpc(
  target: RuntimeClientTarget,
  projectPath: string
): Promise<CloudStatusSetup> {
  try {
    return CloudStatusSetupSchema.parse(
      await callRuntimeRpc<unknown>(
        target,
        'quibo.getCloudStatusSetup',
        { projectPath },
        READ_TIMEOUT
      )
    )
  } catch {
    return { status: 'unavailable' }
  }
}

export async function proposeCloudStatusSetupRpc(
  target: RuntimeClientTarget,
  projectPath: string
): Promise<CloudStatusSetup> {
  return CloudStatusSetupSchema.parse(
    await callRuntimeRpc<unknown>(
      target,
      'quibo.proposeCloudStatusSetup',
      { projectPath },
      CLAUDE_TIMEOUT
    )
  )
}

export async function launchCloudSessionRpc(
  target: RuntimeClientTarget,
  args: QuiboLaunchCloudSessionArgs
): Promise<void> {
  await callRuntimeRpc<unknown>(target, 'quibo.launchCloudSession', args, CLAUDE_TIMEOUT)
}

export async function relaunchCloudSessionRpc(
  target: RuntimeClientTarget,
  id: string
): Promise<void> {
  await callRuntimeRpc<unknown>(target, 'quibo.relaunchCloudSession', { id }, CLAUDE_TIMEOUT)
}

export async function messageCloudSessionRpc(
  target: RuntimeClientTarget,
  id: string,
  message: string
): Promise<void> {
  await callRuntimeRpc<unknown>(
    target,
    'quibo.messageCloudSession',
    { id, message },
    CLAUDE_TIMEOUT
  )
}

export function cloudSessionProblem(error: unknown, t: Translate): string {
  if (hasRuntimeRpcErrorCode(error, 'method_not_found')) {
    return t('quibo.shell.cloud.needsUpdate', 'That computer needs a newer version of Quibo.')
  }
  return error instanceof Error && error.message
    ? error.message
    : t('quibo.shell.cloud.failedToAsk', 'Claude cloud could not be asked.')
}
