import type { RunnerHost, RunSession } from '../../contracts'

export { createCloudRunner } from './cloud-runner'

const isCloud = ({ id }: RunSession): boolean => id.startsWith('cloud-')

/** `local` runs every step but those that say they run on Claude cloud. */
export function withCloudSteps(local: RunnerHost, cloud: RunnerHost): RunnerHost {
  const of = (session: RunSession) => (isCloud(session) ? cloud : local)
  return {
    ...local,
    start: (request) => (request.step.runsOn ? cloud : local).start(request),
    adopt: async (request) =>
      (await (request.step.runsOn ? cloud : local).adopt?.(request)) ?? null,
    outcome: (session) => of(session).outcome(session),
    answer: async (session) => (await of(session).answer?.(session)) ?? 'waiting',
    endWait: async (session) => (await of(session).endWait?.(session)) ?? null,
    state: (session) => of(session).state(session),
    usage: async (session) => (await of(session).usage?.(session)) ?? null,
    tail: async (session) => (await of(session).tail?.(session)) ?? null,
    stop: (session) => of(session).stop(session)
  }
}
