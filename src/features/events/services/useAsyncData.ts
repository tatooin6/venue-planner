import { useCallback, useEffect, useState } from 'react'
export function useAsyncData<T>(load: () => Promise<T>, refreshAutomatically = false) {
  const [data, setData] = useState<T>(),
    [loading, setLoading] = useState(true),
    [error, setError] = useState<string>(),
    [attempt, setAttempt] = useState(0)
  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  useEffect(() => {
    let active = true
    setLoading(true)
    setError(undefined)
    void load()
      .then((value) => {
        if (active) setData(value)
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load data.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [load, attempt])
  useEffect(() => {
    if (!refreshAutomatically) return
    const timer = window.setInterval(reload, 15000)
    window.addEventListener('focus', reload)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', reload)
    }
  }, [refreshAutomatically, reload])
  return { data, loading, error, reload }
}
