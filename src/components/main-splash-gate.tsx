'use client'

import useSWR, { mutate } from 'swr'
import { useAppData } from '@/lib/app-data-context'
import { AppLoader } from '@/components/app-loader'

const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Không thể tải danh sách liên kết')
  return response.json()
}

/** Compatibility entry for the old NC-Link splash; readiness has no timed stages. */
export function MainSplashGate() {
  const { isLoading, loadError, reload } = useAppData()
  const { isLoading: linksLoading, error: linksError } = useSWR('/api/links', fetcher, {
    fallbackData: [], revalidateOnFocus: false, dedupingInterval: 30000,
  })
  const error = loadError || (linksError ? 'Không thể tải danh sách liên kết' : null)
  return <AppLoader show={isLoading || linksLoading} error={error} onRetry={async () => {
    await Promise.allSettled([reload(), mutate('/api/links')])
  }} />
}
