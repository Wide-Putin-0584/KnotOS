import type { ReactNode } from 'react'

export type BadgeTone = 'neutral' | 'mocha' | 'lavender' | 'warning' | 'danger' | 'dark'

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[#FAF9F7] text-[#615349] border-[#E5E4E2]',
  mocha: 'bg-[#F3ECE7] text-[#6F4E37] border-[#6F4E37]/25',
  lavender: 'bg-[#E6E0F0] text-[#29211C] border-[#D6CBE8]',
  warning: 'bg-[#FBF3E6] text-[#7A4B16] border-[#7A4B16]/25',
  danger: 'bg-[#FDF0F0] text-[#A62626] border-[#A62626]/25',
  dark: 'bg-[#29211C] text-white border-[#29211C]',
}

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: BadgeTone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

export function statusTone(status: string): BadgeTone {
  const s = status.toLowerCase()
  if (['confirmed', 'completed', 'done', 'selected', 'approved', 'paid', 'accepted', 'resolved', 'arrived_on_time', 'arrived'].includes(s)) {
    return 'mocha'
  }
  if (['proposal', 'consultation', 'in_progress', 'running', 'received', 'expected', 'partial'].includes(s)) {
    return 'lavender'
  }
  if (['late', 'overdue', 'delayed', 'blocked', 'rejected', 'critical', 'declined', 'high'].includes(s)) {
    return 'danger'
  }
  if (['pending', 'requested', 'draft', 'open', 'arrived_late', 'warning', 'medium'].includes(s)) {
    return 'warning'
  }
  return 'neutral'
}
