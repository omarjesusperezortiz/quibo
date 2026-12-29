import {
  QuiboGetMergeStateParams,
  QuiboMergePullRequestParams
} from '../../../../../shared/rpc-contract/quibo/merge-params'
import {
  getQuiboMergeState,
  mergeQuiboPullRequest
} from '../../../../quibo-control-room/merge-pull-request'
import { isPersonRpcCaller } from '../../callers/rpc-caller-identity'
import { defineMethod, InvalidArgumentError } from '../../core'

export const QUIBO_MERGE_METHODS = [
  defineMethod({
    name: 'quibo.getMergeState',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboGetMergeStateParams,
    handler: async (params) => getQuiboMergeState(params)
  }),
  defineMethod({
    name: 'quibo.mergePullRequest',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboMergePullRequestParams,
    handler: async (params, context) => {
      // An agent's command line reaches this too, and no agent may approve its own work.
      if (!isPersonRpcCaller(context)) {
        throw new InvalidArgumentError('Only a person can merge from Quibo.')
      }
      return mergeQuiboPullRequest(params)
    }
  })
]
