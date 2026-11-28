import {Link,useParams} from 'react-router-dom'
import {useDemo} from '../../lib/demo'
export default function GuestsPage(){
 const {weddingId}=useParams(),{weddings,save}=useDemo(),w=weddings.find(x=>x.id===weddingId)
 if(!w)return null
 return <section className="card"><h2>Guest list</h2><form onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);save({...w,guests:[...w.guests,{id:crypto.randomUUID(),name:String(d.get('name')).trim(),size:Number(d.get('size')),attending:null}]});e.currentTarget.reset()}}><label>Party name<input name="name" required/></label><label>Invited guests<input type="number" min="1" name="size" defaultValue={1} required/></label><button>Add party</button></form>{w.guests.map(g=><p key={g.id}>{g.name} · {g.attending===null?'Awaiting response':g.attending+' attending'} <Link to={'/rsvp/'+g.id}>Open RSVP</Link></p>)}</section>
}
