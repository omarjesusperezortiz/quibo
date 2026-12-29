import {
  QuiboGetAgentSessionsParams,
  QuiboGetTicketAnswersParams,
  QuiboGetPullRequestPreviewsParams,
  QuiboGetTicketChangesParams,
  QuiboGetTicketDiagramsParams,
  QuiboGetTicketDocumentsParams,
  QuiboGetTicketFilePatchParams,
  QuiboGetTicketSpecParams,
  QuiboMakeTicketDiagramsParams,
  QuiboPostTicketDiagramsParams
} from '../../../../../shared/rpc-contract/quibo/control-room-params'
import {
  getQuiboTicketChanges,
  getQuiboTicketDiagrams,
  getQuiboTicketFilePatch,
  makeQuiboTicketDiagrams,
  postQuiboTicketDiagrams
} from '../../../../quibo-control-room/ticket-changes/ticket-changes-service'
import { getQuiboTicketDocuments } from '../../../../quibo-control-room/ticket-changes/read-ticket-documents'
import { getQuiboTicketSpec } from '../../../../quibo-control-room/ticket-changes/read-ticket-spec'
import { getQuiboPullRequestPreviews } from '../../../../quibo-control-room/pull-request-previews'
import { getQuiboAgentSessions } from '../../../../quibo-control-room/agent-sessions'
import { getQuiboTicketAnswers } from '../../../../quibo-control-room/ticket-answers'
import { defineMethod } from '../../core'

/** What an agent wrote for a ticket: its documents, its change and the diagrams of it. */
export const QUIBO_TICKET_CHANGE_METHODS = [
  defineMethod({
    name: 'quibo.getAgentSessions',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboGetAgentSessionsParams,
    handler: async (params) => getQuiboAgentSessions(params)
  }),
  defineMethod({
    name: 'quibo.getTicketAnswers',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboGetTicketAnswersParams,
    handler: async (params) => getQuiboTicketAnswers(params)
  }),
  defineMethod({
    name: 'quibo.getPullRequestPreviews',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboGetPullRequestPreviewsParams,
    handler: async (params) => getQuiboPullRequestPreviews(params)
  }),
  defineMethod({
    name: 'quibo.getTicketChanges',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboGetTicketChangesParams,
    handler: async (params, { runtime }) => getQuiboTicketChanges(params, runtime)
  }),
  defineMethod({
    name: 'quibo.getTicketDocuments',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboGetTicketDocumentsParams,
    handler: async (params) => getQuiboTicketDocuments(params)
  }),
  defineMethod({
    name: 'quibo.getTicketFilePatch',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboGetTicketFilePatchParams,
    handler: async (params, { runtime }) => getQuiboTicketFilePatch(params, runtime)
  }),
  defineMethod({
    name: 'quibo.getTicketSpec',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboGetTicketSpecParams,
    handler: async (params, { runtime }) => getQuiboTicketSpec(params, runtime)
  }),
  defineMethod({
    name: 'quibo.getTicketDiagrams',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboGetTicketDiagramsParams,
    handler: async (params) => getQuiboTicketDiagrams(params)
  }),
  defineMethod({
    name: 'quibo.makeTicketDiagrams',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboMakeTicketDiagramsParams,
    handler: async (params, { runtime }) => makeQuiboTicketDiagrams(params, runtime)
  }),
  defineMethod({
    name: 'quibo.postTicketDiagrams',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboPostTicketDiagramsParams,
    handler: async (params) => postQuiboTicketDiagrams(params)
  })
]
