import { useEffect, useState } from 'react'

// Load data when `key` changes. Pass key = null to skip loading.
// `loader` must be stable (module function or useCallback).
export function useLoad(key, loader) {
  const [state, setState] = useState({ key: null, data: null, error: null })

  useEffect(() => {
    if (key === null) return undefined
    let cancelled = false
    loader()
      .then((data) => { if (!cancelled) setState({ key, data, error: null }) })
      .catch((error) => { if (!cancelled) setState({ key, data: null, error }) })
    return () => { cancelled = true }
  }, [key, loader])

  const current = key !== null && state.key === key
  return {
    loading: key !== null && !current,
    data: current ? state.data : null,
    error: current ? state.error : null,
  }
}
