import { useCallback, useEffect, useState } from 'react'

type State<T> = { key: unknown; data?: T; error?: unknown }

/** Loads something when the page opens, and again when `key` changes. `null` means: not yet. */
export function useData<T>(load: (signal: AbortSignal) => Promise<T>, key: string | number | null) {
  const [state, setState] = useState<State<T>>({ key })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (key === null) return
    const controller = new AbortController()
    load(controller.signal).then(
      (data) => setState({ key, data }),
      (error) => {
        if (!controller.signal.aborted) setState({ key, error })
      },
    )
    return () => controller.abort()
    // `load` is a new function on every render. Only a new key or a retry should load again.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  const retry = useCallback(() => {
    setState({ key: null })
    setAttempt((count) => count + 1)
  }, [])

  // Old data must not show up under a new key.
  const current = state.key === key ? state : undefined
  return { data: current?.data, error: current?.error, retry }
}
