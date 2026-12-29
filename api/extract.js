import {decodeDocument,extractInvoiceDocument,extractBulkDocuments,previewSpreadsheet} from '../src/document.js';
import {parseInvoiceDocument} from '../src/invoice-parser.js';
const MAX_JSON=4_300_000;
export function makeHandler({fetcher=globalThis.fetch,extract=extractInvoiceDocument,env=process.env}={}){
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const reply=(status,data)=>res.status(status).json(data);
  if(req.method!=='POST')return reply(405,{error:'POST required'});
  if(!/^Bearer [^\s]+$/.test(req.headers.authorization||''))return reply(401,{error:'Sign in required'});
  const url=env.FINFLOW_SUPABASE_URL,key=env.FINFLOW_SUPABASE_PUBLISHABLE_KEY;
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url||'')||!/^sb_publishable_[\w-]+$/.test(key||''))return reply(503,{error:'Document service has not been configured.'});
  try{
   const access=await fetcher(url+'/functions/v1/finflow/api/access',{headers:{Authorization:req.headers.authorization,apikey:key},signal:AbortSignal.timeout(15000)});
   if(access.status===401)return reply(401,{error:'Sign in required'});
   if(!access.ok)return reply(access.status===403?403:503,{error:'Unable to verify workspace access.'});
   const grant=await access.json();
   if(grant.status!=='approved')return reply(403,{error:'Workspace access not approved',access:grant});
   if(!String(req.headers['content-type']||'').startsWith('application/json'))return reply(415,{error:'JSON required'});
   if(Number(req.headers['content-length'])>MAX_JSON)return reply(413,{error:'File exceeds 3 MB.'});
   let body=req.body;
   if(Buffer.isBuffer(body)||typeof body==='string'){if(body.length>MAX_JSON)return reply(413,{error:'File exceeds 3 MB.'});body=JSON.parse(body.toString())}
   else if(body===undefined){let size=0;const parts=[];for await(const chunk of req){size+=chunk.length;if(size>MAX_JSON)return reply(413,{error:'File exceeds 3 MB.'});parts.push(chunk)}body=JSON.parse(Buffer.concat(parts).toString('utf8'))}
   if(!body||typeof body!=='object')return reply(400,{error:'Invoice document or text required.'});
   if(body.document){const {buffer,name}=decodeDocument(body.document);return reply(200,body.mode==='preview'?previewSpreadsheet(buffer,name):body.mode==='bulk'?extractBulkDocuments(buffer,name):await extract(buffer,name))}
   if(typeof body.text==='string'&&body.text.trim()&&body.text.length<=80000)return reply(200,{name:'Pasted invoice text',method:'text',pageCount:1,text:body.text,...parseInvoiceDocument(body.text),requiresHumanReview:true});
   return reply(400,{error:'Select an invoice document or paste invoice text (up to 80,000 characters).'});
  }catch(e){
   const message=String(e?.message||'');
   // Return only intended validation messages, not filenames, provider secrets or stack traces.
   const safe=/^(Invalid document|Document must|Unsupported document|File contents|Office document|Unsafe XML|Invalid DOCX|Spreadsheet must|PDF must|Image is too large|Image has more|No readable text|Document contains too much|Bulk import|Use at most|Invalid CSV|Spreadsheet|Bulk import supports|Use the bulk template|Use one non-empty|Duplicate spreadsheet|Include 1–100)/.test(message);
   return reply(422,{error:safe?message:'Unable to read this document. Check that it is complete, unlocked and readable, or try a clearer file.'});
  }
 };
}
export default makeHandler();
