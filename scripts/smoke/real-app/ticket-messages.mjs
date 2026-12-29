// Q-561: a ticket shows the newest message that an agent or a person wrote on it.
import { waitUntilReady } from '../../../config/scripts/quibo-cdp-smoke-ready.mjs'
import { callThisComputer, fail, openSection, pass, selectedOrg, skip } from './check-helpers.mjs'

const FACTORY_VIEW = '[data-testid="quibo-factory-view"]'
const DRAWER = '[data-testid="quibo-ticket-drawer"]'
// Each one is a call to the engine.
const MAX_TICKETS = 25

async function findTicketWithMessages(page, orgName) {
  const { tickets } = await callThisComputer(page, 'quibo.getOrgSnapshot', { orgName })
  const shown = tickets
    // Pipeline hides these until asked.
    .filter(({ status }) => status !== 'done' && status !== 'cancelled')
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_TICKETS)
  for (const { id } of shown) {
    const answer = await callThisComputer(page, 'quibo.getTicketComments', {
      orgName,
      ticketId: id
    })
    if (answer.status === 'ready' && answer.comments.length > 0) {
      return { id, newest: answer.comments.at(-1).at }
    }
  }
  return null
}

function openTicket(id) {
  const row = [...document.querySelectorAll('[data-pipeline-ticket]')].find((node) =>
    node.dataset.pipelineTicket.includes(id)
  )
  row?.click()
  return Boolean(row)
}

function readNewestMessage({ drawer, newest }) {
  const section = document.querySelector(`${drawer} [data-ticket-section="messages"]`)
  if (!section) {
    return 'the ticket shows no Messages'
  }
  const time = section.querySelector('time')
  if (!time) {
    return `Messages shows “${section.querySelector('p')?.textContent ?? 'nothing'}”`
  }
  return Date.parse(time.dateTime) < Date.parse(newest) ? 'the newest message is missing' : null
}

export async function checkTicketMessages({ page, timeoutMs }) {
  const org = await selectedOrg(page)
  if (!org) {
    return skip('no organisation of this computer is selected')
  }
  const ticket = await findTicketWithMessages(page, org.name)
  if (!ticket) {
    return skip(`no open ticket of ${org.name} has a message`)
  }
  const pending =
    (await openSection(page, 'factory', FACTORY_VIEW, timeoutMs)) ??
    (await waitUntilReady(
      async () => ((await page.evaluate(openTicket, ticket.id)) ? null : 'its row is not listed'),
      timeoutMs
    ))
  if (pending) {
    return fail(pending)
  }
  const wrong = await waitUntilReady(
    () => page.evaluate(readNewestMessage, { drawer: DRAWER, newest: ticket.newest }),
    timeoutMs
  )
  // Going to the section again closes the ticket.
  await openSection(page, 'factory', FACTORY_VIEW, timeoutMs)
  return wrong ? fail(wrong) : pass('the newest message is on its ticket')
}
