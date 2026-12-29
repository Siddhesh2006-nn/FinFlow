// Scoped scheduled-report endpoint. No JWT gateway is used: only a rotating owner-issued 256-bit bearer key.
import {summarizeWorkspace,digestEmail} from './report.js';
const url=Deno.env.get('SUPABASE_URL')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
async function db(path:string){const r=await fetch(url+'/rest/v1/'+path,{headers:{apikey:service,Authorization:'Bearer '+service}});if(!r.ok)throw Error('Database unavailable');return r.json()}
Deno.serve(async req=>{
 if(req.method!=='GET')return reply({error:'GET required'},405);
 const token=req.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];if(!token)return reply({error:'Unauthorized'},401);
 try{
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
  const keys=await db('finflow_digest_keys?token_hash=eq.'+hash+'&select=owner_id');
  if(keys.length!==1)return reply({error:'Unauthorized'},401);
  const id=keys[0].owner_id;
  const owners=await db('finflow_access_owner?user_id=eq.'+id+'&select=email');
  if(owners.length!==1)return reply({error:'Owner required'},403);
  const rows=await db('finflow_workspaces?owner_id=eq.'+id+'&select=state');
  if(rows.length!==1)return reply({error:'Workspace unavailable'},404);
  const destination=await db('finflow_digest_destinations?owner_id=eq.'+id+'&select=recipient');
  const report=summarizeWorkspace(rows[0].state,{days:1,excludeDemo:true});
  return reply({to:destination[0]?.recipient||owners[0].email,...digestEmail(report),report});
 }catch{return reply({error:'Daily summary unavailable'},503)}
});
