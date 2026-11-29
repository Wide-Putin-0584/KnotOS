import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { Button } from './Button'

export function LoadingSkeleton({
  rows = 3,
  label = 'Loading…',
}: {
  rows?: number
  label?: string
}) {
  return (
    <div
      className="space-y-3 rounded-2xl border border-[#E5E4E2] bg-white p-5"
      role="status"
      aria-label={label}
    >
      <div className="h-4 w-40 animate-pulse rounded bg-[#E6E0F0]/70" />
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-10 w-full animate-pulse rounded-xl bg-[#FAF9F7]"
        />
      ))}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E5E4E2] bg-white px-6 py-10 text-center">
      {icon && (
        <span className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-[#E6E0F0] text-[#6F4E37]">
          {icon}
        </span>
      )}
      <h3 className="font-editorial text-lg font-semibold text-[#29211C]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#615349]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#A62626]/30 bg-[#FDF0F0] p-5 text-sm text-[#A62626]"
    >
      <div className="flex items-center gap-3">
        <AlertTriangle size={18} className="shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  )
}

export function AlertBanner({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warning' | 'danger' | 'success'
  children: ReactNode
}) {
  const styles =
    tone === 'danger'
      ? 'border-[#A62626]/30 bg-[#FDF0F0] text-[#A62626]'
      : tone === 'warning'
        ? 'border-[#7A4B16]/30 bg-[#FBF3E6] text-[#7A4B16]'
        : tone === 'success'
          ? 'border-[#6F4E37]/25 bg-[#F3ECE7] text-[#29211C]'
          : 'border-[#D6CBE8] bg-[#F4F1F9] text-[#29211C]'

  const Icon =
    tone === 'danger' || tone === 'warning'
      ? AlertTriangle
      : tone === 'success'
        ? CheckCircle2
        : Info

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${styles}`}
    >
      <Icon size={17} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
