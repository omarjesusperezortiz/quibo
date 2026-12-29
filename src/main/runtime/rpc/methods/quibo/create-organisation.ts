import { QuiboCreateOrganisationParams } from '../../../../../shared/rpc-contract/quibo/create-organisation-params'
import {
  createAndSaveOrganisation,
  savedOrganisations
} from '../../../../quibo-control-room/save-new-organisation'
import { isPersonRpcCaller } from '../../callers/rpc-caller-identity'
import { defineMethod, InvalidArgumentError } from '../../core'

export const QUIBO_CREATE_ORGANISATION_METHODS = [
  defineMethod({
    name: 'quibo.createOrganisation',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboCreateOrganisationParams,
    handler: async (args, context) => {
      if (!isPersonRpcCaller(context)) {
        throw new InvalidArgumentError('Only a person can create an organisation.')
      }
      return createAndSaveOrganisation(args, await savedOrganisations())
    }
  })
]
