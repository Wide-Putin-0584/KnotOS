import type { ReactNode } from 'react'

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  action,
  backLink,
  className = '',
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  action?: ReactNode
  backLink?: ReactNode
  className?: string
}) {
  return (
    <header className={`flex flex-wrap items-end justify-between gap-4 ${className}`}>
      <div className="min-w-0 space-y-1">
        {backLink && <div className="mb-1 text-xs font-medium text-[#6F4E37]">{backLink}</div>}
        {eyebrow && (
          <p className="font-caps text-base tracking-[0.18em] text-[#6F4E37] uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="font-editorial text-2xl font-semibold text-[#29211C] sm:text-3xl">{title}</h1>
        {subtitle && <p className="max-w-2xl text-sm text-[#615349]">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2.5">{action}</div>}
    </header>
  )
}
