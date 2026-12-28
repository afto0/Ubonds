import { useCallback, useEffect, useState } from 'react'
import { API_BASE_URL, getEtfQuotes, getTreasuryCurve } from '@/lib/marketApi'
import type { EtfResponse, MarketData, RemoteResource, TreasuryCurveResponse } from '@/types/market'

const initialResource = <T,>(): RemoteResource<T> => ({
  data: null,
  loading: Boolean(API_BASE_URL),
  error: API_BASE_URL ? null : 'Адрес market-data API не настроен.',
})

const errorMessage = (reason: unknown) => reason instanceof Error ? reason.message : 'Не удалось загрузить рыночные данные.'

export function useMarketData(): MarketData {
  const [curve, setCurve] = useState<RemoteResource<TreasuryCurveResponse>>(initialResource)
  const [etfs, setEtfs] = useState<RemoteResource<EtfResponse>>(initialResource)
  const [requestVersion, setRequestVersion] = useState(0)
  const refresh = useCallback(() => {
    if (!API_BASE_URL) return
    setCurve((current) => ({ ...current, loading: true, error: null }))
    setEtfs((current) => ({ ...current, loading: true, error: null }))
    setRequestVersion((version) => version + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    if (!API_BASE_URL) return () => controller.abort()

    void Promise.allSettled([getTreasuryCurve(controller.signal), getEtfQuotes(controller.signal)]).then(([curveResult, etfResult]) => {
      if (!active) return
      setCurve(curveResult.status === 'fulfilled'
        ? { data: curveResult.value, loading: false, error: null }
        : { data: null, loading: false, error: errorMessage(curveResult.reason) })
      setEtfs(etfResult.status === 'fulfilled'
        ? { data: etfResult.value, loading: false, error: null }
        : { data: null, loading: false, error: errorMessage(etfResult.reason) })
    })

    return () => {
      active = false
      controller.abort()
    }
  }, [requestVersion])

  return { curve, etfs, refresh }
}
