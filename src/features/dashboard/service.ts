import { addDaysISODate, todayIST } from '../../lib/dates'
import { mapSupabaseError, requireSupabase, toSafeNumber } from '../../lib/errors'
import { listWeddings } from '../crm/service'
import { getSeason, getUpcoming, getVendorPerformance } from '../finance/service'
import type {
  Award,
  Extra,
  Guest,
  Incident,
  Invoice,
  Payment,
  Receivable,
  SeasonRow,
  Task,
  UUID,
  Vendor,
  VendorBalance,
  VendorPerformance,
  VendorSlot,
  Wedding,
} from '../../types/domain'

export interface OperationalAlert {
  id: string
  kind: 'late_vendor' | 'incident' | 'overdue_task' | 'overdue_due' | 'pending_extra'
  severity: 'danger' | 'warning'
  title: string
  subtitle: string
  to: string
  weddingId: UUID
}

export interface SearchEntry {
  id: string
  kind: 'wedding' | 'vendor' | 'guest'
  title: string
  subtitle: string
  to: string
}

export interface DashboardSnapshot {
  weddings: Wedding[]
  upcomingWeddings: Wedding[]
  vendors: Vendor[]
  slots: VendorSlot[]
  guests: Guest[]
  tasks: Task[]
  awards: Award[]
  incidents: Incident[]
  extras: Extra[]
  invoices: Invoice[]
  payments: Payment[]
  seasonRows: SeasonRow[]
  vendorPerformance: VendorPerformance[]
  upcomingReceivables: Receivable[]
  upcomingVendors: VendorBalance[]
  alerts: OperationalAlert[]
  searchEntries: SearchEntry[]
  metrics: {
    upcomingWeddingsCount: number
    confirmedUpcomingCount: number
    pipelineCount: number
    totalGuestsInvited: number
    totalGuestsConfirmed: number
    clientCashReceivedPaise: number
    clientReceivablePaise: number
    contractedRevenuePaise: number
    committedExpensesPaise: number
    vendorDisbursedPaise: number
    vendorPayablePaise: number
    projectedProfitPaise: number
  }
}

export async function loadAgencySnapshot(): Promise<DashboardSnapshot> {
  const client = requireSupabase()
  const today = todayIST()
  const seasonFrom = addDaysISODate(today, -365)
  const seasonTo = addDaysISODate(today, 730)

  const [
    weddings,
    seasonRows,
    vendorPerformance,
    upcoming,
    vendorsRes,
    slotsRes,
    quotesRes,
    guestsRes,
    tasksRes,
    awardsRes,
    checkinsRes,
    incidentsRes,
    extrasRes,
    invoicesRes,
    paymentsRes,
  ] = await Promise.all([
    listWeddings(),
    getSeason(seasonFrom, seasonTo),
    getVendorPerformance(seasonFrom, seasonTo),
    getUpcoming(30),
    client.from('vendors').select('*').order('name'),
    client.from('vendor_slots').select('*'),
    client.from('quotations').select('id, vendor_id, status'),
    client.from('guests').select('*').order('name'),
    client.from('tasks').select('*').order('due_on'),
    client.from('awards').select('*'),
    client.from('checkins').select('award_id, arrived_at'),
    client.from('incidents').select('*').order('created_at', { ascending: false }),
    client.from('extras').select('*').order('created_at', { ascending: false }),
    client.from('invoices').select('*').order('due_on'),
    client.from('payments').select('*').order('paid_at', { ascending: false }),
  ])

  for (const res of [
    vendorsRes,
    slotsRes,
    quotesRes,
    guestsRes,
    tasksRes,
    awardsRes,
    checkinsRes,
    incidentsRes,
    extrasRes,
    invoicesRes,
    paymentsRes,
  ]) {
    if (res.error) throw mapSupabaseError(res.error, 'Failed to load workspace summary.')
  }

  const vendors = vendorsRes.data ?? []
  const slots = slotsRes.data ?? []
  const quotes = quotesRes.data ?? []
  const guests = guestsRes.data ?? []
  const tasks = tasksRes.data ?? []
  const awards: Award[] = (awardsRes.data ?? []).map((a) => ({
    ...a,
    agreed_paise: toSafeNumber(a.agreed_paise, 'agreed_paise'),
  }))
  const checkins = checkinsRes.data ?? []
  const incidents = incidentsRes.data ?? []
  const extras: Extra[] = (extrasRes.data ?? []).map((e) => ({
    ...e,
    unit_cost_paise: toSafeNumber(e.unit_cost_paise, 'unit_cost_paise'),
    unit_charge_paise: toSafeNumber(e.unit_charge_paise, 'unit_charge_paise'),
  }))
  const invoices: Invoice[] = (invoicesRes.data ?? []).map((inv) => ({
    ...inv,
    billed_base_paise: toSafeNumber(inv.billed_base_paise, 'billed_base_paise'),
    billed_extra_paise: toSafeNumber(inv.billed_extra_paise, 'billed_extra_paise'),
  }))
  const payments: Payment[] = (paymentsRes.data ?? []).map((p) => ({
    ...p,
    amount_paise: toSafeNumber(p.amount_paise, 'amount_paise'),
  }))

  const weddingById = new Map(weddings.map((w) => [w.id, w]))
  const vendorById = new Map(vendors.map((v) => [v.id, v]))
  const slotById = new Map(slots.map((s) => [s.id, s]))
  const quoteVendor = new Map(quotes.map((q) => [q.id, q.vendor_id]))
  const checkedInAwards = new Set(checkins.map((c) => c.award_id))

  const upcomingWeddings = weddings.filter(
    (w) => w.status !== 'completed' && w.end_date >= today,
  )
  const confirmedUpcomingCount = upcomingWeddings.filter((w) => w.status === 'confirmed').length
  const pipelineCount = weddings.filter(
    (w) => w.status === 'enquiry' || w.status === 'consultation' || w.status === 'proposal',
  ).length

  const totalGuestsInvited = guests.reduce((s, g) => s + g.party_size, 0)
  const totalGuestsConfirmed = guests.reduce((s, g) => s + g.attending_count, 0)

  const clientCashReceivedPaise = payments
    .filter((p) => p.kind === 'client_milestone' || p.kind === 'client_extra')
    .reduce((s, p) => s + p.amount_paise, 0)

  const vendorDisbursedPaise = payments
    .filter((p) => p.kind === 'vendor_advance' || p.kind === 'vendor_settlement')
    .reduce((s, p) => s + p.amount_paise, 0)

  const contractedRevenuePaise = seasonRows.reduce((s, r) => s + r.revenue_paise, 0)
  const clientReceivablePaise = seasonRows.reduce((s, r) => s + r.receivable_paise, 0)
  const committedExpensesPaise = seasonRows.reduce(
    (s, r) => s + r.vendor_cost_paise + r.internal_extra_cost_paise + r.labour_cost_paise,
    0,
  )
  const vendorPayablePaise = seasonRows.reduce((s, r) => s + r.vendor_outstanding_paise, 0)
  const projectedProfitPaise = seasonRows.reduce((s, r) => s + r.profit_paise, 0)

  // Build real operational alerts
  const alerts: OperationalAlert[] = []
  const nowMs = Date.now()

  for (const aw of awards) {
    const w = weddingById.get(aw.wedding_id)
    if (!w || w.status === 'completed') continue
    if (aw.expected_arrival_at && !checkedInAwards.has(aw.id)) {
      const expMs = new Date(aw.expected_arrival_at).getTime()
      if (expMs < nowMs) {
        const diffMin = Math.max(1, Math.round((nowMs - expMs) / 60000))
        const vid = quoteVendor.get(aw.quote_id)
        const vName = vid ? vendorById.get(vid)?.name : undefined
        const slot = slotById.get(aw.slot_id)
        alerts.push({
          id: `late-${aw.id}`,
          kind: 'late_vendor',
          severity: 'danger',
          title: `Late vendor: ${vName ?? slot?.label ?? 'Awarded vendor'}`,
          subtitle: `${w.couple_name} · ${diffMin}m overdue for check-in`,
          to: `/weddings/${w.id}/live`,
          weddingId: w.id,
        })
      }
    }
  }

  for (const inc of incidents) {
    if (inc.status === 'resolved') continue
    const w = weddingById.get(inc.wedding_id)
    alerts.push({
      id: `inc-${inc.id}`,
      kind: 'incident',
      severity: inc.priority === 'critical' || inc.priority === 'high' ? 'danger' : 'warning',
      title: `Incident (${inc.priority}): ${inc.title}`,
      subtitle: w ? `${w.couple_name} · ${inc.status.replace('_', ' ')}` : inc.status,
      to: `/weddings/${inc.wedding_id}/live`,
      weddingId: inc.wedding_id,
    })
  }

  for (const ex of extras) {
    if (ex.status !== 'pending') continue
    const w = weddingById.get(ex.wedding_id)
    alerts.push({
      id: `extra-${ex.id}`,
      kind: 'pending_extra',
      severity: 'warning',
      title: `Pending extra approval: ${ex.description}`,
      subtitle: w ? `${w.couple_name} · qty ${ex.quantity}` : `qty ${ex.quantity}`,
      to: `/weddings/${ex.wedding_id}/finance`,
      weddingId: ex.wedding_id,
    })
  }

  for (const rec of upcoming.receivables) {
    if (rec.status !== 'overdue') continue
    const w = weddingById.get(rec.wedding_id)
    alerts.push({
      id: `rec-${rec.target_id}`,
      kind: 'overdue_due',
      severity: 'danger',
      title: `Overdue payment: ${rec.label}`,
      subtitle: w ? `${w.couple_name} · Due ${rec.due_on}` : `Due ${rec.due_on}`,
      to: `/weddings/${rec.wedding_id}/finance`,
      weddingId: rec.wedding_id,
    })
  }

  const overdueTasks = tasks.filter((t) => t.status !== 'done' && t.due_on < today)
  const overdueByWedding = new Map<UUID, number>()
  for (const t of overdueTasks) {
    overdueByWedding.set(t.wedding_id, (overdueByWedding.get(t.wedding_id) ?? 0) + 1)
  }
  for (const [wid, count] of overdueByWedding.entries()) {
    const w = weddingById.get(wid)
    alerts.push({
      id: `tasks-${wid}`,
      kind: 'overdue_task',
      severity: 'warning',
      title: `${count} overdue planning task${count === 1 ? '' : 's'}`,
      subtitle: w ? `${w.couple_name} · Requires planner update` : 'Planning checklist',
      to: `/weddings/${wid}/tasks`,
      weddingId: wid,
    })
  }

  // Search index across weddings, vendors, guests
  const searchEntries: SearchEntry[] = [
    ...weddings.map((w) => ({
      id: `w-${w.id}`,
      kind: 'wedding' as const,
      title: w.couple_name,
      subtitle: `${w.city}${w.venue ? ` · ${w.venue}` : ''} · ${w.status}`,
      to: `/weddings/${w.id}`,
    })),
    ...vendors.map((v) => ({
      id: `v-${v.id}`,
      kind: 'vendor' as const,
      title: v.name,
      subtitle: `Vendor · ${v.category}${v.phone ? ` · ${v.phone}` : ''}`,
      to: `/vendors`,
    })),
    ...guests.slice(0, 150).map((g) => ({
      id: `g-${g.id}`,
      kind: 'guest' as const,
      title: g.name,
      subtitle: `Guest · ${weddingById.get(g.wedding_id)?.couple_name ?? 'Wedding'} · ${g.rsvp}`,
      to: `/weddings/${g.wedding_id}/guests`,
    })),
  ]

  return {
    weddings,
    upcomingWeddings,
    vendors,
    slots,
    guests,
    tasks,
    awards,
    incidents,
    extras,
    invoices,
    payments,
    seasonRows,
    vendorPerformance,
    upcomingReceivables: upcoming.receivables,
    upcomingVendors: upcoming.vendors,
    alerts,
    searchEntries,
    metrics: {
      upcomingWeddingsCount: upcomingWeddings.length,
      confirmedUpcomingCount,
      pipelineCount,
      totalGuestsInvited,
      totalGuestsConfirmed,
      clientCashReceivedPaise,
      clientReceivablePaise,
      contractedRevenuePaise,
      committedExpensesPaise,
      vendorDisbursedPaise,
      vendorPayablePaise,
      projectedProfitPaise,
    },
  }
}
