import {
  QuiboCloudProjectParams,
  QuiboCloudRunParams,
  QuiboCloudSessionIdParams,
  QuiboLaunchCloudSessionParams,
  QuiboMessageCloudSessionParams
} from '../../../../../shared/rpc-contract/quibo/cloud-session-params'
import {
  launchQuiboCloudSession,
  messageQuiboCloudSession,
  relaunchQuiboCloudSession
} from '../../../../quibo-control-room/cloud-sessions/cloud-session-launch'
import {
  getQuiboCloudRun,
  listQuiboCloudSessions
} from '../../../../quibo-control-room/cloud-sessions/cloud-session-service'
import {
  getCloudStatusSetup,
  proposeCloudStatusSetup
} from '../../../../quibo-control-room/cloud-sessions/cloud-status-setup'
import { defineMethod } from '../../core'

export const QUIBO_CLOUD_SESSION_METHODS = [
  defineMethod({
    name: 'quibo.listCloudSessions',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async () => listQuiboCloudSessions()
  }),
  defineMethod({
    name: 'quibo.getCloudRun',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboCloudRunParams,
    handler: async ({ runId }) => getQuiboCloudRun(runId)
  }),
  defineMethod({
    name: 'quibo.launchCloudSession',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboLaunchCloudSessionParams,
    handler: async (params, { runtime }) => launchQuiboCloudSession(params, runtime)
  }),
  defineMethod({
    name: 'quibo.relaunchCloudSession',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboCloudSessionIdParams,
    handler: async ({ id }, { runtime }) => relaunchQuiboCloudSession(id, runtime)
  }),
  defineMethod({
    name: 'quibo.messageCloudSession',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboMessageCloudSessionParams,
    handler: async (params, { runtime }) => messageQuiboCloudSession(params, runtime)
  }),
  defineMethod({
    name: 'quibo.getCloudStatusSetup',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboCloudProjectParams,
    handler: async ({ projectPath }, { runtime }) => getCloudStatusSetup(projectPath, runtime)
  }),
  defineMethod({
    name: 'quibo.proposeCloudStatusSetup',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboCloudProjectParams,
    handler: async ({ projectPath }, { runtime }) => proposeCloudStatusSetup(projectPath, runtime)
  })
]
