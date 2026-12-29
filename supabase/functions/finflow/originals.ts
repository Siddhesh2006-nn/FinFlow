import {originalInput,originalMeta} from './attachments.js';
const url=Deno.env.get('SUPABASE_URL')!;
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const auth={apikey:service,Authorization:'Bearer '+service};
const bucket='finflow-originals';
const objectUrl=(key:string)=>url+'/storage/v1/object/'+bucket+'/'+key.split('/').map(encodeURIComponent).join('/');
export async function storeOriginal(input:unknown,owner:string){
 const file=originalInput(input),key=owner+'/'+crypto.randomUUID();
 const res=await fetch(objectUrl(key),{method:'POST',headers:{...auth,'Content-Type':file.mime,'x-upsert':'false'},body:file.bytes});
 if(!res.ok)throw Error('Could not securely store the original file. Please retry.');
 return originalMeta(file,key);
}
export async function removeOriginal(key:string){
 // Best-effort cleanup of an uncommitted file only; never remove a linked file.
 await fetch(url+'/storage/v1/object/'+bucket,{method:'DELETE',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[key]})});
}
export async function readOriginal(meta:{key:string,mime:string},owner:string,headers:Record<string,string>){
 if(!meta?.key?.startsWith(owner+'/')||!/^[-\w]+\/[-\w]+$/.test(meta.key))return null;
 const res=await fetch(url+'/storage/v1/object/authenticated/'+bucket+'/'+meta.key.split('/').map(encodeURIComponent).join('/'),{headers:auth});
 if(!res.ok)return null;
 return new Response(res.body,{headers:{...headers,'Content-Type':meta.mime,'Content-Disposition':'attachment','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}});
}
