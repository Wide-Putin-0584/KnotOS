import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { useDemo } from '../../lib/demo'
import { balances, money } from './ledger'

export default function FinancePage() {
  const { weddingId } = useParams()
  const { weddings, save } = useDemo()
  const w = weddings.find(item => item.id === weddingId)
  const [kind, setKind] = useState<'vendor'|'client'>('client')
  const [feedback, setFeedback] = useState('')
  if (!w) return <p>Wedding not found.</p>
  const wedding = w
  const stats = balances(w)
  function record(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const amount = Number(data.get('amount'))
    const reference = String(data.get('reference') || '').trim()
    const slotId = kind === 'client' ? '' : String(data.get('slot'))
    const vendor = stats.vendors.find(v => v.slot.id === slotId)
    const normalize = (value:string) => value.replace(/\s/g,'').toLowerCase()
    if (!reference || !Number.isSafeInteger(amount) || amount <= 0) return setFeedback('Enter a positive whole-rupee amount and a receipt reference.')
    if (weddings.some(item => item.payments.some(p => normalize(p.reference) === normalize(reference)))) return setFeedback('This receipt reference has already been recorded.')
    if (kind === 'vendor' && (!vendor || vendor.slot.invoice !== vendor.quote.amount)) return setFeedback('Match the vendor invoice to the selected quote before recording payment.')
    if (amount > (kind === 'client' ? stats.outstanding : vendor?.remaining ?? 0)) return setFeedback('Payment exceeds the remaining balance.')
    save({...wedding, payments:[...wedding.payments,{id:crypto.randomUUID(), kind, reference, amount, slotId, date:new Date().toISOString().slice(0,10)}]})
    form.reset()
    setKind('client')
    setFeedback('Payment recorded.')
  }

  return <div className="space-y-6"><header><h1>Wedding finance</h1><p>Collections, vendor invoices and payments for {w.couple}.</p></header>
    <div className="grid gap-3 sm:grid-cols-3">{[['Signed contract',stats.revenue],['Collected',stats.received],['Client balance',stats.outstanding]].map(([name,value]) => <div className="card" key={name}><small>{name}</small><h2>{money(Number(value))}</h2></div>)}</div>
    <section className="card"><h2>Vendor reconciliation</h2>{!stats.vendors.length && <p>Select a vendor quote to reconcile its invoice.</p>}
    {stats.vendors.map(({slot,quote,paid,remaining}) => <form key={slot.id} className="my-4 border-t pt-4" onSubmit={e => {
      e.preventDefault()
      const amount = Number(new FormData(e.currentTarget).get('invoice'))
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount < paid) return setFeedback('Invoice must be positive and cover recorded payments.')
      save({...w,slots:w.slots.map(s => s.id === slot.id ? {...s, invoice:amount} : s)})
      setFeedback('Invoice saved.')
    }}><h3>{slot.label} · {quote.vendor}</h3><p>Agreed {money(quote.amount)} · Paid {money(paid)} · Remaining {money(remaining)}</p>
    <p>{slot.invoice == null ? 'Awaiting invoice' : slot.invoice === quote.amount ? 'Invoice matched' : 'Invoice variance '+money(slot.invoice-quote.amount)}</p>
    <label>Invoice total (₹) <input key={String(slot.invoice)} name="invoice" type="number" min="1" step="1" required defaultValue={slot.invoice ?? ''}/></label> <button>Save invoice</button></form>)}</section>
    <section className="card"><h2>Record a payment</h2><form onSubmit={record} className="grid gap-3 sm:grid-cols-2">
    <label>Payment type <select value={kind} onChange={e => setKind(e.target.value as typeof kind)}><option value="client">Client receipt</option><option value="vendor">Vendor settlement</option></select></label>
    {kind === 'vendor' && <label>Vendor <select required name="slot">{stats.vendors.map(v => <option value={v.slot.id} key={v.slot.id}>{v.quote.vendor} · {v.slot.label}</option>)}</select></label>}
    <label>Amount (₹) <input name="amount" type="number" min="1" step="1" required /></label><label>Receipt reference <input name="reference" required /></label><button>Record payment</button></form><p aria-live="polite">{feedback}</p></section>
    <section className="card"><h2>Payment ledger</h2>{!w.payments.length ? <p>No payments recorded.</p> : <div className="overflow-x-auto"><table><thead><tr><th>Date</th><th>Reference</th><th>Direction</th><th>Amount</th></tr></thead><tbody>{[...w.payments].reverse().map(p => <tr key={p.id}><td>{p.date}</td><td>{p.reference}</td><td>{p.kind === 'client' ? 'Received' : 'Paid'}</td><td>{money(p.amount)}</td></tr>)}</tbody></table></div>}</section></div>
}
