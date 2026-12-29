import http from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openStore,seed} from './store.js';
import {parseText} from './core.js';
import {extractDocument} from './extract.js';
import {decodeDocument,extractInvoiceDocument,extractBulkDocuments,previewSpreadsheet} from './document.js';
import {parseInvoiceDocument} from './invoice-parser.js';
import {base,textInvoice} from '../fixtures/data.js';
const root=join(dirname(fileURLToPath(import.meta.url)),'..');
export function createServer({dbPath=join(root,'runtime','finflow.sqlite'),seedData=true}={}){
 if(dbPath!==':memory:')mkdirSync(dirname(dbPath),{recursive:true});
 const store=openStore(dbPath);if(seedData)store.seedProduct();
 const remote=process.env.FINFLOW_N8N_URL,token=process.env.FINFLOW_N8N_KEY,aiUrl=process.env.FINFLOW_N8N_AI_URL;
 if((remote||aiUrl)&&(!token||[remote,aiUrl].some(u=>u&&!u.startsWith('https://'))))throw Error('n8n integration requires HTTPS and FINFLOW_N8N_KEY');
 const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))};
 async function body(req){let size=0,parts=[];for await(const chunk of req){size+=chunk.length;if(size>8*1024*1024)throw Error('Payload too large');parts.push(chunk)}return JSON.parse(Buffer.concat(parts).toString('utf8')||'{}')}
 async function parseCandidate(text){const parsed=parseText(text);if(!aiUrl||parsed.confidence>=.9)return parsed;const r=await fetch(aiUrl,{method:'POST',headers:{'Content-Type':'application/json','X-FinFlow-Key':token},body:JSON.stringify({text}),signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('AI extraction unavailable; not persisted');const result=await r.json();if(!result.invoice||!result.requiresHumanReview)throw Error('Unexpected AI response');return {...result.invoice,confidence:.85};}
 async function evaluate(inv){if(!remote)return null;const r=await fetch(remote,{method:'POST',headers:{'Content-Type':'application/json','X-FinFlow-Key':token},body:JSON.stringify({invoice:inv,context:store.master()}),signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('n8n decision unavailable; not persisted');const result=await r.json();return {invoice:result.invoice,key:result.key,checks:result.checks,exceptions:result.exceptions,status:result.status}}
 async function handle(req,res){
 try{
 const url=new URL(req.url,'http://localhost'),path=url.pathname;
 if(req.method==='GET'&&/^\/api\/files\/(document|invoice)\/\d+$/.test(path)){const file=store.original(path);if(!file)return json(res,404,{error:'Original file unavailable'});res.writeHead(200,{'Content-Type':file.meta.mime,'Content-Disposition':'attachment','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(file.data)}
 if(req.method==='GET'&&path==='/api/state')return json(res,200,{...store.read(),mode:remote?'n8n-connected':'local deterministic demo'});
 if(req.method==='GET'&&path==='/api/example')return json(res,200,store.example());
 if(req.method==='GET'&&path==='/api/health')return json(res,200,{ok:true,mode:remote?'remote':'local'});
 if(req.method==='POST'){
 if(req.headers.origin&&!['http://127.0.0.1:'+req.socket.localPort,'http://localhost:'+req.socket.localPort].includes(req.headers.origin))return json(res,403,{error:'Cross-origin write denied'});
 if(!(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'JSON required'});
 const b=await body(req);
 if(path==='/api/extract'){if(b.document){const {buffer,name}=decodeDocument(b.document);return json(res,200,b.mode==='preview'?previewSpreadsheet(buffer,name):b.mode==='bulk'?extractBulkDocuments(buffer,name):await extractInvoiceDocument(buffer,name))}if(typeof b.text==='string'&&b.text.trim()&&b.text.length<=80000)return json(res,200,{name:'Pasted invoice text',method:'text',pageCount:1,text:b.text,...parseInvoiceDocument(b.text),requiresHumanReview:true});throw Error('Select a document or paste invoice text')}
 if(path==='/api/intake'){let invoice=b.invoice,method='structured';if(b.document){const doc=extractDocument(Buffer.from(b.document.data,'base64'),b.document.mime);invoice=await parseCandidate(doc.text);method=doc.method}else if(typeof b.text==='string'){invoice=await parseCandidate(b.text);method='text template'}if(!invoice||typeof invoice!=='object')throw Error('Invoice or document required');const decision=await evaluate(invoice);return json(res,200,{...store.intake(invoice,decision),method})}
 const m=path.match(/^\/api\/invoices\/(\d+)\/decision$/);
 if(m)return json(res,200,store.decision(Number(m[1]),b.action,b.note));
 if(path==='/api/reconcile')return json(res,200,store.reconcile(b));
 if(path.startsWith('/api/'))return json(res,200,store.command(path,b));
 }
 if(req.method==='GET'&&['/','/app.js','/auth.js','/style.css'].includes(path)){
 const name=path==='/'?'index.html':path.slice(1),mime=name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html';
 res.writeHead(200,{'Content-Type':mime,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data: blob:; frame-src blob:; object-src 'none'; frame-ancestors 'none'"});return res.end(readFileSync(join(root,'public',name)))}
 return json(res,404,{error:'Not found'});
 }catch(e){return json(res,400,{error:e.message})}
 }
 const server=http.createServer(handle); server.on('close',()=>store.db.close());return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const port=Number(process.env.PORT||4173);createServer({dbPath:process.env.FINFLOW_DB_PATH||join(root,'runtime','finflow.sqlite')}).listen(port,'127.0.0.1',()=>console.log('FinFlow: http://127.0.0.1:'+port))}
