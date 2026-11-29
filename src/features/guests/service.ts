import { supabase } from '../../lib/supabase'
import type { Guest, GuestPublic, RSVPInput, GuestInput } from '../../types/domain'
import type { Json } from '../../types/database'
export type { GuestInput } from '../../types/domain'
function client(){if(!supabase) throw new Error('Supabase is not configured'); return supabase}
export async function listGuests(weddingId:string):Promise<Guest[]>{const {data,error}=await client().from('guests').select('*').eq('wedding_id',weddingId).order('name');if(error)throw error;return data??[]}
export async function createGuest(weddingId:string,input:GuestInput){const {data,error}=await client().rpc('create_guest',{p_wedding_id:weddingId,p_input:input as Json});if(error)throw error;return data}
export async function updateGuest(weddingId:string,id:string,input:Partial<GuestInput>){const {data,error}=await client().rpc('save_guest',{p_wedding_id:weddingId,p_guest_id:id,p_input:input as Json});if(error)throw error;return data}
export async function deleteGuest(weddingId:string,id:string){const {error}=await client().rpc('delete_guest',{p_wedding_id:weddingId,p_guest_id:id});if(error)throw error}
export async function issueRsvpLink(weddingId:string,id:string){const {data,error}=await client().rpc('issue_rsvp_link',{p_wedding_id:weddingId,p_guest_id:id});if(error)throw error;return data as {token:string}}
export async function setRsvp(weddingId:string,id:string,input:RSVPInput){const {data,error}=await client().rpc('set_rsvp',{p_wedding_id:weddingId,p_guest_id:id,p_input:input as unknown as Json});if(error)throw error;return data}
export async function getPublicGuest(token:string):Promise<GuestPublic>{const {data,error}=await client().rpc('get_public_guest',{p_token:token});if(error)throw error;return data as unknown as GuestPublic}
export async function submitRsvp(token:string,input:RSVPInput){const {data,error}=await client().rpc('submit_rsvp',{p_token:token,p_input:input as unknown as Json});if(error)throw error;return data}
export function guestStats(rows:Guest[]){return rows.reduce((s,g)=>({invited:s.invited+g.party_size,confirmed:s.confirmed+g.attending_count,pending:s.pending+(g.rsvp==='pending'?g.party_size:0),declined:s.declined+(g.rsvp==='declined'?g.party_size:0)}),{invited:0,confirmed:0,pending:0,declined:0})}
export function exportGuests(rows:Guest[]){const cell=(v:unknown)=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';const cols=['name','phone','email','side','category','party_size','rsvp','attending_count','meal_preference'] as const;return [cols.join(','),...rows.map(g=>cols.map(k=>cell(g[k])).join(','))].join('\r\n')}
