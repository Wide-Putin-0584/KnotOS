import { Link, useParams } from 'react-router-dom'
import { useDemo } from '../../lib/demo'
import { rupees } from './VendorsPage'

export default function QuoteComparePage() {
  const { weddingId, slotId } = useParams()
  const { weddings, save } = useDemo()
  const wedding = weddings.find(w => w.id === weddingId)
  const slot = wedding?.slots.find(s => s.id === slotId)
  if (!wedding || !slot) return <p>Vendor requirement unavailable.</p>
  const lowest = Math.min(...slot.quotes.map(q => q.amount))
  return <section className="space-y-4">
    <Link to={'/weddings/'+wedding.id+'/vendors'}>← Vendor sourcing</Link>
    <h1>{slot.label}</h1><p>Compare price and inclusions before awarding the work.</p>
    <div className="grid gap-3 md:grid-cols-3">{slot.quotes.map(q => <article className="card space-y-3" key={q.id}>
      <small>{q.id === slot.selected ? 'Awarded' : q.amount === lowest ? 'Lowest quotation' : 'Quotation'}</small>
      <h2>{q.vendor}</h2><strong>{rupees(q.amount)}</strong><p>{q.notes || 'No inclusions provided.'}</p>
      {!slot.selected && <button onClick={() => save({...wedding,slots:wedding.slots.map(s => s.id === slot.id ? {...s, selected:q.id} : s)})}>Select {q.vendor}</button>}
    </article>)}</div>
    {!slot.selected && <form className="card grid gap-3" onSubmit={e => {
      e.preventDefault()
      const fields = new FormData(e.currentTarget)
      const vendor = String(fields.get('vendor')).trim(), amount = Number(fields.get('amount'))
      if (!vendor || !Number.isSafeInteger(amount) || amount <= 0) return
      const quote = {id:crypto.randomUUID(),vendor,amount,notes:String(fields.get('notes')).trim()}
      save({...wedding,slots:wedding.slots.map(s => s.id === slot.id ? {...s,quotes:[...s.quotes,quote]} : s)})
      e.currentTarget.reset()
    }}><h2>Record a quotation</h2>
      <label>Vendor name <input name="vendor" required /></label>
      <label>Total price (₹) <input name="amount" type="number" min="1" max="10000000000" step="1" required /></label>
      <label>Inclusions and terms <textarea name="notes" placeholder="Menu, hours, staffing or exclusions" /></label>
      <button>Add quotation</button>
    </form>}
  </section>
}
