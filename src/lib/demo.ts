import { useSyncExternalStore } from 'react'
const titles: string[] = ["Confirm planning brief", "Finalize budget and scope", "Assign planning team", "Shortlist venues", "Conduct venue site visit", "Confirm venue booking", "Prepare theme moodboard", "Approve decor concept", "Finalize floor plan", "Compare catering quotes", "Book catering vendor", "Confirm decorators and florist", "Confirm photographer and video", "Book DJ and entertainment", "Confirm makeup and styling", "Confirm transport and logistics", "Confirm room allocation", "Send invitations", "Track RSVP and dietary needs", "Finalize guest count", "Confirm tasting and menu", "Confirm power and backup", "Prepare detailed run sheet", "Brief vendors and team", "Conduct rehearsal", "Coordinate Mehendi", "Coordinate Sangeet", "Coordinate vows and reception", "Coordinate teardown and handover", "Reconcile invoices and close"]
export interface Quote {id:string;vendor:string;amount:number;notes:string}
export interface Slot {id:string;label:string;quotes:Quote[];selected:string;checkedIn:string;invoice:number|null}
export interface Guest {id:string;name:string;size:number;attending:number|null}
export interface Wedding {
  id:string;couple:string;city:string;date:string;contact:string;status:string;budget:number;contract:number
  terms:string;signer:string;token:string;tasks:{id:string;title:string;done:boolean}[]
  slots:Slot[];events:{id:string;title:string;time:string;done:boolean}[]
  payments:{id:string;kind:'client'|'vendor';slotId:string;amount:number;reference:string;date:string}[]
  guests:Guest[]
}
export const createTasks = () => titles.map((title,i)=>({id:'T'+String(i+1).padStart(2,'0'),title,done:false}))
export function newWedding(couple:string,city:string,date:string,contact:string,budget:number):Wedding {
  return {id:crypto.randomUUID(),couple,city,date,contact,budget,contract:0,status:'enquiry',terms:'',signer:'',token:crypto.randomUUID(),tasks:[],slots:[],events:[],payments:[],guests:[]}
}
function seed() {
  return ['Aditi & Rohan','Meera & Arjun','Tara & Kabir'].map((couple,i)=>{
    const w=newWedding(couple,['Jaipur','Udaipur','Jaipur'][i],['2026-12-12','2027-01-18','2027-02-06'][i],['Aditi','Meera','Tara'][i],[4800000,6200000,3600000][i])
    if(i===2)return w
    w.status='confirmed';w.contract=w.budget-200000;w.terms='Three-day planning, venue coordination, catering and on-site production.';w.signer=w.contact
    w.tasks=createTasks().map((t,j)=>({...t,done:j<9-i}))
    w.slots=['Catering','Floral design'].map((label,j)=>{
      const names=j?['Marigold Studio','Phool Atelier','Petal House']:['Royal Rasoi','Marwar Feast','Heritage Kitchens']
      const quotes=names.map((vendor,k)=>({id:crypto.randomUUID(),vendor,amount:(j?460000:1250000)+k*65000,notes:['Full setup and service','Premium seasonal menu or materials','Extended event coverage'][k]}))
      return {id:crypto.randomUUID(),label,quotes,selected:j?'':quotes[0].id,checkedIn:'',invoice:j?null:quotes[0].amount}
    })
    w.events=['Venue setup','Baraat arrival','Wedding ceremony'].map((title,j)=>({id:crypto.randomUUID(),title,time:w.date+'T'+['09:00','15:30','17:00'][j],done:false}))
    w.payments=[{id:crypto.randomUUID(),kind:'client',slotId:'',amount:w.contract*0.3,reference:'BOOK-0'+(i+1),date:'2026-11-28'}]
    w.guests=[{id:crypto.randomUUID(),name:'Sharma family',size:4,attending:3}]
    return w
  })
}
const key='knotos.demo.v1'
const initial=localStorage.getItem(key)
let weddings:Wedding[]=initial?JSON.parse(initial):seed()
if(!initial)localStorage.setItem(key,JSON.stringify(weddings))
const listeners=new Set<()=>void>()
const subscribe=(fn:()=>void)=>{listeners.add(fn);return ()=>{listeners.delete(fn)}}
window.addEventListener('storage',e=>{if(e.key===key && e.newValue){weddings=JSON.parse(e.newValue);listeners.forEach(fn=>fn())}})
function save(w:Wedding){
  const rows:Wedding[]=JSON.parse(localStorage.getItem(key)||'[]')
  const next=rows.some(row=>row.id===w.id)?rows.map(row=>row.id===w.id?w:row):[...rows,w]
  localStorage.setItem(key,JSON.stringify(next));weddings=next;listeners.forEach(fn=>fn())
}
export function useDemo(){return {weddings:useSyncExternalStore(subscribe,()=>weddings),save}}
