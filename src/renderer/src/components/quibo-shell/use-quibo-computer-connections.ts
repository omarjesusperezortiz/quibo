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
  const lostAtRef = useRef(new Map<string, number>())

  useEffect(() => {
    const lostAt = lostAtRef.current
    const connections = parseComputerConnectionSignature(signature)
    const isLost = (id: string): boolean => connections.get(id) === 'reconnecting'
    for (const id of lostAt.keys()) {
      if (!isLost(id)) {
        lostAt.delete(id)
      }
    }
    setGraceOver((prev) => ([...prev].every(isLost) ? prev : new Set([...prev].filter(isLost))))
    // Why: another computer's change restarts this effect, so each wait resumes from its own start.
    const now = performance.now()
    const timers = [...connections.keys()].filter(isLost).map((id) => {
      const since = lostAt.get(id) ?? now
      lostAt.set(id, since)
      return setTimeout(
        () => setGraceOver((prev) => (prev.has(id) ? prev : new Set(prev).add(id))),
        Math.max(0, since + RECONNECT_GRACE_MS - now)
      )
    })
    return () => timers.forEach(clearTimeout)
  }, [signature])

  return useMemo(() => {
    const byId = parseComputerConnectionSignature(signature)
    for (const [id, connection] of byId) {
      byId.set(id, settledComputerConnection(connection, graceOver.has(id)))
    }
    return byId
  }, [signature, graceOver])
}
