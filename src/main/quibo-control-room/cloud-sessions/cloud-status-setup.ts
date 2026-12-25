import { z } from 'zod'
import type { CloudStatusSetup } from '../../../shared/quibo/cloud-status/cloud-status-setup'
import {
  CLAUDE_SETTINGS_PATH,
  CLOUD_STATUS_BRANCH,
  CLOUD_STATUS_SCRIPT_PATH
} from '../../../shared/quibo/cloud-status/cloud-status-paths'
import {
  CLOUD_STATUS_SCRIPT,
  withCloudStatusHooks
} from '../../../shared/quibo/cloud-status/cloud-status-reporter'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import { ghExecFileAsync } from '../../git/command-runner/hosted-cli/gh-exec-file'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { queryGitHub } from './cloud-session-github'
import { cloudProjectAt, cloudRepositoryAt } from './cloud-session-launch'
import { CloudSessionProblem } from './cloud-terminal'

const SETUP_BRANCH = 'quibo/cloud-status'

const StateReplySchema = lazyZodSchema(() =>
  z.object({
    data: z.object({
      viewer: z.object({ login: z.string() }),
      repository: z.object({
        id: z.string(),
        nameWithOwner: z.string(),
        isPrivate: z.boolean(),
        owner: z.object({ login: z.string() }),
        defaultBranchRef: z
          .object({ name: z.string(), target: z.object({ oid: z.string() }) })
          .nullable(),
        script: z.object({ oid: z.string() }).nullable(),
        settings: z.object({ text: z.string().nullable() }).nullable(),
        pullRequests: z.object({ nodes: z.array(z.object({ url: z.string() })) }),
        setupBranch: z.object({ id: z.string() }).nullable()
      })
    })
  })
)

async function readState(repo: string) {
  const [owner, name] = repo.split('/')
  const { data } = await queryGitHub(
    StateReplySchema,
    `query($owner: String!, $name: String!, $branch: String!) {
      viewer { login }
      repository(owner: $owner, name: $name) {
        id nameWithOwner isPrivate owner { login }
        defaultBranchRef { name target { oid } }
        script: object(expression: "HEAD:${CLOUD_STATUS_SCRIPT_PATH}") { oid }
        settings: object(expression: "HEAD:${CLAUDE_SETTINGS_PATH}") { ... on Blob { text } }
        pullRequests(headRefName: $branch, states: OPEN, first: 1) { nodes { url } }
        setupBranch: ref(qualifiedName: "refs/heads/${SETUP_BRANCH}") { id }
      }
    }`,
    { owner, name, branch: SETUP_BRANCH }
  )
  return data
}

function setupOf({ viewer, repository }: Awaited<ReturnType<typeof readState>>): CloudStatusSetup {
  if (repository.script) {
    return { status: 'installed' }
  }
  if (viewer.login !== repository.owner.login) {
    return { status: 'not-own' }
  }
  const open = repository.pullRequests.nodes[0]
  return open
    ? { status: 'proposed', pullRequestUrl: open.url }
    : { status: 'missing', repo: repository.nameWithOwner, isPrivate: repository.isPrivate }
}

const repositoryOf = async (projectPath: string, runtime: OrcaRuntimeService): Promise<string> =>
  cloudRepositoryAt((await cloudProjectAt(runtime, projectPath)).path)

export async function getCloudStatusSetup(
  projectPath: string,
  runtime: OrcaRuntimeService
): Promise<CloudStatusSetup> {
  return repositoryOf(projectPath, runtime)
    .then(readState)
    .then(setupOf, () => ({ status: 'unavailable' }))
}

async function mutate(query: string, input: object): Promise<unknown> {
  const { stdout } = await ghExecFileAsync(['api', 'graphql', '--input', '-'], {
    host: 'github.com',
    idempotent: false,
    timeout: 20_000,
    stdin: JSON.stringify({ query, variables: { input } })
  })
  return JSON.parse(stdout)
}

const base64 = (text: string): string => Buffer.from(text, 'utf8').toString('base64')

const DESCRIPTION = `Claude cloud sessions of this repository will tell Quibo what they are doing.

- \`${CLOUD_STATUS_SCRIPT_PATH}\` runs only inside Claude cloud sessions.
- It writes one small file per session to the \`${CLOUD_STATUS_BRANCH}\` branch: the event, the tool's name and the start of the command, with secrets taken out. Never prompts, answers or file contents.
- Whoever can read this repository can read that branch.

To stop it, remove the script and its hooks from \`${CLAUDE_SETTINGS_PATH}\`, and delete the branch.`

/** Opens a pull request that adds the hooks; nothing reports before a person merges it. */
export async function proposeCloudStatusSetup(
  projectPath: string,
  runtime: OrcaRuntimeService
): Promise<CloudStatusSetup> {
  const repo = await repositoryOf(projectPath, runtime)
  const state = await readState(repo)
  const now = setupOf(state)
  if (now.status !== 'missing') {
    return now
  }
  const { id, defaultBranchRef, settings, setupBranch } = state.repository
  if (!defaultBranchRef) {
    throw new CloudSessionProblem('This repository has no commits yet.')
  }
  let merged: string
  try {
    merged = withCloudStatusHooks(settings?.text ?? null)
  } catch {
    throw new CloudSessionProblem(`Quibo cannot read this repository's ${CLAUDE_SETTINGS_PATH}.`)
  }
  const head = defaultBranchRef.target.oid
  // A closed proposal leaves its branch behind.
  await (setupBranch
    ? mutate(
        'mutation($input: UpdateRefInput!) { updateRef(input: $input) { clientMutationId } }',
        {
          refId: setupBranch.id,
          oid: head,
          force: true
        }
      )
    : mutate(
        'mutation($input: CreateRefInput!) { createRef(input: $input) { clientMutationId } }',
        {
          repositoryId: id,
          name: `refs/heads/${SETUP_BRANCH}`,
          oid: head
        }
      ))
  const title = 'Show Claude cloud sessions in Quibo'
  await mutate(
    'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { clientMutationId } }',
    {
      branch: { repositoryNameWithOwner: repo, branchName: SETUP_BRANCH },
      expectedHeadOid: head,
      message: { headline: title },
      fileChanges: {
        additions: [
          { path: CLOUD_STATUS_SCRIPT_PATH, contents: base64(CLOUD_STATUS_SCRIPT) },
          { path: CLAUDE_SETTINGS_PATH, contents: base64(merged) }
        ]
      }
    }
  )
  await mutate(
    'mutation($input: CreatePullRequestInput!) { createPullRequest(input: $input) { clientMutationId } }',
    {
      repositoryId: id,
      baseRefName: defaultBranchRef.name,
      headRefName: SETUP_BRANCH,
      title,
      body: DESCRIPTION
    }
  )
  return setupOf(await readState(repo))
}
