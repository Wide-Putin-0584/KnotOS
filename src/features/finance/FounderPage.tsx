import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  BarChart3,
  Download,
  IndianRupee,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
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
import {
  Badge,
  Button,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
  StatCard,
  statusTone,
} from '../../components/ui'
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
    link.download = `seven-knot-season-${fromDate}-to-${toDate}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Seven Knot • Financial Intelligence"
        title="Agency Profitability & Analytics"
        subtitle="Confirmed and completed weddings across the selected season range. Unfinalized weddings reflect projected profit."
        action={
          <Button variant="primary" disabled={seasonRows.length === 0} onClick={handleDownloadCsv}>
            <Download size={15} />
            Export season CSV
          </Button>
        }
      />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <Field label="Season start (IST)">
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </Field>
          <Field label="Season end (IST)">
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </Field>
          <Field label="Due horizon">
            <Select value={upcomingDays} onChange={(e) => setUpcomingDays(Number(e.target.value))}>
              <option value={7}>Overdue + 7 days</option>
              <option value={30}>Overdue + 30 days</option>
              <option value={90}>Overdue + 90 days</option>
            </Select>
          </Field>
          <div>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => {
                setLoading(true)
                void loadAll()
              }}
            >
              Apply filter
            </Button>
          </div>
        </div>
      </Card>

      {error && (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true)
            void loadAll()
          }}
        />
      )}

      {loading ? (
        <LoadingSkeleton rows={5} label="Loading agency analytics" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={`Earned Revenue (${seasonRows.length} weddings)`}
              value={formatINR(totals.revenue)}
              subtext={`Collected ${formatINR(totals.clientPaid)} · Due ${formatINR(totals.receivable)}`}
              icon={<IndianRupee size={18} />}
            />
            <StatCard
              label="Total Costs (Vendor + Internal + Labour)"
              value={formatINR(totals.totalCost)}
              subtext={`Vendor payable: ${formatINR(totals.vendorPayable)}`}
              icon={<Wallet size={18} />}
            />
            <StatCard
              label={
                totals.finalizedCount === seasonRows.length && seasonRows.length > 0
                  ? 'Finalized Season Profit'
                  : 'Projected Season Profit'
              }
              tone={totals.profit < 0 ? 'alert' : 'lavender'}
              value={
                <span className={totals.profit < 0 ? 'text-[#A62626]' : 'text-[#29211C]'}>
                  {formatINR(totals.profit)}
                </span>
              }
              pill={totals.marginPct !== null ? `${totals.marginPct.toFixed(1)}% margin` : undefined}
              subtext={`${totals.finalizedCount} of ${seasonRows.length} weddings finalized`}
              icon={totals.profit < 0 ? <TrendingDown size={18} /> : <TrendingUp size={18} />}
            />
            <StatCard
              label="Due / Overdue Items"
              value={upcomingRecs.length + upcomingVendors.length}
              tone={upcomingRecs.length + upcomingVendors.length > 0 ? 'alert' : 'default'}
              subtext={`${upcomingRecs.length} client · ${upcomingVendors.length} vendor`}
              icon={<AlertCircle size={18} />}
            />
          </div>

          {chartData.length > 0 && (
            <Card className="space-y-4">
              <CardHeader
                title="Revenue vs Cost by Wedding (₹ INR)"
                subtitle="Mocha brown indicates earned revenue; muted lavender shows committed vendor, extra, and labour costs."
                action={
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF9F7] px-3 py-1 text-xs font-medium text-[#615349] border border-[#E5E4E2]">
                    <BarChart3 size={14} className="text-[#6F4E37]" />
                    {chartData.length} weddings
                  </span>
                }
              />
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 20 }}>
                    <CartesianGrid stroke="#E5E4E2" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#615349', fontSize: 11 }}
                      axisLine={{ stroke: '#E5E4E2' }}
                      tickLine={false}
                      minTickGap={16}
                      angle={-18}
                      textAnchor="end"
                      height={56}
                    />
                    <YAxis
                      width={92}
                      tick={{ fill: '#615349', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(val: number) =>
                        Math.abs(val) >= 100000
                          ? `₹${(val / 100000).toFixed(1)}L`
                          : `₹${Number(val).toLocaleString('en-IN')}`
                      }
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E5E4E2',
                        borderRadius: '12px',
                        color: '#29211C',
                        boxShadow: '0 6px 20px rgba(41,33,28,0.08)',
                      }}
                      formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`}
                    />
                    <Legend wrapperStyle={{ fontSize: 12, color: '#615349', paddingTop: 8 }} />
                    <Bar dataKey="Revenue" fill="#6F4E37" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Cost" fill="#8A76A8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <Card className="space-y-4">
            <CardHeader
              title="Wedding Profitability Breakdown"
              subtitle="Click any couple name to inspect milestones, vendor reconciliation, and immutable ledger entries."
            />
            {seasonRows.length === 0 ? (
              <EmptyState
                title="No weddings in selected season"
                description="No confirmed or completed weddings match this date range. Adjust the season dates above."
              />
            ) : (
              <DataTable
                headers={[
                  'Wedding',
                  'Stage',
                  'Revenue',
                  'Total Cost',
                  'Profit',
                  'Margin',
                  'Client Due',
                  'Vendor Due',
                ]}
              >
                {seasonRows.map((row) => {
                  const rowCost =
                    row.vendor_cost_paise + row.internal_extra_cost_paise + row.labour_cost_paise
                  return (
                    <tr key={row.wedding_id} className="hover:bg-[#FAF9F7]">
                      <td className="px-4 py-3">
                        <Link
                          className="font-semibold text-[#6F4E37] hover:underline"
                          to={`/weddings/${row.wedding_id}/finance`}
                        >
                          {row.couple_name}
                        </Link>
                        <div className="mt-0.5 text-xs text-[#615349]">
                          {row.city} • {formatDateIST(row.start_date)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                          <span className="text-[11px] text-[#615349]">
                            {row.finalized ? 'Finalized' : 'Projected'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">{formatINR(row.revenue_paise)}</td>
                      <td className="px-4 py-3 tabular-nums">{formatINR(rowCost)}</td>
                      <td
                        className={`px-4 py-3 font-semibold tabular-nums ${
                          row.profit_paise < 0 ? 'text-[#A62626]' : 'text-[#29211C]'
                        }`}
                      >
                        {formatINR(row.profit_paise)}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {row.margin_pct !== null ? `${row.margin_pct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{formatINR(row.receivable_paise)}</td>
                      <td className="px-4 py-3 tabular-nums">{formatINR(row.vendor_outstanding_paise)}</td>
                    </tr>
                  )
                })}
              </DataTable>
            )}
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-4">
              <CardHeader
                title={`Upcoming & Overdue Dues (${upcomingDays}d)`}
                subtitle="Client milestone receivables and vendor invoice obligations due within horizon."
              />
              {upcomingRecs.length === 0 && upcomingVendors.length === 0 ? (
                <EmptyState
                  title="No dues in window"
                  description="No outstanding client receivables or vendor payables match this window."
                />
              ) : (
                <DataTable headers={['Side / Wedding', 'Item', 'Due', 'Outstanding']}>
                  {upcomingRecs.map((rec) => (
                    <tr key={`rec-${rec.target_id}`} className="hover:bg-[#FAF9F7]">
                      <td className="px-4 py-3 text-xs">
                        <Badge tone="lavender" className="mr-1.5">
                          Client
                        </Badge>
                        <Link
                          className="font-medium text-[#6F4E37] hover:underline"
                          to={`/weddings/${rec.wedding_id}/finance`}
                        >
                          {coupleByWeddingId.get(rec.wedding_id) ?? rec.wedding_id.slice(0, 8)}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm">{rec.label}</td>
                      <td className="px-4 py-3 text-xs">
                        <div>{formatDateIST(rec.due_on)}</div>
                        <Badge tone={statusTone(rec.status)} className="mt-1">
                          {rec.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        {formatINR(rec.outstanding_paise)}
                      </td>
                    </tr>
                  ))}
                  {upcomingVendors.map((vb) => (
                    <tr key={`ven-${vb.award_id}`} className="hover:bg-[#FAF9F7]">
                      <td className="px-4 py-3 text-xs">
                        <Badge tone="mocha" className="mr-1.5">
                          Vendor
                        </Badge>
                        <Link
                          className="font-medium text-[#6F4E37] hover:underline"
                          to={`/weddings/${vb.wedding_id}/finance`}
                        >
                          {coupleByWeddingId.get(vb.wedding_id) ?? vb.wedding_id.slice(0, 8)}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        Invoice: <span className="capitalize">{vb.invoice_status}</span>
                        {vb.invoice_status !== 'approved' ? ' (forecast)' : ''}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#615349]">{formatDateIST(vb.due_on)}</td>
                      <td className="px-4 py-3 font-semibold tabular-nums">
                        {formatINR(vb.outstanding_paise)}
                      </td>
                    </tr>
                  ))}
                </DataTable>
              )}
            </Card>

            <Card className="space-y-4">
              <CardHeader
                title="Vendor Performance (Awarded Weddings)"
                subtitle="Check-in punctuality and live operations incident tracking."
              />
              {vendorPerf.length === 0 ? (
                <EmptyState
                  title="No awarded vendor activity"
                  description="Award vendor slots on confirmed weddings to track reliability metrics."
                />
              ) : (
                <DataTable headers={['Vendor', 'Awards', 'Checked in', 'On-time %', 'Incidents']}>
                  {vendorPerf.map((vp) => (
                    <tr key={vp.vendor_id} className="hover:bg-[#FAF9F7]">
                      <td className="px-4 py-3 font-semibold text-[#29211C]">{vp.name}</td>
                      <td className="px-4 py-3 tabular-nums">{vp.awarded_count}</td>
                      <td className="px-4 py-3 tabular-nums">{vp.checked_in_count}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {vp.on_time_pct !== null ? (
                          <Badge tone={vp.on_time_pct >= 80 ? 'mocha' : 'warning'}>
                            {vp.on_time_pct.toFixed(0)}%
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <Badge tone={vp.incident_count > 0 ? 'danger' : 'neutral'}>
                          {vp.incident_count}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </DataTable>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
