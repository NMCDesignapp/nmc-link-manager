'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { DatabaseDiagnosticsButton } from '@/components/database-diagnostics-button'
import Link, { useLinkStatus } from 'next/link'
import { BarChart3, Database, Flag, Home, Trophy } from 'lucide-react'

const ITEMS = [
  { label: 'Quản lý', href: '/quan-ly?admin=1', icon: BarChart3 },
  { label: 'NC Link', href: '/nc-link', icon: Home },
  { label: 'Thi đua', href: '/thi-dua-chau', icon: Trophy },
  { label: 'KPI', href: '/', icon: Flag },
  { label: 'DataHub', href: '/data-hub', icon: Database },
]

export function AdminNavLabel({ label }: { label: string }) {
  const { pending } = useLinkStatus()
  return <span aria-live="polite" aria-busy={pending}>{pending ? 'Đang mở...' : label}</span>
}

export function AdminBottomNav() {
  const [authenticated, setAuthenticated] = useState(false)
  const pathname = usePathname()

  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      void fetch('/api/admin/session', { credentials: 'same-origin', cache: 'no-store' })
        .then(response => response.ok ? response.json() : null)
        .then(result => { if (!cancelled) setAuthenticated(result?.authenticated === true) })
        .catch(() => {})
    }
    refresh()
    const onSessionChanged = () => refresh()
    window.addEventListener('nmc-admin-session-changed', onSessionChanged)
    const interval = window.setInterval(refresh, 30_000)
    return () => {
      cancelled = true
      window.clearInterval(interval)
      window.removeEventListener('nmc-admin-session-changed', onSessionChanged)
    }
  }, [])

  if (!authenticated) return null

  return (
    <nav className="admin-bottom-nav" aria-label="Điều hướng quản trị">
      {ITEMS.map(({ label, href, icon: Icon }) => (
        <Link key={label} href={href} prefetch={false} title={label}
          aria-current={pathname === href.split('?')[0] || (label === 'KPI' && pathname === '/kpi') ? 'page' : undefined}>
          <Icon size={16} aria-hidden="true" />
          <AdminNavLabel label={label} />
        </Link>
      ))}
      <DatabaseDiagnosticsButton compact />
    </nav>
  )
}
