import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {listGuests,guestStats} from './service'
export default function GuestStats({weddingId}:{weddingId:string}){
 const [stats,setStats]=useState<ReturnType<typeof guestStats>|null>(null),[error,setError]=useState('')
 useEffect(()=>{let active=true;listGuests(weddingId).then(rows=>{if(active)setStats(guestStats(rows))}).catch(()=>{if(active)setError('Guest totals unavailable')});return()=>{active=false}},[weddingId])
 return <section className="card"><h2>Guest attendance</h2>{error?<p role="alert">{error}</p>:stats?<p>{stats.invited} invited · {stats.confirmed} confirmed · {stats.pending} pending · {stats.declined} declined</p>:<p>Loading attendance…</p>}<Link to={`/weddings/${weddingId}/guests`}>Manage guests</Link></section>
}
