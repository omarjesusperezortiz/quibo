import type { Exec } from '../orca/orca-cli'

/** Merges what a cloud session pushed into the ticket's workspace. Safe to repeat. */
export async function takeCloudWork(
  exec: Exec,
  input: { workspacePath: string; remote: string; base: string; branch: string | null }
): Promise<{ commits: string } | { problem: string }> {
  const { workspacePath, remote, base, branch } = input
  const nothing = { problem: 'The cloud session finished without pushing any commits.' }
  // The name comes from a file in the repository.
  if (!branch || !/^[A-Za-z0-9][\w./-]*$/.test(branch) || branch.includes('..')) {
    return nothing
  }
  const git = (...args: string[]) => exec('git', args, workspacePath)
  const tracking = `refs/remotes/${remote}/${branch}`
  const fetched = await git('fetch', remote, `+refs/heads/${branch}:${tracking}`)
  const log = fetched.code === 0 && (await git('log', '--format=- %s', `${base}..${tracking}`))
  if (!log || log.code !== 0 || !log.stdout.trim()) {
    return nothing
  }
  if ((await git('merge', '--no-edit', tracking)).code !== 0) {
    await git('merge', '--abort')
    return { problem: `The commits on ${branch} could not be merged into the ticket branch.` }
  }
  return { commits: log.stdout.trim() }
}
