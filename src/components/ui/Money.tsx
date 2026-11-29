import { formatINR } from '../../lib/money'
import type { Paise } from '../../types/domain'

export function Money({
  paise,
  className = '',
}: {
  paise: Paise | null | undefined
  className?: string
}) {
  return (
    <span className={`tabular-nums ${className}`}>
      {paise == null ? '—' : formatINR(paise)}
    </span>
  )
}
