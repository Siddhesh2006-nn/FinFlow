import {DatabaseSync} from 'node:sqlite';
import {newWorkspace,workspace,seedDemo} from './workspace.js';
import {base} from '../fixtures/data.js';
import {originalInput,originalMeta,fileDownloadTarget} from './attachments.js';
import {randomUUID} from 'node:crypto';
export function openStore(path='runtime/finflow.sqlite'){
 const db=new DatabaseSync(path);db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS ff_workspace(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS ff_originals(key TEXT PRIMARY KEY, data BLOB NOT NULL)');
 db.prepare('INSERT OR IGNORE INTO ff_workspace VALUES(1,?)').run(JSON.stringify(newWorkspace()));
 const load=()=>JSON.parse(db.prepare('SELECT data FROM ff_workspace WHERE id=1').get().data);
 function mutate(fn){db.exec('BEGIN IMMEDIATE');try{const s=load(),r=fn(workspace(s),s);db.prepare('UPDATE ff_workspace SET data=? WHERE id=1').run(JSON.stringify(s));db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
 const out={db,seedProduct:()=>mutate((w,s)=>seedDemo(s))};
 for(const k of ['intake','decision','revise','reconcile','batch','settings','saveVendor','savePO','saveReceipt'])out[k]=(...a)=>mutate(w=>w[k](...a));
 out.command=(path,input)=>mutate((w,s)=>{
  const b={...input};delete b.attachment;
  if(b.original){
   if(!(path==='/api/documents/save'||path==='/api/documents/bulk'||/^\/api\/(documents|invoices)\/\d+\/attach$/.test(path)))throw Error('File not allowed on this route');
   const f=originalInput(b.original),key=randomUUID();b.attachment=originalMeta(f,key);
   db.prepare('INSERT INTO ff_originals VALUES(?,?)').run(key,f.bytes);delete b.original;
  }
  const result=w.command(path,b);if(b.attachment&&path==='/api/documents/bulk'&&result.saved===0)db.prepare('DELETE FROM ff_originals WHERE key=?').run(b.attachment.key);return result;
 });
 out.original=path=>{const s=load();workspace(s);const record=fileDownloadTarget(s,path);if(!record?.attachment)return null;const data=db.prepare('SELECT data FROM ff_originals WHERE key=?').get(record.attachment.key);return data?{meta:record.attachment,data:data.data}:null};
 for(const k of ['rows','audit','master','read','digest','example'])out[k]=(...a)=>workspace(load())[k](...a);
 return out
}
export function seed(store){if(store.rows().length)return;const a=store.intake(base);store.decision(a.id,'approve','PO and GRN verified');store.intake({...base,invoiceNumber:'INV-1043',poNumber:'PO-2026-042',bankLast4:'0000'});store.intake({...base,invoiceNumber:'INV-1044',poNumber:'PO-2026-043'});const b=store.intake({...base,invoiceNumber:'INV-1045',poNumber:'PO-2026-044'});store.decision(b.id,'approve','Authorized demo approval');store.reconcile({reference:'UTR-DEMO-101',invoiceNumber:'INV-1045',poNumber:'PO-2026-044',amount:29500});store.intake({...base,invoiceNumber:'INV-1046',poNumber:'PO-2026-045',total:27000});}
