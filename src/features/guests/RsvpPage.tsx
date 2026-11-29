import {useParams} from 'react-router-dom'
import {useDemo} from '../../lib/demo'
export default function RsvpPage(){
 const {token}=useParams(),{weddings,save}=useDemo(),w=weddings.find(x=>x.guests.some(g=>g.id===token)),g=w?.guests.find(x=>x.id===token)
 if(!w||!g)return <main>Invitation unavailable in this browser.</main>
 return <main className="card"><h1>{w.couple}</h1><p>{w.date} · {w.city}</p><h2>RSVP for {g.name}</h2><form onSubmit={e=>{e.preventDefault();const attending=Number(new FormData(e.currentTarget).get('count'));save({...w,guests:w.guests.map(x=>x.id===token?{...x,attending}:x)})}}><label>Number attending (0–{g.size})<input type="number" name="count" min="0" max={g.size} defaultValue={g.attending??g.size} required/></label><button>Save response</button></form>{g.attending!==null&&<p role="status">Response saved · {g.attending} attending</p>}</main>
}
