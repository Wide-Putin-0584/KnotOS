import type { ReactNode } from 'react'

export function DataTable({
  headers,
  children,
  className = '',
}: {
  headers: ReactNode[]
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`overflow-x-auto rounded-xl border border-[#E5E4E2] bg-white ${className}`}>
      <table className="w-full min-w-[600px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-[#E5E4E2] bg-[#FAF9F7] text-xs font-semibold uppercase tracking-wide text-[#615349]">
            {headers.map((h, i) => (
              <th key={i} className="px-4 py-3">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E5E4E2] text-[#29211C]">{children}</tbody>
      </table>
    </div>
  )
}
