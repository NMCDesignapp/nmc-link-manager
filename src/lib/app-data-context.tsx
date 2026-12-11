'use client'

/**
 * AppDataContext — Bộ tải dữ liệu toàn cục.
 *
 * Mục tiêu:
 *  - Khi ứng dụng chính được mở, preload tất cả dữ liệu 1 lần
 *    (contracts, leaders, revenue, staff, recruiters, tuyen-ngang,
 *     structure: phong/ad/bannhom/tvv, clb-members, pending-members,
 *     quan-ly/all, settings, contests).
 *  - Các trang con (KPI, Quản lý, Thi đua) đọc dữ liệu đã load từ context
 *    thay vì tự fetch khi mount → tránh reload mỗi lần đổi trang.
 *  - Hàm reload() để user ép đồng bộ toàn bộ (nút "Load dữ liệu" ở trang chính).
 */

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'

export interface AppData {
  leaders: any[]
  revenue: any[]
  carryoverContracts: any[]
  carryoverSnapshots: { month: string; updatedAt: string; count: number }[]
  contracts: any[]
  staff: any[]
  recruiters: any[]
  tuyenNgang: any[]
  structurePhong: any[]
  structureAd: any[]
  structureBanNhom: any[]
  structureTvv: any[]
  clbMembers: any[]
  pendingMembers: any[]
  quanLyAll: { contracts?: any[]; staff?: any[]; revenue?: any[]; leaders?: any[]; tvvStruct?: any[] } | null
  settings: Record<string, string> | null
  contests: any[]
}

const initialData: AppData = {
  leaders: [],
  revenue: [],
  carryoverContracts: [],
  carryoverSnapshots: [],
  contracts: [],
  staff: [],
  recruiters: [],
  tuyenNgang: [],
  structurePhong: [],
  structureAd: [],
  structureBanNhom: [],
  structureTvv: [],
  clbMembers: [],
  pendingMembers: [],
  quanLyAll: null,
  settings: null,
  contests: [],
}

interface AppDataContextValue {
  data: AppData
  isLoading: boolean       // true khi đang load lần đầu (app vừa mở)
  isReloading: boolean     // true khi user nhấn nút "Load dữ liệu"
  loadError: string | null // error message nếu load thất bại (null nếu OK)
  lastSync: Date | null
  reload: () => Promise<void>
  /** Bump version mỗi lần reload thành công — các trang useEffect vào [dataVersion] để sync local state */
  dataVersion: number
}

const AppDataContext = createContext<AppDataContextValue>({
  data: initialData,
  isLoading: true,
  isReloading: false,
  loadError: null,
  lastSync: null,
  reload: async () => {},
  dataVersion: 0,
})

const APP_DATA_CACHE_KEY = 'nmc-app-data-v3'
const APP_DATA_CACHE_TTL_MS = 60 * 1000

const fetchJson = async (url: string): Promise<any> => {
  const controller = new AbortController()
  // Không để một endpoint chậm khiến toàn bộ KPI đứng ở màn hình khởi động mãi.
  const timeoutId = window.setTimeout(() => controller.abort(), 15_000)
  try {
    const r = await fetch(url, { cache: 'no-store', signal: controller.signal })
    if (!r.ok) return null
    return await r.json()
  } catch {
    return null
  } finally {
    window.clearTimeout(timeoutId)
  }
}

/**
 * Nguồn nền bắt buộc: Doanh số tháng 7 và 3 chương trình Sao Việt.
 * Đồng bộ chúng trước khi nạp toàn bộ dữ liệu để KPI/Thi đua không tính
 * trên bản ghi cũ. Lỗi từng nguồn được bỏ qua để ứng dụng vẫn mở được.
 */
const syncPrimaryGoogleSources = async (settings: Record<string, string> | null): Promise<void> => {
  if (!settings || settings['nmc-sync-source'] !== 'google') return
  // Doanh số/Tạm thu đã chuyển hẳn sang Data Hub từ Tamthu.xlsx trên máy tính.
  // Không giữ fallback Google để tránh import trùng khi cấu hình bị thay đổi.
  const useDataHubSaoViet = settings['nmc-data-hub-saoviet-enabled'] === 'true'

  const tasks: Promise<unknown>[] = []

  const sharedSaoVietLink = settings['saoviet-link-shared']
  if (!useDataHubSaoViet && sharedSaoVietLink) {
    tasks.push(fetch('/api/saoviet-data/sync-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ link: sharedSaoVietLink }),
    }))
  } else if (!useDataHubSaoViet) {
    for (const program of ['ca-nhan', 'tn-ktm', 'tn-td']) {
      const link = settings[`saoviet-link-${program}`]
      if (!link) continue
      tasks.push(fetch('/api/saoviet-data/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ program, link }),
      }))
    }
  }

  await Promise.allSettled(tasks)
}

const readSessionCache = (): AppData | null => {
  if (typeof window === 'undefined') return null
  try {
    const cached = JSON.parse(sessionStorage.getItem(APP_DATA_CACHE_KEY) || 'null')
    if (!cached || Date.now() - cached.savedAt > APP_DATA_CACHE_TTL_MS) return null
    return cached.data as AppData
  } catch {
    return null
  }
}

const writeSessionCache = (data: AppData) => {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(APP_DATA_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }))
  } catch {
    // Session storage is only a performance layer; continue normally if it is full.
  }
}

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(initialData)
  const [isLoading, setIsLoading] = useState(true)
  const [isReloading, setIsReloading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [lastSync, setLastSync] = useState<Date | null>(null)
  const [dataVersion, setDataVersion] = useState(0)
  const initialized = useRef(false)
  const inflight = useRef<Promise<void> | null>(null)

  const loadAll = useCallback(async (force = false): Promise<void> => {
    if (inflight.current) return inflight.current
    if (!force) {
      const cached = readSessionCache()
      if (cached) {
        setData(cached)
        setLastSync(new Date())
        setDataVersion(v => v + 1)
        setLoadError(null)
        return
      }
    }
    setLoadError(null) // clear error trước khi load

    const p = (async () => {
      try {
        // Khởi động các nguồn phụ song song nhưng không giữ màn hình khởi động
        // chờ endpoint chậm nhất. KPI và Quản lý chỉ cần /api/quan-ly/all để
        // hiển thị dữ liệu lõi; cấu trúc/CLB/contest sẽ được ghép vào sau.
        const settingsPromise = fetchJson('/api/settings') as Promise<Record<string, string> | null>
        const contestsPromise = fetchJson('/api/contests?summary=1&scope=active')
        const viewerSheet = typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('sheet')
          : null
        const isProgramViewer = typeof window !== 'undefined'
          && window.location.pathname === '/quan-ly'
          && ['report', 'saoviet', 'clb-saoviet', 'cskk-2026'].includes(viewerSheet || '')
        void settingsPromise
          .then(settings => syncPrimaryGoogleSources(settings))
          .catch(() => {
            // Đồng bộ Google là tác vụ nền; lỗi không được chặn dữ liệu DB hiện có.
          })

        const quanLyAllPromise = fetchJson('/api/quan-ly/all')

        // Khi người dùng mở trực tiếp một trang chương trình, không bắt họ
        // chờ gói dữ liệu tổng (hợp đồng/doanh số/cấu trúc) mới nhìn thấy
        // danh sách chương trình. Hiện danh sách nhẹ trước, phần tính toán
        // chi tiết tiếp tục tải nền bằng cùng các promise bên dưới.
        if (isProgramViewer) {
          const quickContests = await contestsPromise
          if (Array.isArray(quickContests)) {
            setData({ ...initialData, contests: quickContests })
            setDataVersion(v => v + 1)
            setLastSync(new Date())
            setIsLoading(false)
          }
        }

        const quanLyAll = await quanLyAllPromise

        // Lần mở app đầu tiên: bỏ loader ngay khi bốn bảng dữ liệu lớn đã có.
        // Không ghi cache ở bước trung gian để tránh lưu snapshot thiếu dữ liệu phụ.
        if (!force && quanLyAll) {
          const coreData: AppData = {
            ...initialData,
            leaders: quanLyAll.leaders || [],
            revenue: quanLyAll.revenue || [],
            contracts: quanLyAll.contracts || [],
            carryoverContracts: quanLyAll.carryoverContracts || [],
            carryoverSnapshots: quanLyAll.carryoverSnapshots || [],
            staff: quanLyAll.staff || [],
            quanLyAll,
          }
          setData(coreData)
          setLastSync(new Date())
          setDataVersion(v => v + 1)
          setIsLoading(false)
        }

        // Allow the first KPI frame to settle before requesting secondary
        // screens. Calendar and temporary-receipt data have focused requests
        // on KPI mount; the remaining datasets are not needed for first paint.
        await new Promise<void>(resolve => window.setTimeout(resolve, 250))
        const secondaryDataPromise = Promise.all([
          fetchJson('/api/recruiters'),
          fetchJson('/api/tuyen-ngang'),
          fetchJson('/api/structure/phong'),
          fetchJson('/api/structure/ad'),
          fetchJson('/api/structure/bannhom'),
          fetchJson('/api/structure/tvv'),
          fetchJson('/api/clb-members'),
          fetchJson('/api/pending-members'),
          contestsPromise,
        ])
        const settings = await settingsPromise
        const [
          recruiters, tuyenNgang, structurePhong, structureAd, structureBanNhom,
          structureTvv, clbMembers, pendingMembers, contests,
        ] = await secondaryDataPromise
        const recruitEffectiveDateByCode = new Map((tuyenNgang || []).map((row: any) => [String(row.agentCode || '').trim().toUpperCase(), row.ngayHieuLuc || null]))
        const structureTvvWithEffectiveDates = (structureTvv || []).map((row: any) => ({
          ...row,
          ngayHieuLuc: recruitEffectiveDateByCode.get(String(row.agentCode || '').trim().toUpperCase()) || row.ngayHieuLuc || null,
        }))

        // /api/quan-ly/all is the single source for the four largest tables.
        // Avoid fetching the same contracts/revenue/staff/leaders a second time.
        const nextData: AppData = {
          leaders: quanLyAll?.leaders || [],
          revenue: quanLyAll?.revenue || [],
          contracts: quanLyAll?.contracts || [],
          carryoverContracts: quanLyAll?.carryoverContracts || [],
          carryoverSnapshots: quanLyAll?.carryoverSnapshots || [],
          staff: quanLyAll?.staff || [],
          recruiters: recruiters || [],
          tuyenNgang: tuyenNgang || [],
          structurePhong: structurePhong || [],
          structureAd: structureAd || [],
          structureBanNhom: structureBanNhom || [],
          structureTvv: structureTvvWithEffectiveDates,
          clbMembers: clbMembers || [],
          pendingMembers: pendingMembers || [],
          quanLyAll: quanLyAll || null,
          settings: settings || null,
          contests: contests || [],
        }
        writeSessionCache(nextData)
        // Secondary datasets can arrive while the KPI loader is fading. Mark the
        // large context update as non-urgent so it does not steal an animation frame.
        React.startTransition(() => {
          setData(nextData)
          setLastSync(new Date())
          setDataVersion(v => v + 1)
          setLoadError(null)
        })
      } catch (err: any) {
        const msg = err?.message || String(err) || 'Lỗi không xác định khi tải dữ liệu'
        console.error('[AppDataProvider] loadAll error:', msg)
        setLoadError(msg)
        throw err
      }
    })()

    inflight.current = p
    try {
      await p
    } finally {
      inflight.current = null
    }
  }, [])

  // Trạng thái mở/khóa đăng ký mục tiêu cần phản hồi nhanh nhưng không đáng để
  // tải lại toàn bộ dữ liệu KPI. Chỉ làm mới đúng một Setting nhỏ này.
  const refreshTargetRegistrationSetting = useCallback(async () => {
    const latestSettings = await fetchJson('/api/settings') as Record<string, string> | null
    if (!latestSettings) return

    const nextValue = latestSettings['kpi-target-registration-open'] ?? '1'
    setData((previous) => {
      const currentValue = previous.settings?.['kpi-target-registration-open'] ?? '1'
      if (currentValue === nextValue) return previous
      const next = {
        ...previous,
        settings: { ...(previous.settings || {}), 'kpi-target-registration-open': nextValue },
      }
      writeSessionCache(next)
      return next
    })
  }, [])

  // Auto-load 1 lần khi app mount
  useEffect(() => {
    if (initialized.current) return
    initialized.current = true
    loadAll().finally(() => setIsLoading(false))
  }, [loadAll])

  // Tab KPI cùng domain nhận lệnh ngay bằng BroadcastChannel. KPI tách ở domain
  // khác vẫn bắt được thay đổi qua lần kiểm tra Setting nhẹ mỗi 4 giây.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void refreshTargetRegistrationSetting()
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'nmc-kpi-settings-changed') refresh()
    }
    let channel: BroadcastChannel | null = null
    try {
      channel = new BroadcastChannel('nmc-kpi-settings')
      channel.onmessage = refresh
    } catch {
      // BroadcastChannel is an optimization only; polling remains available.
    }
    const intervalId = window.setInterval(refresh, 20_000)
    window.addEventListener('focus', refresh)
    window.addEventListener('storage', onStorage)
    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('storage', onStorage)
      channel?.close()
    }
  }, [refreshTargetRegistrationSetting])

  // Người dùng KPI có thể để app mở suốt ngày. Tự làm mới nền khi tab đang
  // được xem để dữ liệu vừa được Data Hub cập nhật từ máy tính xuất hiện mà
  // không cần F5. Không hiện loader và không chạy ở tab đang ẩn để giảm tải.
  useEffect(() => {
    const refreshInBackground = () => {
      if (document.visibilityState !== 'visible') return
      void loadAll(true).catch(() => {
        // Giữ dữ liệu đang hiển thị nếu lần làm mới nền gặp lỗi mạng tạm thời.
      })
    }
    const intervalId = window.setInterval(refreshInBackground, 180_000)
    window.addEventListener('focus', refreshInBackground)
    document.addEventListener('visibilitychange', refreshInBackground)
    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', refreshInBackground)
      document.removeEventListener('visibilitychange', refreshInBackground)
    }
  }, [loadAll])

  const reload = useCallback(async () => {
    setIsReloading(true)
    try {
      await loadAll(true)
    } finally {
      setIsReloading(false)
      setIsLoading(false) // ensure isLoading=false sau retry (dù thành/bại)
    }
  }, [loadAll])

  return (
    <AppDataContext.Provider value={{ data, isLoading, isReloading, loadError, lastSync, reload, dataVersion }}>
      {children}
    </AppDataContext.Provider>
  )
}

export function useAppData() {
  return useContext(AppDataContext)
}
