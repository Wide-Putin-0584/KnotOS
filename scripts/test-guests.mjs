import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
const env={...process.env};for(const file of ['.env.local','.env.demo.local'])for(const line of readFileSync(file,'utf8').split('\n')){if(!line.trim()||line.startsWith('#'))continue;const i=line.indexOf('=');if(i>0)env[line.slice(0,i).trim()]=line.slice(i+1).trim().replace(/^['"]|['"]$/g,'')}
const client=()=>createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
const staff=client(),anon=client(),wid='00000000-0000-4000-8000-000000000900';let id;
async function rpc(c,name,args){const r=await c.rpc(name,args);if(r.error)throw new Error(name+': '+r.error.message);return r.data}
try{
 const login=await staff.auth.signInWithPassword({email:env.DEMO_EMAIL,password:env.DEMO_PASSWORD});assert.ifError(login.error);
 const g=await rpc(staff,'create_guest',{p_wedding_id:wid,p_input:{name:'Disposable API QA household',party_size:3,side:'other',category:'friends'}});id=g.id;
 await rpc(staff,'save_guest',{p_wedding_id:wid,p_guest_id:id,p_input:{name:'Edited API QA household',meal_preference:'Vegetarian'}});
 const {token}=await rpc(staff,'issue_rsvp_link',{p_wedding_id:wid,p_guest_id:id});
 const publicGuest=await rpc(anon,'get_public_guest',{p_token:token});assert.equal(publicGuest.name,'Edited API QA household');assert.equal(publicGuest.phone,undefined);assert.equal(publicGuest.wedding_id,undefined);
 const input={p_token:token,p_input:{rsvp:'accepted',attending_count:2,meal_preference:'Jain'}};
 await Promise.all([rpc(anon,'submit_rsvp',input),rpc(anon,'submit_rsvp',input)]);
 const fresh=client();assert.equal((await rpc(fresh,'get_public_guest',{p_token:token})).attending_count,2);
 const over=await anon.rpc('submit_rsvp',{p_token:token,p_input:{rsvp:'accepted',attending_count:4}});assert.ok(over.error);
 const read=await anon.from('guests').select('*').eq('id',id);assert.ok(read.error||read.data?.length===0);
 const write=await anon.from('guests').update({name:'Unauthorized'}).eq('id',id);assert.ok(write.error);
 const forbidden=await anon.rpc('create_guest',{p_wedding_id:wid,p_input:{name:'Unauthorized'}});assert.ok(forbidden.error);
 const rotated=await rpc(staff,'issue_rsvp_link',{p_wedding_id:wid,p_guest_id:id});assert.ok((await anon.rpc('get_public_guest',{p_token:token})).error);
 await rpc(anon,'submit_rsvp',{p_token:rotated.token,p_input:{rsvp:'declined',attending_count:0}});
 assert.equal((await rpc(client(),'get_public_guest',{p_token:rotated.token})).rsvp,'declined');
 console.log('PASS: staff login, guest CRUD, anonymous RSVP, concurrent duplicate replay, fresh-client persistence, token rotation, attendance limits, private fields, anonymous table restrictions');
 for(const name of ['get_reconciliation','get_season','get_vendor_performance','get_upcoming']){
  const args=name==='get_reconciliation'?{p_wedding_id:wid}:name==='get_upcoming'?{p_days:90}:{p_from:'2026-01-01',p_to:'2027-12-31'};
  await rpc(staff,name,args);console.log('PASS: '+name);
 }
}finally{if(id)await rpc(staff,'delete_guest',{p_wedding_id:wid,p_guest_id:id});await staff.auth.signOut()}
