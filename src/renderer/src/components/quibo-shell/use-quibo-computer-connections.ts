import { useEffect, useMemo, useRef, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  computerConnectionSignature,
  parseComputerConnectionSignature,
  settledComputerConnection
} from './quibo-computer-connection'
import type { QuiboComputerConnection } from './quibo-shell-types'

const RECONNECT_GRACE_MS = 30_000

/** Each paired computer's connection by id, with a lost link turning offline after the grace time. */
export function useQuiboComputerConnections(): ReadonlyMap<string, QuiboComputerConnection> {
  // Why: select a primitive signature so unrelated host-status churn does not re-render the shell.
  const signature = useAppStoreKey('runtimeStatusByEnvironmentId', computerConnectionSignature)
  const [graceOver, setGraceOver] = useState<ReadonlySet<string>>(new Set())
  const timersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    const timers = timersRef.current
    const connections = parseComputerConnectionSignature(signature)
    for (const [id, timer] of timers) {
      if (connections.get(id) !== 'reconnecting') {
        clearTimeout(timer)
        timers.delete(id)
        setGraceOver((prev) => new Set([...prev].filter((other) => other !== id)))
      }
    }
    for (const [id, connection] of connections) {
      if (connection === 'reconnecting' && !timers.has(id)) {
        timers.set(
          id,
          setTimeout(() => setGraceOver((prev) => new Set(prev).add(id)), RECONNECT_GRACE_MS)
        )
      }
    }
  }, [signature])

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach(clearTimeout)
      timers.clear()
    }
  }, [])

  return useMemo(() => {
    const byId = parseComputerConnectionSignature(signature)
    for (const [id, connection] of byId) {
      byId.set(id, settledComputerConnection(connection, graceOver.has(id)))
    }
    return byId
  }, [signature, graceOver])
}
