import { useParams } from 'react-router-dom'
import { useDemo } from '../../lib/demo'

export default function LivePage() {
  const { weddingId } = useParams()
  const { weddings, save } = useDemo()
  const wedding = weddings.find(w => w.id === weddingId)
  if (!wedding) return <p>Wedding unavailable.</p>
  const awards = wedding.slots.filter(s => s.selected)
  return <section className="space-y-5"><h1>Wedding operations</h1>
    <div className="grid gap-4 lg:grid-cols-2"><article className="card space-y-3"><h2>Wedding schedule</h2>
      {!wedding.events.length && <p>Add the first event below.</p>}
      {wedding.events.slice().sort((a,b) => a.time.localeCompare(b.time)).map(event => <div key={event.id} className="flex items-center justify-between gap-2 border-b py-2">
        <div><small>{event.time.replace('T',' ').slice(0,16)} · IST</small><p>{event.title}</p></div>
        <label><input type="checkbox" checked={event.done} onChange={() => save({...wedding,events:wedding.events.map(v => v.id === event.id ? {...v,done:!v.done} : v)})}/> Done</label>
      </div>)}
      <form className="grid gap-2 pt-3" onSubmit={e => {
        e.preventDefault()
        const f = new FormData(e.currentTarget), title = String(f.get('title')).trim()
        if (!title) return
        save({...wedding,events:[...wedding.events,{id:crypto.randomUUID(),title,time:String(f.get('time')),done:false}]})
        e.currentTarget.reset()
      }}><label>Event name <input required name="title" placeholder="e.g. Ceremony rehearsal"/></label>
        <label>Scheduled time (IST) <input required name="time" type="datetime-local"/></label><button>Add event</button>
      </form>
    </article><article className="card space-y-3"><h2>Vendor arrivals</h2>
      {!awards.length && <p>Select a quotation to add a vendor to the arrival list.</p>}
      {awards.map(s => <div key={s.id} className="border-b py-3 space-y-1"><small>{s.label}</small>
        <p>{s.quotes.find(q => q.id === s.selected)?.vendor}</p>
        {s.checkedIn ? <small>Checked in · {new Date(s.checkedIn).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</small> :
          <button onClick={() => save({...wedding,slots:wedding.slots.map(slot => slot.id === s.id ? {...slot,checkedIn:new Date().toISOString()} : slot)})}>Check in</button>}
      </div>)}
    </article></div>
  </section>
}
