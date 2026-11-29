import type { useDemo } from '../../lib/demo'

export type WeddingRecord = ReturnType<typeof useDemo>['weddings'][number]
export const money = (amount: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(amount)

export function balances(w: WeddingRecord) {
  const vendors = w.slots.flatMap(slot => {
    const quote = slot.quotes.find(q => q.id === slot.selected)
    if (!quote) return []
    const paid = w.payments.filter(p => p.kind === 'vendor' && p.slotId === slot.id).reduce((sum,p) => sum+p.amount,0)
    return [{slot, quote, paid, remaining: quote.amount-paid}]
  })
  const cost = vendors.reduce((sum,v) => sum+v.quote.amount,0)
  const received = w.payments.filter(p => p.kind === 'client').reduce((sum,p) => sum+p.amount,0)
  const revenue = w.signer ? w.contract : 0
  return {vendors, cost, received, revenue, outstanding: revenue-received, profit: revenue-cost}
}
