import { useEffect, useMemo, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { useLinearProviderConnected } from '@/lib/work-items/linear/useLinearProviderConnected'
import {
  notionGetTaskMappings,
  subscribeNotionConnectionChanged,
  subscribeNotionMappingChanged
} from '@/runtime/notion/runtime-notion-client'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  computeQuiboSetupProgress,
  type QuiboSetupProgress,
  type QuiboSetupSignals
} from '../../../../shared/quibo-setup/quibo-setup-state'

export type QuiboSetupHost = { id: string; name: string; target: RuntimeClientTarget }

const LOCAL_TARGET: RuntimeClientTarget = { kind: 'local' }

/** This machine plus every paired runtime host; SSH-only hosts have no runtime to configure. */
export function useQuiboSetupHosts(): QuiboSetupHost[] {
  const environments = useAppStoreKey('runtimeEnvironments')
  return useMemo(
    () => [
      { id: 'local', name: 'This machine', target: LOCAL_TARGET },
      ...environments.map((environment) => ({
        id: environment.id,
        name: environment.name,
        target: { kind: 'environment', environmentId: environment.id } as const
      }))
    ],
    [environments]
  )
}

export type QuiboPairedHost = { id: string; name: string }

/** Paired runtimes, plus SSH targets a project runs on; a bare ssh-config entry is not a host yet. */
export function usePairedHosts(): QuiboPairedHost[] {
  const environments = useAppStoreKey('runtimeEnvironments')
  const sshTargetLabels = useAppStoreKey('sshTargetLabels')
  const repos = useAppStoreKey('repos')
  const folders = useAppStoreKey('folderWorkspaces')
  return useMemo(() => {
    const usedSsh = new Set(
      [...repos, ...folders].flatMap((entry) => (entry.connectionId ? [entry.connectionId] : []))
    )
    return [
      ...environments.map((environment) => ({ id: environment.id, name: environment.name })),
      ...[...sshTargetLabels]
        .filter(([id]) => usedSsh.has(id))
        .map(([id, name]) => ({ id: `ssh:${id}`, name }))
    ]
  }, [environments, sshTargetLabels, repos, folders])
}

// Tickets may live on any host's runtime, so a mapping anywhere counts.
function useNotionMappedAnywhere(hosts: readonly QuiboSetupHost[]): boolean {
  const [mapped, setMapped] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const bump = (): void => setRevision((value) => value + 1)
    const offConnection = subscribeNotionConnectionChanged(bump)
    const offMapping = subscribeNotionMappingChanged(bump)
    return () => {
      offConnection()
      offMapping()
    }
  }, [])
  useEffect(() => {
    let cancelled = false
    void Promise.all(
      hosts.map((host) =>
        notionGetTaskMappings(host.target)
          .then((mappings) => mappings.default !== null || Object.keys(mappings.repos).length > 0)
          // An unreachable host has nothing we can count.
          .catch(() => false)
      )
    ).then((results) => {
      if (!cancelled) {
        setMapped(results.some(Boolean))
      }
    })
    return () => {
      cancelled = true
    }
  }, [hosts, revision])
  return mapped
}

export function useQuiboSetupSignals(): QuiboSetupSignals {
  const hosts = useQuiboSetupHosts()
  const pairedHostCount = usePairedHosts().length
  const notionMapped = useNotionMappedAnywhere(hosts)
  const linearConnected = useLinearProviderConnected()
  const jiraConnected = useAppStoreKey('jiraStatus', (status) => status.connected === true)
  const jiraChecked = useAppStoreKey('jiraStatusChecked')
  const linearChecked = useAppStoreKey('linearStatusChecked')
  const preflightChecked = useAppStoreKey('preflightStatusChecked')
  const githubConnected = useAppStoreKey(
    'preflightStatus',
    (status) => status?.gh?.installed === true && status.gh.authenticated === true
  )
  const managedAccountCount = useAppStoreKey(
    'settings',
    (settings) =>
      (settings?.claudeManagedAccounts.length ?? 0) + (settings?.codexManagedAccounts.length ?? 0)
  )

  useEffect(() => {
    if (!preflightChecked) {
      void appStoreActions.refreshPreflightStatus()
    }
    if (!jiraChecked) {
      void appStoreActions.checkJiraConnection()
    }
    if (!linearChecked) {
      void appStoreActions.checkLinearConnection()
    }
  }, [jiraChecked, linearChecked, preflightChecked])

  return useMemo(
    () => ({
      pairedHostCount,
      notionMapped,
      githubConnected,
      jiraConnected,
      linearConnected,
      managedAccountCount
    }),
    [
      pairedHostCount,
      notionMapped,
      githubConnected,
      jiraConnected,
      linearConnected,
      managedAccountCount
    ]
  )
}

export function useQuiboSetupProgress(): QuiboSetupProgress {
  const state = useAppStoreKey('quiboSetup')
  const signals = useQuiboSetupSignals()
  return useMemo(() => computeQuiboSetupProgress(state, signals), [state, signals])
}
