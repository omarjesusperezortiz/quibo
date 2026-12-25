import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import type { QuiboLaunchCloudSessionArgs } from '../../../shared/rpc-contract/quibo/cloud-session-params'
import { getOwnerRepoForRemote } from '../../github/repositories/github-repository-identity'
import { listConfiguredOrgs } from '../org-registry'
import {
  readCloudSessionPrompt,
  readCloudSessionRecord,
  registerCloudSession,
  saveCloudSessionPrompt,
  type CloudSessionRecord
} from './cloud-session-store'
import { readRepositoryCloudStatus } from './cloud-status-github'
import {
  cloudArgument,
  CloudSessionProblem,
  readCloudLaunch,
  readCloudMessage,
  runClaudeCloudCommand
} from './cloud-terminal'

type Workspace = Awaited<ReturnType<OrcaRuntimeService['resolveTerminalWorkspaceLaunchScope']>>

export async function cloudProjectAt(
  runtime: OrcaRuntimeService,
  projectPath: string
): Promise<Workspace> {
  const workspace = await runtime
    .resolveTerminalWorkspaceLaunchScope(`path:${projectPath}`)
    .catch(() => null)
  if (!workspace) {
    throw new CloudSessionProblem(`Add ${projectPath} to Quibo as a project first.`)
  }
  if (workspace.connectionId) {
    throw new CloudSessionProblem('Claude cloud sessions start from a project on this computer.')
  }
  return workspace
}

/** The `owner/name` a session of this project works on. */
export async function cloudRepositoryAt(path: string): Promise<string> {
  const origin = await getOwnerRepoForRemote(path, 'origin')
  if (!origin) {
    throw new CloudSessionProblem('Claude cloud needs a project whose origin is on GitHub.')
  }
  return `${origin.owner}/${origin.repo}`
}

async function orgServedOn(port: number): Promise<string | undefined> {
  const orgs = await listConfiguredOrgs().catch(() => [])
  const served = orgs.filter(
    ({ engineUrl }) => URL.canParse(engineUrl) && new URL(engineUrl).port === String(port)
  )
  return served.length === 1 ? served[0].name : undefined
}

/** Starts a session from the branch the project has on GitHub, and records it. */
export async function launchQuiboCloudSession(
  args: QuiboLaunchCloudSessionArgs,
  runtime: OrcaRuntimeService
): Promise<CloudSessionRecord> {
  const workspace = await cloudProjectAt(runtime, args.projectPath)
  const repo = await cloudRepositoryAt(workspace.path)
  const reports = await readRepositoryCloudStatus(repo, []).then(
    ({ installed }) => installed,
    () => false
  )
  const id = await runClaudeCloudCommand(
    runtime,
    `id:${workspace.id}`,
    {
      agentArgs: `--model ${args.model} --cloud ${cloudArgument(args.prompt)}`,
      prompt: args.prompt
    },
    readCloudLaunch
  )
  const { ticket, title, model, runId, enginePort } = args
  const org = args.org ?? (enginePort ? await orgServedOn(enginePort) : undefined)
  const record = await registerCloudSession({
    id,
    ticket: ticket ?? null,
    projectPath: workspace.path,
    repo,
    model,
    reports,
    ...(org ? { org } : {}),
    ...(title ? { title } : {}),
    ...(runId ? { runId } : {})
  })
  // Without it the session only cannot be launched again.
  await saveCloudSessionPrompt(id, args.prompt).catch(() => {})
  return record
}

async function knownSession(id: string): Promise<CloudSessionRecord> {
  const record = await readCloudSessionRecord(id)
  if (!record) {
    throw new CloudSessionProblem('This computer did not launch that cloud session.')
  }
  return record
}

/** Starts a new session with the same task. The CLI cannot stop the old one. */
export async function relaunchQuiboCloudSession(
  id: string,
  runtime: OrcaRuntimeService
): Promise<CloudSessionRecord> {
  const { projectPath, ticket, org, title, model, runId } = await knownSession(id)
  const prompt = await readCloudSessionPrompt(id)
  if (!prompt || !model) {
    throw new CloudSessionProblem(
      'Quibo did not launch this session, so it does not know its task. Start a new one instead.'
    )
  }
  return launchQuiboCloudSession({ projectPath, prompt, model, ticket, org, title, runId }, runtime)
}

/** Queues a message; it does not answer a permission prompt. */
export async function messageQuiboCloudSession(
  { id, message }: { id: string; message: string },
  runtime: OrcaRuntimeService
): Promise<void> {
  const { projectPath } = await knownSession(id)
  const workspace = await cloudProjectAt(runtime, projectPath)
  await runClaudeCloudCommand(
    runtime,
    `id:${workspace.id}`,
    { agentArgs: `-p ${cloudArgument(message)} --cloud ${id}`, prompt: message },
    (output) => readCloudMessage(output, id)
  )
}
