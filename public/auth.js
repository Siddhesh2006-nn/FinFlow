/* Hosted access gate. No service key or password is persisted in this browser. */
(function(){
'use strict';
const config=window.FINFLOW_CLOUD;
const enabled=!!(config&&config.url&&config.key);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const select=s=>document.querySelector(s);
const transport=window.realFetch||window.fetch.bind(window);
const storageKey=enabled?'finflow-session:'+new URL(config.url).host:'finflow-disabled';
let session=null, access=null, refreshJob=null, activate=null, unlocked=false, timer=null, signup=false, accessEpoch=0;
const error=(message,status=0)=>Object.assign(new Error(message),{status});
function save(next){session=next;try{if(next)sessionStorage.setItem(storageKey,JSON.stringify(next));else sessionStorage.removeItem(storageKey)}catch{}}
function load(){try{return JSON.parse(sessionStorage.getItem(storageKey))}catch{return null}}
function normalize(data){if(!data?.access_token||!data?.refresh_token)throw error('Invalid authentication session');return {access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Number(data.expires_at)||Math.floor(Date.now()/1000)+Number(data.expires_in||3600)}}
async function parse(response){let p;try{p=await response.json()}catch{p={error:'The service returned an unexpected response'}}if(!response.ok)throw error(p.msg||p.message||p.error||'Request failed',response.status);return p}
async function authPost(path,payload,token){return parse(await transport(config.url+'/auth/v1/'+path,{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(payload)}))}
async function getToken(force=false){if(!session)throw error('Sign in required',401);if(!force&&session.expires_at>Date.now()/1000+45)return session.access_token;
 if(!refreshJob){const old=session;refreshJob=authPost('token?grant_type=refresh_token',{refresh_token:old.refresh_token}).then(data=>{if(session!==old)throw error('Session changed',401);save(normalize(data));return session.access_token}).catch(err=>{if(session===old)lockSession('Your session expired. Please sign in again.');throw err}).finally(()=>refreshJob=null)}
 return refreshJob}
async function request(path,body,binary=false){
 const epoch=accessEpoch;
 async function send(token){return transport(path==='/api/extract'?path:config.url+'/functions/v1/finflow'+path,{method:body===undefined?'GET':'POST',headers:{apikey:config.key,Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})})}
 let response=await send(await getToken());if(response.status===401)response=await send(await getToken(true));
 if(epoch!==accessEpoch)throw error('Access changed',403);
 if(binary&&response.ok)return response.blob();
 let data;try{data=await response.json()}catch{data={error:'Unexpected API response'}}
 if(response.status===401){lockSession('Your session expired. Sign in again.');throw error('Sign in required',401)}
 if(response.status===403&&data.access){access=data.access;showAccess();throw error('Workspace access not approved',403)}
 if(!response.ok)throw error(data.error||'Request failed',response.status);return data
}
function gate(html){if(unlocked)document.dispatchEvent(new Event('finflow:locked'));unlocked=false;document.body.classList.add('auth-required');select('#authGate').hidden=false;select('#authGate .auth-panel').innerHTML=html}
const brand='<div class="auth-brand"><span class="logo"><i></i><i></i><i></i></span><span>finflow<span class="brand-ai">.ai</span></span></div>';
function login(message=''){signup=false;renderLogin(message)}
function renderLogin(message=''){
 gate(brand+'<p class="eyebrow">FINANCE WORKSPACE</p><h1>'+(signup?'Request your account':'Welcome back')+'</h1><p class="auth-copy">'+(signup?'Verify your email and request approval from the workspace owner.':'Sign in with your verified account. Access is granted by the workspace owner.')+'</p><form id="authForm"><label>Email address<input name="email" type="email" autocomplete="email" required placeholder="Enter your email address"></label><label>Password<div class="secret-field"><input name="password" type="password" autocomplete="'+(signup?'new-password':'current-password')+'" minlength="'+(signup?12:1)+'" required placeholder="'+(signup?'At least 12 characters':'Your password')+'"><button type="button" data-auth="show" aria-label="Show password">Show</button></div></label>'+(signup?'<label>Confirm password<input type="password" name="repeat" autocomplete="new-password" minlength="12" required></label>':'')+'<button class="primary auth-main" type="submit">'+(signup?'Create account':'Sign in')+'</button></form><p class="auth-status" role="status" aria-live="polite">'+esc(message)+'</p><button class="auth-switch" data-auth="toggle">'+(signup?'Already registered? Sign in':'New to FinFlow? Create account')+'</button><div class="auth-foot">Verified identities · Owner approval · Isolated records</div>');
}
function showAccess(){
 accessEpoch++;
 const status=access?.status||'pending';
 const copy={pending:['Access pending','Your email is verified. Ask the FinFlow owner to approve your request, then check again.'],revoked:['Access revoked','Your cloud workspace is locked. Contact the owner to request access again.'],unverified:['Verify your email','Open the confirmation email from Supabase before signing in.'],unconfigured:['Workspace setup required','The access administrator has not been configured. Contact your FinFlow administrator.']};
 const [title,desc]=copy[status]||copy.pending;
 gate(brand+'<p class="eyebrow">WORKSPACE ACCESS</p><h1>'+title+'</h1><p class="auth-copy">'+desc+'</p><div class="notice">'+esc(access?.email||'Authenticated session')+' · '+esc(status)+'</div><button class="primary auth-main" data-auth="check">Check access</button><button class="auth-switch" data-auth="logout">Sign out</button><p class="auth-status" role="status" aria-live="polite"></p>');
}
function lockSession(message){accessEpoch++;save(null);access=null;login(message)}
async function check(){
 try{
 const next=await request('/api/access');access=next;
 if(next.status!=='approved'){if(unlocked||!select('#authGate .auth-panel [data-auth="check"]'))showAccess();return}
 if(!unlocked){unlocked=true;select('#authGate').hidden=true;document.body.classList.remove('auth-required');await activate();}
 }catch(e){if(session){gate(brand+'<h1>Unable to open workspace</h1><p class="auth-copy">'+esc(e.message)+'</p><button class="primary auth-main" data-auth="check">Retry access</button><button class="auth-switch" data-auth="logout">Sign out</button>')}}
}
async function logout(){const old=session;accessEpoch++;save(null);access=null;login();if(old?.access_token)try{await authPost('logout?scope=local',{},old.access_token)}catch{/* Local gate remains locked even if network fails. */}}
async function start(ready){
 if(!enabled){await ready();return}
 activate=ready;
 const hash=new URLSearchParams(location.hash.slice(1));
 if(hash.has('access_token')&&hash.has('refresh_token')){try{save(normalize({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token'),expires_at:hash.get('expires_at'),expires_in:hash.get('expires_in')}))}catch{}history.replaceState(null,'',location.pathname+location.search);}
 else session=load();
 if(session)await check();else login();
 const authGate=select('#authGate');
 authGate.addEventListener('click',async ev=>{
  const el=ev.target.closest('[data-auth]');if(!el)return;ev.preventDefault();
  const action=el.dataset.auth;
  if(action==='toggle'){signup=!signup;renderLogin();return}
  if(action==='show'){const field=el.parentElement.querySelector('input');const hide=field.type==='password';field.type=hide?'text':'password';el.textContent=hide?'Hide':'Show';el.setAttribute('aria-label',hide?'Hide password':'Show password');return}
  if(action==='logout'){await logout();return}
  if(action==='check'){el.disabled=true;try{await check();}finally{el.disabled=false}}
 });
 authGate.addEventListener('submit',async ev=>{
  ev.preventDefault();ev.stopPropagation();const form=ev.target;if(form.id!=='authForm')return;
  const fields=Object.fromEntries(new FormData(form));const submit=form.querySelector('[type=submit]');const status=select('#authGate .auth-status');
  if(signup&&(fields.password!==fields.repeat||fields.password.length<12)){status.textContent='Use at least 12 characters and matching passwords.';return}
  submit.disabled=true;status.textContent=signup?'Requesting account…':'Signing in…';
  try{
   if(signup){const data=await authPost('signup?redirect_to='+encodeURIComponent(location.origin+'/'),{email:fields.email.trim(),password:fields.password});
    if(data.access_token)throw error('Email confirmation must be enabled by the administrator before signups.');login('Check your email and verify the account, then sign in.');return}
   save(normalize(await authPost('token?grant_type=password',{email:fields.email.trim(),password:fields.password})));
   await check();
  }catch(e){status.textContent=e.message}finally{form.reset();submit.disabled=false}
 });
 timer=setInterval(()=>{if(session)check()},20000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session)check()});
}
async function renderAdmin(target){
 if(!enabled||!target)return;
 if(!access?.isOwner){target.innerHTML='<div class="notice">Your access is approved. Only the original owner can manage requests.</div>';return}
 try{
  const list=await request('/api/access/requests');
  target.innerHTML='<div class="card-head"><div><h2>Access requests</h2><p>Approve verified users or revoke access. Each approved account has an isolated workspace.</p></div><button type="button" class="secondary" data-access-refresh>Refresh</button></div>'+(list.length?list.map(r=>'<div class="list-item"><div><strong>'+esc(r.email)+'</strong><p>'+esc(r.status)+' · '+esc(r.requested_at?.slice(0,10))+'</p></div><button type="button" class="'+(r.status==='approved'?'danger':'primary')+'" data-user="'+esc(r.user_id)+'" data-email="'+esc(r.email)+'" data-approve="'+(r.status!=='approved')+'">'+(r.status==='approved'?'Revoke':'Approve')+'</button></div>').join(''):'<p class="empty">No access requests.</p>')+'<p role="status" aria-live="polite" data-access-status></p>';
  target.onclick=async ev=>{const el=ev.target.closest('button');if(!el)return;if(el.hasAttribute('data-access-refresh')){return renderAdmin(target)}if(!el.dataset.user)return;const approve=el.dataset.approve==='true';if(!window.confirm((approve?'Approve access for ':'Revoke access for ')+el.dataset.email+'?'))return;
   el.disabled=true;try{await request('/api/access/decide',{user_id:el.dataset.user,email:el.dataset.email,approve});await renderAdmin(target)}catch(e){const status=target.querySelector('[data-access-status]');if(status)status.textContent=e.message}finally{el.disabled=false}
  };
 }catch(e){target.textContent=e.message}
}
window.FinFlowAuth={enabled,start,request,download:path=>request(path,undefined,true),renderAdmin,logout,getAccess:()=>access};
})();
