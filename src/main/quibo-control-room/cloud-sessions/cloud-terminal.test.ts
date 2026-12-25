import { describe, expect, it } from 'vitest'
import { tokenizeStartupCommand } from '../../../shared/agent-launch/startup/tui-agent-startup-shell'
import { cloudArgument, readCloudLaunch, withoutPrompt } from './cloud-terminal'

describe('cloudArgument', () => {
  it('stays one argument right after its flag, whatever the text holds', () => {
    const text = `Say "hi" to $HOME; it's \`x\` \\ done\nSecond line`
    expect(
      tokenizeStartupCommand(`--cloud ${cloudArgument(text, 'darwin')} --x`, 'posix')
    ).toMatchObject({ ok: true, tokens: ['--cloud', text, '--x'] })
  })

  it('never reads as an option', () => {
    expect(cloudArgument('--teleport', 'linux')).toBe("' --teleport'")
  })
})

describe('readCloudLaunch', () => {
  it('ignores an error or question the prompt itself quotes', () => {
    const prompt = 'Fix this:\nTrust this folder?\nError: boom'
    const shown = `$ claude --cloud 'Fix this:\nTrust this folder?\nError: boom' --plugin-dir /x\n`
    expect(readCloudLaunch(withoutPrompt(shown, prompt))).toEqual({ done: false })
  })

  it('never answers the offer to upload the local copy', () => {
    expect(() => readCloudLaunch('│ Upload this repository\n to Anthropic? │')).toThrow(
      'push the branch'
    )
  })
})
