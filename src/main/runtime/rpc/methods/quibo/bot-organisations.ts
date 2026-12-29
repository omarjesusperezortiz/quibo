import { QuiboSetBotOrganisationsParams } from '../../../../../shared/rpc-contract/quibo/bot-organisation-params'
import {
  getQuiboBotOrganisations,
  setQuiboBotOrganisations
} from '../../../../quibo-control-room/bot-organisations'
import { defineMethod } from '../../core'

/** Which organisation each bot of this computer is in. */
export const QUIBO_BOT_ORGANISATION_METHODS = [
  defineMethod({
    name: 'quibo.getBotOrganisations',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async () => getQuiboBotOrganisations()
  }),
  defineMethod({
    name: 'quibo.setBotOrganisations',
    permission: 'workspace',
    share: 'not-shared',
    params: QuiboSetBotOrganisationsParams,
    handler: async (args) => setQuiboBotOrganisations(args)
  })
]
