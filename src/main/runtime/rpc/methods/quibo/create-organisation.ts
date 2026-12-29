import { QuiboCreateOrganisationParams } from '../../../../../shared/rpc-contract/quibo/create-organisation-params'
import { createQuiboOrganisation } from '../../../../quibo-control-room/create-organisation'
import { defineMethod } from '../../core'

export const QUIBO_CREATE_ORGANISATION_METHODS = [
  defineMethod({
    name: 'quibo.createOrganisation',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboCreateOrganisationParams,
    handler: async (args) => createQuiboOrganisation(args)
  })
]
