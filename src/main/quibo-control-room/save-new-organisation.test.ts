import { expect, it } from 'vitest'
import { createAndSaveOrganisation, type OrganisationList } from './save-new-organisation'

const made = {
  status: 'created',
  engineUrl: 'http://127.0.0.1:7750',
  engineTokenFile: '/home/a/.token'
} as const
const listOf = (organisations: string, writes: string[], ok = true): OrganisationList => ({
  read: () => ({ organisations, engineUrl: '' }),
  write: (value) => {
    writes.push(value)
    return ok
  }
})
const other = JSON.stringify([{ name: 'Acme', engineUrl: 'http://127.0.0.1:7742' }])

it('keeps a new organisation beside the others', async () => {
  const writes: string[] = []
  const answer = await createAndSaveOrganisation(
    { name: 'Olive' },
    listOf(other, writes),
    async () => made
  )
  expect(answer).toEqual({ status: 'saved' })
  expect(JSON.parse(writes[0])).toEqual([
    ...JSON.parse(other),
    { name: 'Olive', engineUrl: made.engineUrl, engineTokenFile: made.engineTokenFile }
  ])
})

it('makes nothing when it could not be kept, and says where it is when keeping it fails', async () => {
  let asked = 0
  const create = async () => {
    asked++
    return made
  }
  expect(await createAndSaveOrganisation({ name: 'acme' }, listOf(other, []), create)).toEqual({
    status: 'refused',
    problem: 'name-taken'
  })
  expect(await createAndSaveOrganisation({ name: 'Olive' }, null, create)).toEqual({
    status: 'refused',
    problem: 'unavailable'
  })
  expect(asked).toBe(0)
  expect(
    await createAndSaveOrganisation({ name: 'Olive' }, listOf(other, [], false), create)
  ).toEqual(made)
})
