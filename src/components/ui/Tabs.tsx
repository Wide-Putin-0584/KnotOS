import { NavLink } from 'react-router-dom'

export interface TabItem {
  to: string
  label: string
  end?: boolean
}

export function Tabs({ items, ariaLabel = 'Section navigation' }: { items: TabItem[]; ariaLabel?: string }) {
  return (
    <nav className="flex flex-wrap gap-2" aria-label={ariaLabel}>
      {items.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            `inline-flex min-h-[38px] items-center rounded-full border px-4 py-1.5 text-sm font-medium no-underline transition-colors ${
              isActive
                ? 'border-[#6F4E37] bg-[#6F4E37] text-white shadow-xs'
                : 'border-[#E5E4E2] bg-white text-[#615349] hover:border-[#6F4E37]/40 hover:bg-[#FAF9F7] hover:text-[#29211C]'
            }`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}
