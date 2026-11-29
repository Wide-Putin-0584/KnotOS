import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarHeart,
  ChevronDown,
  CreditCard,
  Home,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Search,
  Settings,
  Store,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../app/AuthProvider'
import { supabase } from '../lib/supabase'
import { loadAgencySnapshot, type OperationalAlert, type SearchEntry } from '../features/dashboard/service'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: Home },
  { to: '/weddings', label: 'My Weddings', icon: CalendarHeart },
  { to: '/vendors', label: 'Vendors', icon: Store },
  { to: '/guests', label: 'Guests', icon: Users },
  { to: '/payments', label: 'Payments', icon: CreditCard },
  { to: '/expenses', label: 'Expenses', icon: ReceiptText },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export default function AppShell() {
  const { staff } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  const [alerts, setAlerts] = useState<OperationalAlert[]>([])
  const [searchEntries, setSearchEntries] = useState<SearchEntry[]>([])

  const alertsRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)

  const refreshChromeData = useCallback(async () => {
    try {
      const snap = await loadAgencySnapshot()
      setAlerts(snap.alerts)
      setSearchEntries(snap.searchEntries)
    } catch {
      // Keep chrome responsive even if background summary refresh encounters transient errors.
    }
  }, [])

  useEffect(() => {
    void refreshChromeData()
  }, [refreshChromeData, location.pathname])

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node
      if (alertsRef.current && !alertsRef.current.contains(target)) setAlertsOpen(false)
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false)
      if (searchRef.current && !searchRef.current.contains(target)) setSearchFocused(false)
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    return searchEntries
      .filter((entry) => entry.title.toLowerCase().includes(q) || entry.subtitle.toLowerCase().includes(q))
      .slice(0, 8)
  }, [searchEntries, searchQuery])

  async function handleLogout() {
    await supabase?.auth.signOut()
    navigate('/login', { replace: true })
  }

  const initials = (staff?.display_name || 'SK')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const roleLabel = staff?.role === 'founder' ? 'Founder' : 'Wedding Planner'

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#29211C]">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation drawer"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-[#29211C]/35 backdrop-blur-[1px] lg:hidden"
        />
      )}

      {/* Left Sidebar — Pale Lavender */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[#D6CBE8] bg-[#E6E0F0] transition-all duration-200 ${
          collapsed ? 'w-[84px]' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-4">
          <Link
            to="/dashboard"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 rounded-2xl border border-[#D6CBE8] bg-[#FAF9F7] p-2 no-underline shadow-xs transition hover:border-[#6F4E37]/40 ${
              collapsed ? 'mx-auto justify-center px-2 py-2' : 'w-full px-3 py-2.5'
            }`}
          >
            <img
              src="/assets/seven-knot-logo.png"
              alt="Seven Knot"
              className={collapsed ? 'h-9 w-9 object-contain' : 'h-12 w-auto object-contain'}
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-sans text-[12px] font-medium tracking-[0.1em] text-[#615349]">
                  The Royal Knot
                </div>
                <div className="text-[11px] font-normal text-[#6F4E37]">Agency Studio</div>
              </div>
            )}
          </Link>

          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[#29211C] hover:bg-white/60 lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1.5 overflow-y-auto px-3 py-2">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              title={collapsed ? label : undefined}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex min-h-[42px] items-center gap-3 rounded-full px-4 py-2 text-sm font-medium no-underline transition-colors ${
                  isActive
                    ? 'bg-[#6F4E37] text-white shadow-xs'
                    : 'text-[#29211C] hover:bg-white/65 hover:text-[#6F4E37]'
                } ${collapsed ? 'justify-center px-2' : ''}`
              }
            >
              <Icon size={18} className="shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-[#D6CBE8] p-3">
          <div className={`flex items-center gap-2 ${collapsed ? 'justify-center' : 'justify-between'}`}>
            {!collapsed && (
              <span className="text-xs font-medium text-[#615349]">Jaipur · Udaipur</span>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden rounded-lg p-1.5 text-[#615349] hover:bg-white/60 hover:text-[#29211C] lg:inline-flex"
            >
              {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className={`flex min-h-screen flex-col transition-[padding] duration-200 ${collapsed ? 'lg:pl-[84px]' : 'lg:pl-64'}`}>
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E5E4E2] bg-[#FAF9F7]/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E4E2] bg-white text-[#29211C] hover:bg-[#E6E0F0]/50 lg:hidden"
            >
              <Menu size={18} />
            </button>

            {/* Functional Global Search */}
            <div ref={searchRef} className="relative w-full max-w-md">
              <div className="flex items-center gap-2 rounded-full border border-[#E5E4E2] bg-white px-3.5 py-2 shadow-2xs focus-within:border-[#6F4E37]">
                <Search size={16} className="shrink-0 text-[#615349]" />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setSearchFocused(true)
                  }}
                  placeholder="Search weddings, vendors, guests…"
                  aria-label="Search weddings, vendors, or guests"
                  className="w-full bg-transparent text-sm text-[#29211C] placeholder:text-[#7D6E64] focus:outline-none"
                />
              </div>

              {searchFocused && searchQuery.trim() && (
                <div className="absolute left-0 right-0 top-full z-30 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-[#E5E4E2] bg-white p-2 shadow-lg">
                  {searchResults.length === 0 ? (
                    <p className="px-3 py-2.5 text-xs text-[#615349]">
                      No weddings, vendors, or guests match &ldquo;{searchQuery.trim()}&rdquo;.
                    </p>
                  ) : (
                    searchResults.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSearchFocused(false)
                          setSearchQuery('')
                          navigate(item.to)
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-[#FAF9F7]"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-[#29211C]">
                            {item.title}
                          </div>
                          <div className="truncate text-xs text-[#615349]">{item.subtitle}</div>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#E6E0F0] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#29211C]">
                          {item.kind}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* Operational Notifications */}
            <div ref={alertsRef} className="relative">
              <button
                type="button"
                aria-label={`Operational notifications (${alerts.length})`}
                onClick={() => setAlertsOpen((v) => !v)}
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E4E2] bg-white text-[#29211C] hover:bg-[#E6E0F0]/50"
              >
                <Bell size={18} />
                {alerts.length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#6F4E37] px-1 text-[10px] font-bold text-white tabular-nums">
                    {alerts.length > 99 ? '99+' : alerts.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 top-full z-30 mt-2 w-80 max-w-[90vw] rounded-2xl border border-[#E5E4E2] bg-white p-3 shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#E5E4E2] pb-2">
                    <span className="font-editorial text-base font-semibold text-[#29211C]">
                      Operational alerts
                    </span>
                    <span className="text-xs text-[#615349] tabular-nums">{alerts.length} active</span>
                  </div>
                  <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
                    {alerts.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#615349]">
                        No overdue tasks, late vendors, or open alerts.
                      </p>
                    ) : (
                      alerts.slice(0, 12).map((alert) => (
                        <button
                          key={alert.id}
                          type="button"
                          onClick={() => {
                            setAlertsOpen(false)
                            navigate(alert.to)
                          }}
                          className="flex w-full items-start gap-2.5 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-left hover:border-[#6F4E37]/40"
                        >
                          <AlertTriangle
                            size={15}
                            className={`mt-0.5 shrink-0 ${
                              alert.severity === 'danger' ? 'text-[#A62626]' : 'text-[#7A4B16]'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[#29211C]">
                              {alert.title}
                            </div>
                            <div className="truncate text-[11px] text-[#615349]">{alert.subtitle}</div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Authenticated Staff Profile + Logout */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex min-h-[40px] items-center gap-2.5 rounded-full border border-[#E5E4E2] bg-white py-1 pl-1.5 pr-3 text-left hover:bg-[#FAF9F7]"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#E6E0F0] text-xs font-bold text-[#6F4E37]">
                  {initials}
                </span>
                <div className="hidden min-w-0 sm:block">
                  <div className="truncate text-xs font-semibold leading-tight text-[#29211C]">
                    {staff?.display_name ?? 'Staff member'}
                  </div>
                  <div className="text-[11px] leading-tight text-[#615349]">{roleLabel}</div>
                </div>
                <ChevronDown size={14} className="text-[#615349]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-full z-30 mt-2 w-56 rounded-2xl border border-[#E5E4E2] bg-white p-2 shadow-xl">
                  <div className="border-b border-[#E5E4E2] px-3 py-2">
                    <div className="text-sm font-semibold text-[#29211C]">
                      {staff?.display_name ?? 'Staff'}
                    </div>
                    <div className="text-xs text-[#615349]">{roleLabel}</div>
                  </div>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-[#29211C] no-underline hover:bg-[#FAF9F7]"
                  >
                    <Settings size={15} /> Workspace settings
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#A62626] hover:bg-[#FDF0F0]"
                  >
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto min-w-0 w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
