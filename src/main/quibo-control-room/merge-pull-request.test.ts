import { expect, it } from 'vitest'
import { mergeStateOf } from './merge-pull-request'

type Repository = Parameters<typeof mergeStateOf>[0]

const repository = (
  pull: Partial<Repository['pullRequest']>,
  more: Partial<Repository> = {}
): Repository => ({
  viewerPermission: 'WRITE',
  viewerDefaultMergeMethod: 'SQUASH',
  mergeCommitAllowed: true,
  squashMergeAllowed: true,
  rebaseMergeAllowed: false,
  autoMergeAllowed: true,
  pullRequest: {
    id: 'PR_1',
    number: 1,
    title: 'A change',
    state: 'OPEN',
    isDraft: false,
    baseRefName: 'main',
    headRefOid: 'a'.repeat(40),
    mergeable: 'MERGEABLE',
    mergeStateStatus: 'CLEAN',
    reviewDecision: null,
    autoMergeRequest: null,
    commits: { nodes: [{ commit: { statusCheckRollup: { state: 'SUCCESS' } } }] },
    ...pull
  },
  ...more
})

it.each([
  ['clean', repository({}), { now: 'yes', canWait: false, methods: ['squash', 'merge'] }],
  ['a check runs', repository({ mergeStateStatus: 'UNSTABLE' }), { now: 'warns', canWait: false }],
  ['held by a rule', repository({ mergeStateStatus: 'BLOCKED' }), { now: 'no', canWait: true }],
  [
    'no auto-merge',
    repository({ mergeStateStatus: 'BLOCKED' }, { autoMergeAllowed: false }),
    { now: 'no', canWait: false }
  ],
  ['not known yet', repository({ mergeStateStatus: 'UNKNOWN' }), { now: 'no', canWait: false }],
  ['a draft', repository({ isDraft: true }), { state: 'draft', now: 'no', canWait: false }],
  ['merged', repository({ state: 'MERGED' }), { state: 'merged', now: 'no' }],
  ['a reader', repository({}, { viewerPermission: 'READ' }), { mayMerge: false }]
])('says what can be done: %s', (_name, given, wanted) => {
  expect(mergeStateOf(given)).toMatchObject(wanted)
})
