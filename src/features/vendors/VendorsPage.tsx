import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useDemo } from '../../lib/demo'

export const rupees = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount)

export default function VendorsPage() {
  const { weddingId } = useParams()
  const { weddings, save } = useDemo()
  const wedding = weddings.find(w => w.id === weddingId)
  const [label, setLabel] = useState('')
  if (!wedding) return <p>Wedding unavailable. <Link to="/weddings">View weddings</Link></p>
  return <section className="space-y-5">
    <h1>Vendor sourcing</h1>
    <div className="grid gap-4 sm:grid-cols-2">{wedding.slots.map(slot => {
      const winner = slot.quotes.find(q => q.id === slot.selected)
      return <article key={slot.id} className="card space-y-3">
        <small>{winner ? 'Awarded' : 'Collecting quotations'}</small>
        <h2>{slot.label}</h2>
        <p>{winner ? winner.vendor + ' · ' + rupees(winner.amount) : slot.quotes.length + ' quotations received'}</p>
        <Link className="underline" to={slot.id}>{winner ? 'View comparison' : 'Compare quotations'} →</Link>
      </article>
    })}</div>
    <form className="card space-y-3" onSubmit={e => {
      e.preventDefault()
      if (!label.trim()) return
      save({...wedding, slots:[...wedding.slots, {id:crypto.randomUUID(),label:label.trim(),quotes:[],selected:'',checkedIn:'',invoice:null}]})
      setLabel('')
    }}><h2>Add a vendor requirement</h2>
      <label>Service needed <input required placeholder="e.g. Floral design" value={label} onChange={e => setLabel(e.target.value)} /></label>
      <button>Add requirement</button>
    </form>
  </section>
}
