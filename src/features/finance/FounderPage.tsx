import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { addDaysISODate, formatDateIST, todayIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { formatINR } from '../../lib/money'
import type { Receivable, SeasonRow, VendorBalance, VendorPerformance } from '../../types/domain'
import { buildSeasonCsv, getSeason, getUpcoming, getVendorPerformance } from './service'

export default function FounderPage() {
  const [fromDate, setFromDate] = useState(() => addDaysISODate(todayIST(), -180))
  const [toDate, setToDate] = useState(() => addDaysISODate(todayIST(), 180))
  const [upcomingDays, setUpcomingDays] = useState(30)

  const [seasonRows, setSeasonRows] = useState<SeasonRow[]>([])
  const [vendorPerf, setVendorPerf] = useState<VendorPerformance[]>([])
  const [upcomingRecs, setUpcomingRecs] = useState<Receivable[]>([])
  const [upcomingVendors, setUpcomingVendors] = useState<VendorBalance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAll = useCallback(async () => {
    try {
      setError('')
      const [season, perf, up] = await Promise.all([
        getSeason(fromDate, toDate),
        getVendorPerformance(fromDate, toDate),
        getUpcoming(upcomingDays),
      ])
      setSeasonRows(season)
      setVendorPerf(perf)
      setUpcomingRecs(up.receivables)
      setUpcomingVendors(up.vendors)
    } catch (err) {
      setError(err instanceof AppError ? err.message : 'Unable to load founder analytics.')
    } finally {
      setLoading(false)
    }
  }, [fromDate, toDate, upcomingDays])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const totals = useMemo(() => {
    let revenue = 0
    let clientPaid = 0
    let receivable = 0
    let totalCost = 0
    let vendorPayable = 0
    let profit = 0
    let finalizedCount = 0

    for (const r of seasonRows) {
      revenue += r.revenue_paise
      clientPaid += r.client_paid_paise
      receivable += r.receivable_paise
      totalCost += r.vendor_cost_paise + r.internal_extra_cost_paise + r.labour_cost_paise
      vendorPayable += r.vendor_outstanding_paise
      profit += r.profit_paise
      if (r.finalized) finalizedCount += 1
    }
    const marginPct = revenue > 0 ? (profit / revenue) * 100 : null
    return { revenue, clientPaid, receivable, totalCost, vendorPayable, profit, marginPct, finalizedCount }
  }, [seasonRows])

  const coupleByWeddingId = useMemo(
    () => new Map(seasonRows.map((r) => [r.wedding_id, r.couple_name])),
    [seasonRows],
  )

  const chartData = useMemo(
    () =>
      seasonRows.map((r) => ({
        name: r.couple_name,
        Revenue: Math.round(r.revenue_paise / 100),
        Cost: Math.round((r.vendor_cost_paise + r.internal_extra_cost_paise + r.labour_cost_paise) / 100),
        Profit: Math.round(r.profit_paise / 100),
      })),
    [seasonRows],
  )

  function handleDownloadCsv() {
    const csv = buildSeasonCsv(seasonRows)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `knotos-season-${fromDate}-to-${toDate}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>Agency profitability &amp; analytics</h1>
          <p className="text-sm opacity-75">
            Confirmed and completed weddings across the selected season range. Unfinalized weddings reflect projected
            profit.
          </p>
        </div>
        <button type="button" disabled={seasonRows.length === 0} onClick={handleDownloadCsv}>
          <span className="inline-flex items-center gap-1.5">
            <Download size={15} /> Export season CSV
          </span>
        </button>
      </header>

      <div className="card flex flex-wrap items-end gap-4">
        <label>
          Season start (IST)
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </label>
        <label>
          Season end (IST)
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </label>
        <label>
          Due horizon (days)
          <select value={upcomingDays} onChange={(e) => setUpcomingDays(Number(e.target.value))}>
            <option value={7}>Overdue + 7 days</option>
            <option value={30}>Overdue + 30 days</option>
            <option value={90}>Overdue + 90 days</option>
          </select>
        </label>
        <button type="button" onClick={() => void loadAll()}>Apply</button>
      </div>

      {error && <p role="alert" className="card border-red-700/30 bg-red-50 text-sm text-red-800">{error}</p>}

      {loading ? (
        <div className="card"><p>Loading agency analytics…</p></div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card">
              <div className="text-xs uppercase opacity-70">Earned revenue ({seasonRows.length} weddings)</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(totals.revenue)}</div>
              <p className="text-xs opacity-75">
                Collected {formatINR(totals.clientPaid)} · Due {formatINR(totals.receivable)}
              </p>
            </div>
            <div className="card">
              <div className="text-xs uppercase opacity-70">Total costs (vendor + internal + labour)</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(totals.totalCost)}</div>
              <p className="text-xs opacity-75">Vendor payable: {formatINR(totals.vendorPayable)}</p>
            </div>
            <div className={`card ${totals.profit < 0 ? 'border-red-700/40 bg-red-50/60' : ''}`}>
              <div className="text-xs uppercase opacity-70">
                {totals.finalizedCount === seasonRows.length && seasonRows.length > 0
                  ? 'Finalized season profit'
                  : 'Projected season profit'}
              </div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(totals.profit)}</div>
              <p className="text-xs opacity-75">
                Margin: {totals.marginPct !== null ? `${totals.marginPct.toFixed(1)}%` : '—'}
              </p>
            </div>
            <div className="card">
              <div className="text-xs uppercase opacity-70">Due / overdue items</div>
              <div className="mt-1 text-2xl font-semibold">{upcomingRecs.length + upcomingVendors.length}</div>
              <p className="text-xs opacity-75">
                {upcomingRecs.length} client · {upcomingVendors.length} vendor
              </p>
            </div>
          </div>

          {chartData.length > 0 && (
            <article className="card space-y-3">
              <h2>Revenue vs cost by wedding (₹ INR)</h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                    <Legend />
                    <Bar dataKey="Revenue" fill="#165A46" />
                    <Bar dataKey="Cost" fill="#A67C36" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>
          )}

          {/* Season P&L Table */}
          <article className="card overflow-x-auto space-y-3">
            <h2>Wedding profitability breakdown</h2>
            {seasonRows.length === 0 ? (
              <p className="text-sm opacity-75">No confirmed or completed weddings in this date range.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Wedding</th>
                    <th>Stage</th>
                    <th>Revenue</th>
                    <th>Total Cost</th>
                    <th>Profit</th>
                    <th>Margin</th>
                    <th>Client Due</th>
                    <th>Vendor Due</th>
                  </tr>
                </thead>
                <tbody>
                  {seasonRows.map((row) => {
                    const rowCost =
                      row.vendor_cost_paise + row.internal_extra_cost_paise + row.labour_cost_paise
                    return (
                      <tr key={row.wedding_id}>
                        <td>
                          <Link className="font-medium" to={`/weddings/${row.wedding_id}/finance`}>
                            {row.couple_name}
                          </Link>
                          <div className="text-xs opacity-75">
                            {row.city} · {formatDateIST(row.start_date)}
                          </div>
                        </td>
                        <td>
                          <span className="capitalize text-xs">{row.status}</span>
                          <div className="text-[11px] opacity-70">
                            {row.finalized ? 'Finalized' : 'Projected'}
                          </div>
                        </td>
                        <td className="tabular-nums">{formatINR(row.revenue_paise)}</td>
                        <td className="tabular-nums">{formatINR(rowCost)}</td>
                        <td className={`tabular-nums font-semibold ${row.profit_paise < 0 ? 'text-red-800' : ''}`}>
                          {formatINR(row.profit_paise)}
                        </td>
                        <td className="tabular-nums">
                          {row.margin_pct !== null ? `${row.margin_pct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="tabular-nums">{formatINR(row.receivable_paise)}</td>
                        <td className="tabular-nums">{formatINR(row.vendor_outstanding_paise)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </article>

          {/* Upcoming & Overdue Dues + Vendor Performance */}
          <div className="grid gap-6 lg:grid-cols-2">
            <article className="card overflow-x-auto space-y-3">
              <h2>Upcoming &amp; overdue dues ({upcomingDays}d)</h2>
              {upcomingRecs.length === 0 && upcomingVendors.length === 0 ? (
                <p className="text-sm opacity-75">No outstanding client or vendor dues in this window.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Side / Wedding</th>
                      <th>Item</th>
                      <th>Due</th>
                      <th>Outstanding</th>
                    </tr>
                  </thead>
                  <tbody>
                    {upcomingRecs.map((rec) => (
                      <tr key={`rec-${rec.target_id}`}>
                        <td className="text-xs">
                          <span className="font-medium">Client</span> ·{' '}
                          <Link to={`/weddings/${rec.wedding_id}/finance`}>
                            {coupleByWeddingId.get(rec.wedding_id) ?? rec.wedding_id.slice(0, 8)}
                          </Link>
                        </td>
                        <td className="text-sm">{rec.label}</td>
                        <td className="text-xs">{formatDateIST(rec.due_on)} ({rec.status})</td>
                        <td className="tabular-nums font-semibold">{formatINR(rec.outstanding_paise)}</td>
                      </tr>
                    ))}
                    {upcomingVendors.map((vb) => (
                      <tr key={`ven-${vb.award_id}`}>
                        <td className="text-xs">
                          <span className="font-medium">Vendor</span> ·{' '}
                          <Link to={`/weddings/${vb.wedding_id}/finance`}>
                            {coupleByWeddingId.get(vb.wedding_id) ?? vb.wedding_id.slice(0, 8)}
                          </Link>
                        </td>
                        <td className="text-sm">
                          Invoice: {vb.invoice_status}
                          {vb.invoice_status !== 'approved' ? ' (forecast)' : ''}
                        </td>
                        <td className="text-xs">{formatDateIST(vb.due_on)}</td>
                        <td className="tabular-nums font-semibold">{formatINR(vb.outstanding_paise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </article>

            <article className="card overflow-x-auto space-y-3">
              <h2>Vendor performance (awarded weddings)</h2>
              {vendorPerf.length === 0 ? (
                <p className="text-sm opacity-75">No awarded vendor activity in this date range.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Vendor</th>
                      <th>Awards</th>
                      <th>Checked in</th>
                      <th>On-time %</th>
                      <th>Incidents</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendorPerf.map((vp) => (
                      <tr key={vp.vendor_id}>
                        <td className="font-medium">{vp.name}</td>
                        <td className="tabular-nums">{vp.awarded_count}</td>
                        <td className="tabular-nums">{vp.checked_in_count}</td>
                        <td className="tabular-nums">
                          {vp.on_time_pct !== null ? `${vp.on_time_pct.toFixed(0)}%` : '—'}
                        </td>
                        <td className="tabular-nums">{vp.incident_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </article>
          </div>
        </>
      )}
    </section>
  )
}
