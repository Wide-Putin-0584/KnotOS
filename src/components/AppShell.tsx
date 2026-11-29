import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Boxes, CircleUserRound, Home, LogOut, Menu, Network, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useAuth } from '../app/AuthProvider'
import { supabase } from '../lib/supabase'

const links = [
  { to: '/', label: 'Overview', icon: Home, end: true },
  { to: '/developer-one', label: 'Developer One', icon: Boxes },
  { to: '/developer-two', label: 'Developer Two', icon: Boxes },
  { to: '/developer-three', label: 'Developer Three', icon: Boxes },
  { to: '/developer-four', label: 'Developer Four', icon: Boxes },
]

export default function AppShell() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const { session } = useAuth()
  const navigate = useNavigate()

  async function signOut() { await supabase?.auth.signOut(); navigate('/login') }

  return <div className="min-h-screen bg-slate-50 text-slate-900">
    {mobileOpen && <button aria-label="Close navigation" className="fixed inset-0 z-20 bg-slate-950/30 lg:hidden" onClick={() => setMobileOpen(false)} />}
    <aside className={`fixed inset-y-0 left-0 z-30 flex flex-col border-r border-slate-200 bg-white transition-all ${collapsed ? 'w-[76px]' : 'w-64'} ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
      <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white"><Network size={19} /></div>{!collapsed && <span className="text-lg font-semibold tracking-tight">KnotOS</span>}</div>
      <div className="px-3 pt-6"><p className={`${collapsed ? 'sr-only' : ''} px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400`}>Workspace</p><nav className="space-y-1">{links.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} title={collapsed ? label : undefined} onClick={() => setMobileOpen(false)} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'} ${collapsed ? 'justify-center' : ''}`}><Icon size={18} /><span className={collapsed ? 'sr-only' : ''}>{label}</span></NavLink>)}</nav></div>
      <div className="mt-auto border-t border-slate-100 p-3"><div className={`flex items-center gap-3 rounded-lg px-2 py-2 ${collapsed ? 'justify-center' : ''}`}><CircleUserRound className="shrink-0 text-slate-400" size={20} />{!collapsed && <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium text-slate-700">{session?.user.email}</p><p className="text-[11px] text-slate-400">Signed in</p></div>}<button className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Sign out" onClick={signOut}><LogOut size={16} /></button></div></div>
    </aside>
    <div className={`transition-[padding] ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-64'}`}>
      <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-7"><div className="flex items-center gap-3"><button className="rounded-md p-2 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19} /></button><button className="hidden rounded-md p-2 text-slate-500 hover:bg-slate-100 lg:inline-flex" onClick={() => setCollapsed(!collapsed)} aria-label="Toggle sidebar">{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button><span className="text-sm font-medium text-slate-600">Workspace</span></div><div className="hidden items-center gap-2 text-xs text-slate-400 sm:flex"><span className="h-2 w-2 rounded-full bg-emerald-500" />Connected</div></header>
      <main className="mx-auto max-w-7xl p-5 sm:p-8"><Outlet /></main>
    </div>
  </div>
}
