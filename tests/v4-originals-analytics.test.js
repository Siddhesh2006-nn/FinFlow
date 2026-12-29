import test from 'node:test';
import assert from 'node:assert/strict';
import {newWorkspace,workspace} from '../src/workspace.js';
import {originalInput,originalMeta,attachmentRecord} from '../src/attachments.js';
import {summarizeWorkspace,reportDay,digestEmail} from '../src/report.js';
import {previewSpreadsheet} from '../src/document.js';
import {createServer} from '../src/server.js';
import {once} from 'node:events';
import {zipSync,strToU8} from 'fflate';
const doc={type:'invoice',number:'D-1',supplierName:'Synthetic',country:'US',currency:'USD',issueDate:'2024-08-05',total:100};
const raw='Invoice number,Supplier,Total,Currency\nD-1,Synthetic,100,USD\nD-2,Synthetic,200,EUR';
const file={name:'batch.csv',data:Buffer.from(raw).toString('base64')};
test('original validates bytes, allowed format and file size',()=>{
 const d=originalInput(file);assert.equal(d.mime,'text/csv');assert.equal(Buffer.from(d.bytes).toString(),raw);
 assert.throws(()=>originalInput({...file,name:'fake.pdf'}),/contents/);
 assert.throws(()=>originalInput({...file,name:'evil.html'}),/Unsupported/);
 assert.throws(()=>originalInput({name:'large.csv',data:Buffer.alloc(3*1024*1024+1,65).toString('base64')}),/3 MB/);
});
test('record time is different from printed invoice date; attaching an old original never changes record creation',()=>{
 const s=newWorkspace(),w=workspace(s);const r=w.command('/api/documents/save',{document:doc});
 const added=s.documents[0].created_at;assert.notEqual(added.slice(0,10),doc.issueDate);
 const a=originalMeta(originalInput(file),'private-key');w.command('/api/documents/'+r.id+'/attach',{attachment:a});
 assert.equal(s.documents[0].created_at,added);assert.equal(s.documents[0].attachment.name,'batch.csv');
 assert.throws(()=>w.command('/api/documents/'+r.id+'/attach',{attachment:a}),/already attached/);
 assert.throws(()=>attachmentRecord(s,'document',999),/not found/);
});
test('bulk files saved once and shared across successful records; currency figures not combined',()=>{
 const s=newWorkspace(),w=workspace(s),attachment=originalMeta(originalInput(file),'shared');
 const r=w.command('/api/documents/bulk',{items:[{document:doc},{document:{...doc,number:'D-2',currency:'EUR',total:200}},{document:{...doc,number:'D-3',type:'credit_note',total:25}}],attachment});
 assert.equal(r.saved,3);assert.ok(s.documents.every(d=>d.attachment.key==='shared'));
 const a=summarizeWorkspace(s);assert.equal(a.total,3);assert.equal(a.hasFile,3);
 assert.equal(a.byCurrency.find(x=>x.currency==='USD').invoices,100);assert.equal(a.byCurrency.find(x=>x.currency==='USD').credits,25);assert.equal(a.byCurrency.find(x=>x.currency==='EUR').invoices,200);
});
test('IST day boundary and linked invoice deduplication',()=>{
 assert.equal(reportDay('2026-12-29T19:30:00Z'),'2026-12-30');
 const s=newWorkspace();s.documents=[{id:1,created_at:'2026-12-29T19:30:00Z',invoiceId:1,document:{...doc,currency:'INR'}}];s.invoices=[{id:1,total:12000,status:'APPROVED',created_at:'2026-12-29T19:30:00Z',details:{invoice:{dueDate:'2026-12-29'}}}];
 const a=summarizeWorkspace(s,{now:'2026-12-30T00:30:00Z',days:1});
 assert.equal(a.total,1);assert.equal(a.addedToday,1);assert.equal(a.approvedINR,120);assert.equal(a.overdueINR,120);assert.equal(a.byCurrency[0].invoices,120);
 const mail=digestEmail(a);assert.match(mail.subject,/30 December 2026/);assert.match(mail.html,/Open FinFlow dashboard/);assert.match(mail.html,/INR/);
});
test('CSV and Excel preview retain visible cells and never execute formulas',()=>{
 const c=previewSpreadsheet(Buffer.from(raw),'batch.csv');assert.equal(c.sheets[0].rows[1][0],'D-1');
 const sheet='<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>Invoice</t></is></c><c r="C1"><f>1+1</f><v>2</v></c></row></sheetData></worksheet>';
 const x=previewSpreadsheet(Buffer.from(zipSync({'xl/worksheets/sheet1.xml':strToU8(sheet)})),'sheet.xlsx');
 assert.deepEqual(x.sheets[0].rows[0],['Invoice','','2']);
});
test('HTTP save and retrieve original bytes, separate metadata, reject replacement and spoofed attachment',async()=>{
 const server=createServer({dbPath:':memory:',seedData:false});server.listen(0,'127.0.0.1');await once(server,'listening');const url='http://127.0.0.1:'+server.address().port;
 const post=(path,b)=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
 try{
  const r=await (await post('/api/documents/save',{document:doc,original:file})).json();assert.equal(r.status,'SAVED');
  const download=await fetch(url+'/api/files/document/'+r.id);assert.equal(download.status,200);assert.equal(await download.text(),raw);
  assert.equal((await post('/api/documents/'+r.id+'/attach',{original:file})).status,400);
  const fake=await (await post('/api/documents/save',{document:{...doc,number:'FAKE'},attachment:{key:'other',name:'secret'}})).json();
  const state=await (await fetch(url+'/api/state')).json();assert.ok(!state.documents.find(d=>d.id===fake.id).attachment);
  assert.ok(state.documents.find(d=>d.id===r.id).attachment);assert.equal(state.analytics.hasFile,1);assert.ok(!JSON.stringify(state).includes(file.data));
 }finally{server.close();await once(server,'close')}
});
test('owner report excludes seeded demo invoices by default in live analytics and mail',()=>{
 const s=newWorkspace();s.invoices=[{id:1,total:50000,status:'APPROVED',created_at:'2026-12-29T19:30:00Z',details:{invoice:{poNumber:'PO-DEMO-101',dueDate:'2026-12-29'}}}];
 const a=summarizeWorkspace(s,{now:'2026-12-30T00:30:00Z',days:1,excludeDemo:true});
 assert.equal(a.total,0);assert.equal(a.approvedINR,0);assert.equal(a.overdueINR,0);assert.equal(a.demoCount,1);assert.match(digestEmail(a).html,/Excluded 1 synthetic demo/);
});
