import {newWorkspace,workspace,seedDemo} from './workspace.js';
import {fileTarget,fileDownloadTarget} from './attachments.js';
import {storeOriginal,readOriginal,removeOriginal} from './originals.ts';
const url=Deno.env.get('SUPABASE_URL')!;
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Cache-Control':'no-store'};
function reply(data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers})}
async function db(path:string,init:RequestInit={}){const r=await fetch(url+'/rest/v1/'+path,{...init,headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',...init.headers}});if(!r.ok)throw Error('Database request failed');return r.json()}
async function hashToken(token:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('')}
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 const bearer=req.headers.get('Authorization');if(!bearer?.startsWith('Bearer '))return reply({error:'Sign in required'},401);
 const userRes=await fetch(url+'/auth/v1/user',{headers:{apikey:anon,Authorization:bearer}});if(!userRes.ok)return reply({error:'Session expired or invalid'},401);
 const user=await userRes.json();if(!/^[0-9a-f-]{36}$/i.test(user.id))return reply({error:'Invalid user'},401);
 let uploaded:any=null,committed=false,commitAttempted=false;
 try{
  const path=new URL(req.url).pathname.split('/finflow').pop()||'/api/state';
  if(!['GET','POST'].includes(req.method))return reply({error:'Unsupported method'},405);
  const rpc=(name:string,params:Record<string,unknown>)=>db('rpc/'+name,{method:'POST',body:JSON.stringify(params)});
  const access=user.email_confirmed_at&&typeof user.email==='string'?await rpc('finflow_access_check',{p_user:user.id,p_email:user.email}):{status:'unverified',isOwner:false};
  if(path==='/api/access'&&req.method==='GET')return reply(access);
  if(access.status!=='approved')return reply({error:'Workspace access not approved',access},403);
  if(path==='/api/access/requests'&&req.method==='GET'){
   if(!access.isOwner)return reply({error:'Owner required'},403);
   return reply(await rpc('finflow_access_list',{p_user:user.id}));
  }
  if(path==='/api/access/decide'&&req.method==='POST'){
   if(!access.isOwner)return reply({error:'Owner required'},403);
   const raw=await req.text();if(raw.length>4096)return reply({error:'Payload too large'},413);
   const b=JSON.parse(raw);
   if(!/^[0-9a-f-]{36}$/i.test(b.user_id??'')||typeof b.email!=='string'||typeof b.approve!=='boolean')return reply({error:'Invalid access decision'},400);
   return reply(await rpc('finflow_access_decide',{p_user:user.id,p_target:b.user_id,p_email:b.email,p_approve:b.approve}));
  }
  if(path==='/api/digest/key'){
   if(!access.isOwner)return reply({error:'Owner required'},403);
   const selector='finflow_digest_keys?owner_id=eq.'+user.id;
   if(req.method==='GET'){const rows=await db(selector+'&select=created_at');const dest=await db('finflow_digest_destinations?owner_id=eq.'+user.id+'&select=recipient');return reply({connected:!!rows.length,created_at:rows[0]?.created_at||null,recipient:dest[0]?.recipient||user.email})}
   const body=await req.json();
   if(body.action==='revoke'){const r=await fetch(url+'/rest/v1/'+selector,{method:'DELETE',headers:{apikey:service,Authorization:'Bearer '+service}});if(!r.ok)throw Error('Could not revoke key');return reply({connected:false})}
   if(body.action!=='generate')return reply({error:'Invalid key action'},400);
   const recipient=String(body.recipient||'').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)||recipient.length>254)return reply({error:'Enter a valid report recipient'},400);
   await db('finflow_digest_destinations?on_conflict=owner_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify({owner_id:user.id,recipient})});
   const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
   const r=await db('finflow_digest_keys?on_conflict=owner_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify({owner_id:user.id,token_hash:await hashToken(token),created_at:new Date().toISOString()})});
   return reply({connected:true,token,created_at:r[0].created_at});
  }
  const records=await db('finflow_workspaces?owner_id=eq.'+user.id+'&select=version,state');
  const first=!records.length;const state=first?newWorkspace():records[0].state;const version=first?0:records[0].version;
  if(first)seedDemo(state);
  const w=workspace(state);
  let output;
  if(req.method==='GET'){
   const file=fileDownloadTarget(state,path);if(file){if(!file.attachment)return reply({error:'Original file is not attached'},404);const r=await readOriginal(file.attachment,user.id,headers);return r||reply({error:'Original file unavailable'},404)}
   if(path==='/api/state')output={...w.read(),mode:'Supabase • owner-approved workspace',access};
   else if(path==='/api/example')output=w.example();else return reply({error:'Unknown route'},404);
  }else{
   const acceptsFile=path==='/api/documents/save'||path==='/api/documents/bulk'||/^\/api\/(documents|invoices)\/\d+\/attach$/.test(path);
   const cap=acceptsFile?6300000:2000000;
   if(Number(req.headers.get('Content-Length'))>cap)return reply({error:'Payload too large'},413);
   const raw=await req.text();if(raw.length>cap)return reply({error:'Payload too large'},413);
   const body=JSON.parse(raw);delete body.attachment;
   if(body.original){
    if(!acceptsFile)return reply({error:'File not allowed on this route'},400);
    const target=fileTarget(state,path);if(target?.attachment)return reply({error:'An original is already attached'},400);
    uploaded=await storeOriginal(body.original,user.id);body.attachment=uploaded;
   }
   delete body.original;
   output=w.command(path,body);
   if(uploaded&&path==='/api/documents/bulk'&&output.saved===0){await removeOriginal(uploaded.key);uploaded=null}

  }
  if(first||req.method==='POST'){
   commitAttempted=true;const saved=await db('rpc/finflow_commit',{method:'POST',body:JSON.stringify({p_owner:user.id,p_version:version,p_state:state,p_command:first?'initialize:'+path:path})});
   if(saved===null){commitAttempted=false;return reply({error:'Workspace changed in another session. Refresh and retry.'},409)}
   committed=true;
  }
  return reply(output);
 }catch(e){return reply({error:e instanceof Error?e.message:'Unexpected error'},400)}finally{if(uploaded&&!committed&&!commitAttempted)try{await removeOriginal(uploaded.key)}catch{/* preserve records; cleanup can be retried by admin */}}
});
