import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { parseCloudLaunchOutput } from '../../../shared/quibo/cloud-session'
import {
  quoteStartupArg,
  resolveStartupShell
} from '../../../shared/agent-launch/startup/tui-agent-startup-shell'

const POLL_MS = 500
const TIMEOUT_MS = 60_000

/** Shown to the person as it is. */
export class CloudSessionProblem extends Error {}

export type CloudCommandReply = { done: true; id: string } | { done: false }

/** Newlines and box drawing are gone from a wrapped dialog, so it is matched without spaces. */
const squeezed = (text: string): string => text.replace(/\s+/g, '')

function refuseQuestions(output: string): void {
  const text = squeezed(output)
  // Never answered: it would send the whole local repository, with changes nobody pushed.
  if (/UploadthisrepositorytoAnthropic\?/i.test(text)) {
    throw new CloudSessionProblem(
      'Claude cannot start from GitHub here: push the branch, and install the Claude GitHub App on the repository. Quibo did not upload the local copy.'
    )
  }
  if (/Trustthis(?:folder|repository)\?|Doyoutrustthefiles/i.test(text)) {
    throw new CloudSessionProblem(
      'Claude asks whether to trust this folder. Open Claude there once and answer it, then try again.'
    )
  }
}

/** The terminal also shows the command it ran, whose prompt may quote an error or a question. */
export function withoutPrompt(output: string, prompt: string): string {
  const lines = prompt.split(/\r?\n/).flatMap((line) => line.trim() || [])
  const own = new Set(lines)
  // The shell's closing quote and the arguments after it follow the last line.
  const end = `${lines.at(-1) ?? ''}'`
  return output
    .split('\n')
    .filter((line) => !own.has(line.trim()) && !line.trim().startsWith(end))
    .join('\n')
}

/** Text as one CLI argument: `--cloud` takes only the argument right after it, never one after `--`. */
export function cloudArgument(text: string, platform = process.platform): string {
  const line = platform === 'win32' ? text.replace(/\s+/g, ' ') : text
  // A leading dash would make it an option.
  return quoteStartupArg(line.startsWith('-') ? ` ${line}` : line, resolveStartupShell(platform))
}

/** What `claude --cloud` answered. */
export function readCloudLaunch(output: string): CloudCommandReply {
  const started = parseCloudLaunchOutput(output)
  if (started) {
    return { done: true, id: started.id }
  }
  refuseQuestions(output)
  const failed = /^Error: (.+)$/m.exec(output)?.[1]
  if (failed) {
    throw new CloudSessionProblem(failed.slice(0, 500))
  }
  return { done: false }
}

/** What `claude -p … --cloud <id>` answered. */
export function readCloudMessage(output: string, id: string): CloudCommandReply {
  if (new RegExp(`^Session ID: ${id}\\s*$`, 'm').test(output)) {
    return { done: true, id }
  }
  return readCloudLaunch(output)
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Runs one Claude command in a background terminal of the project: `claude --cloud` refuses to run
 * without one, and Orca's terminals bring the chosen account and the folder's trust.
 */
export async function runClaudeCloudCommand(
  runtime: OrcaRuntimeService,
  workspace: string,
  command: { agentArgs: string; prompt: string },
  read: (output: string) => CloudCommandReply
): Promise<string> {
  const terminal = await runtime.createTerminal(workspace, {
    startupAgent: 'claude',
    agentArgs: command.agentArgs,
    presentation: 'background',
    title: 'Claude cloud',
    launchSource: 'cli'
  })
  try {
    const until = Date.now() + TIMEOUT_MS
    while (Date.now() < until) {
      const { tail, status } = await runtime.readTerminal(terminal.handle, { limit: 200 })
      const reply = read(withoutPrompt(tail.join('\n'), command.prompt))
      if (reply.done) {
        return reply.id
      }
      if (status === 'exited') {
        break
      }
      await wait(POLL_MS)
    }
    throw new CloudSessionProblem('Claude cloud did not answer in time.')
  } finally {
    await runtime.closeTerminal(terminal.handle).catch(() => {})
  }
}
