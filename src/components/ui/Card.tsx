import type { ReactNode } from 'react'

export function Card({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={`rounded-2xl border border-[#E5E4E2] bg-white p-5 shadow-[0_2px_12px_rgba(41,33,28,0.05)] ${className}`}
    >
      {children}
    </div>
  )
}

export function CardHeader({
  title,
  subtitle,
  action,
  className = '',
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div>
        <h2 className="font-editorial text-xl font-semibold text-[#29211C]">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-[#615349]">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function StatCard({
  icon,
  label,
  value,
  subtext,
  pill,
  tone = 'default',
  className = '',
}: {
  icon?: ReactNode
  label: string
  value: ReactNode
  subtext?: ReactNode
  pill?: ReactNode
  tone?: 'default' | 'alert' | 'lavender'
  className?: string
}) {
  const toneClass =
    tone === 'alert'
      ? 'border-[#A62626]/30 bg-[#FDF0F0]/50'
      : tone === 'lavender'
        ? 'border-[#D6CBE8] bg-[#F4F1F9]'
        : 'border-[#E5E4E2] bg-white'

  return (
    <div
      className={`min-w-0 flex flex-col justify-between rounded-2xl border p-5 shadow-[0_2px_12px_rgba(41,33,28,0.04)] ${toneClass} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium uppercase tracking-[0.06em] text-[#615349]">
          {label}
        </span>
        {icon && (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E6E0F0] text-[#6F4E37]">
            {icon}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-baseline gap-2">
        <div className="min-w-0 text-xl font-bold leading-tight tracking-tight text-[#29211C] tabular-nums sm:text-2xl 2xl:text-[26px]">
          {value}
        </div>
        {pill && (
          <span className="inline-flex items-center rounded-full bg-[#E6E0F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#29211C] tabular-nums">
            {pill}
          </span>
        )}
      </div>

      {subtext && <p className="mt-2 text-xs text-[#615349]">{subtext}</p>}
    </div>
  )
}
