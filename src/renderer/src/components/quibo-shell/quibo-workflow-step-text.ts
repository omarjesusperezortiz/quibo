import { GitPullRequest, Bot, Split, User } from 'lucide-react'
import type { Translate } from '@/i18n/use-translate'
import type { QuiboStepKind, QuiboStepProblem } from './quibo-workflow-draft'
import type { QuiboWorkflowStep } from './quibo-workflow-graph'

export const STEP_KINDS: readonly QuiboStepKind[] = ['agent', 'check', 'person', 'decision']
export const STEP_KIND_ICONS = { agent: Bot, check: GitPullRequest, person: User, decision: Split }

export function stepKindText(kind: QuiboStepKind, t: Translate): { label: string; hint: string } {
  switch (kind) {
    case 'agent':
      return {
        label: t('quibo.shell.workflows.agent', 'Agent'),
        hint: t('quibo.shell.workflows.agentHint', 'An agent does the work')
      }
    case 'check':
      return {
        label: t('quibo.shell.workflows.checkStep', 'Check'),
        hint: t('quibo.shell.workflows.checkHint', 'GitHub’s checks and reviews decide')
      }
    case 'person':
      return {
        label: t('quibo.shell.workflows.askMe', 'Ask me'),
        hint: t('quibo.shell.workflows.askMeHint', 'It waits for you')
      }
    case 'decision':
      return {
        label: t('quibo.shell.workflows.decision', 'Decision'),
        hint: t('quibo.shell.workflows.decisionHint', 'Goes one way or another')
      }
  }
}

/** A step as it is added. Its name is data the engine keeps, so it is not translated. */
export function newStep(kind: QuiboStepKind): QuiboWorkflowStep {
  switch (kind) {
    case 'agent':
      return { name: 'New step', kind, needsApproval: false }
    case 'check':
      return { name: 'Checks', kind, needsApproval: false }
    case 'person':
      return { name: 'You approve', kind, role: 'owner', needsApproval: true }
    case 'decision':
      return {
        name: 'Is it OK?',
        kind,
        needsApproval: false,
        decides: 'checks',
        ways: ['Yes', 'No']
      }
  }
}

export function stepProblemText({ kind, name }: QuiboStepProblem, t: Translate): string {
  switch (kind) {
    case 'no-name':
      return t('quibo.shell.workflows.problemNoName', 'A step has no name')
    case 'same-name':
      return t('quibo.shell.workflows.problemSameName', 'Two steps are called “{{name}}”', { name })
    case 'no-role':
      return t(
        'quibo.shell.workflows.problemNoRole',
        '“{{name}}” has no agent and no instructions',
        { name }
      )
    case 'returns-later':
      return t(
        'quibo.shell.workflows.problemReturnsLater',
        '“{{name}}” goes back to a step that is not before it',
        { name }
      )
    case 'no-way':
      return t('quibo.shell.workflows.problemNoWay', '“{{name}}” needs a step for each way', {
        name
      })
    case 'same-way':
      return t('quibo.shell.workflows.problemSameWay', 'Both ways of “{{name}}” lead to one step', {
        name
      })
    case 'goes-back':
      return t(
        'quibo.shell.workflows.problemGoesBack',
        '“{{name}}” goes on to a step that is not after it',
        { name }
      )
    case 'too-late':
      return t(
        'quibo.shell.workflows.problemTooLate',
        '“{{name}}” looks at the pull request, so it goes before the merge',
        { name }
      )
    case 'unreachable':
      return t('quibo.shell.workflows.problemUnreachable', 'No step leads to “{{name}}”', { name })
  }
}

export const DECIDES = ['checks', 'review', 'size', 'agent'] as const

/** What a decision looks at. The first way is a yes to it. */
export function decidesText(decides: string | undefined, t: Translate): string {
  switch (decides) {
    case 'checks':
      return t('quibo.shell.workflows.decidesChecks', 'GitHub’s checks are green')
    case 'review':
      return t('quibo.shell.workflows.decidesReview', 'The code review approved it')
    case 'size':
      return t('quibo.shell.workflows.decidesSize', 'Less than 100 lines changed')
    case undefined:
    default:
      return t('quibo.shell.workflows.decidesAgent', 'An agent reads it and decides')
  }
}
