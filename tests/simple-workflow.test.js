import test from 'node:test';import assert from 'node:assert/strict';
import {newWorkspace,workspace} from '../src/workspace.js';
import {workspace as edgeWorkspace} from '../supabase/functions/finflow/workspace.js';
import {parseCSVRows,parseBulkRows} from '../src/invoice-parser.js';
import {extractBulkDocuments} from '../src/document.js';
import {zipSync,strToU8} from 'fflate';
import {base} from '../fixtures/data.js';
import {createServer} from '../src/server.js';
import {once} from 'node:events';
const usd={type:'credit_note',number:'CN-TEST-1',supplierName:'Example US',country:'US',currency:'USD',total:662.75,creditsUsed:100,creditRemaining:562.75,lineItems:[{name:'Consulting',quantity:1,unitPrice:662.75,amount:662.75}],taxes:[]};
const india={type:'invoice',number:base.invoiceNumber,supplierName:base.vendorName,supplierTaxId:base.vendorGstin,customerTaxId:base.buyerGstin,bankLast4:base.bankLast4,poNumber:base.poNumber,country:'IN',currency:'INR',issueDate:base.invoiceDate,dueDate:base.dueDate,subtotal:base.subtotal,total:base.total,taxes:[{name:'CGST',amount:base.cgst},{name:'SGST',amount:base.sgst},{name:'IGST',amount:base.igst}],lineItems:base.lines};
test('all currencies and credit notes save without posting into INR payables',()=>{
 const s=newWorkspace(),w=workspace(s),r=w.command('/api/documents/save',{document:usd,source:'credit.png'});
 assert.equal(r.status,'SAVED');assert.equal(w.read().documents[0].document.creditRemaining,562.75);assert.equal(w.rows().length,0);
 assert.throws(()=>w.command('/api/documents/'+r.id+'/submit',{verified:true}),/Only Indian INR/);
 assert.throws(()=>w.command('/api/documents/save',{document:usd}),/already saved/);
 const result=w.command('/api/documents/save',{id:r.id,document:{...usd,total:650}});assert.equal(result.id,r.id);
 assert.equal(workspace(JSON.parse(JSON.stringify(s))).read().documents[0].document.total,650);
});
test('legacy workspace state initializes document register and incomplete drafts are saved',()=>{
 const s=newWorkspace();delete s.documents;delete s.documentSeq;const w=workspace(s);
 const r=w.command('/api/documents/save',{document:{type:'unknown'}});assert.equal(r.status,'DRAFT');assert.ok(r.issues.includes('Document number'));assert.equal(w.read().documents.length,1);
});
test('INR document requires explicit confirmation and all deterministic approval checks',()=>{
 const w=edgeWorkspace(newWorkspace()),r=w.command('/api/documents/save',{document:india});
 assert.equal(w.rows().length,0);assert.throws(()=>w.command('/api/documents/'+r.id+'/submit',{}),/Confirm/);
 const submitted=w.command('/api/documents/'+r.id+'/submit',{verified:true});assert.equal(submitted.status,'PENDING_APPROVAL');assert.equal(w.read().documents[0].invoiceId,submitted.invoiceId);
 assert.throws(()=>w.command('/api/documents/'+r.id+'/submit',{verified:true}),/already been submitted/);
 assert.throws(()=>w.command('/api/documents/save',{id:r.id,document:india}),/already sent/);
});
test('bulk CSV maps each row individually and handles commas and quoted line breaks',()=>{
 const raw='Invoice number,Supplier,Total,Currency,Country,Notes\r\nA-1,"Example, Inc.","1,234.56",USD,US,"line 1\nline 2"\r\nA-2,Example India,500,INR,India,';
 const r=extractBulkDocuments(Buffer.from(raw),'batch.csv');assert.equal(r.records.length,2);assert.equal(r.records[0].document.total,1234.56);assert.equal(r.records[0].document.supplierName,'Example, Inc.');assert.equal(r.records[1].document.country,'IN');assert.equal(r.records[1].document.currency,'INR');
 assert.throws(()=>parseCSVRows('A,"bad'),/closing quote/);
 assert.throws(()=>parseBulkRows([['anything'],['not an invoice']]),/bulk template/);
});
test('real xlsx cell coordinates preserve gaps and Excel date serials',()=>{
 const keys=['Invoice number','Supplier','Total','Currency','Country','Issue date','Due date'];
 const head=keys.map((v,i)=>'<c r="'+String.fromCharCode(65+i)+'1" t="inlineStr"><is><t>'+v+'</t></is></c>').join('');
 const sheet='<worksheet><sheetData><row>'+head+'</row><row><c r="A2" t="inlineStr"><is><t>XL-1</t></is></c><c r="B2" t="inlineStr"><is><t>Example</t></is></c><c r="C2"><v>100</v></c><c r="D2" t="inlineStr"><is><t>USD</t></is></c><c r="F2"><v>46000</v></c></row></sheetData></worksheet>';
 const r=extractBulkDocuments(Buffer.from(zipSync({'xl/worksheets/sheet1.xml':strToU8(sheet)})),'bulk.xlsx').records[0].document;
 assert.equal(r.currency,'USD');assert.equal(r.country,'UNKNOWN');assert.equal(r.issueDate,'2025-12-09');assert.equal(r.total,100);
});
test('old FinFlow Field/Value exported CSV recovers a single credit note',()=>{
 const r=parseBulkRows(parseCSVRows('Field,Value\nType,credit_note\nDocument number,CN-4\nSupplier,Example Lab\nCurrency,USD\nTotal,100\nCredit remaining,50\n'));
 assert.equal(r.records[0].document.number,'CN-4');assert.equal(r.records[0].document.creditRemaining,50);assert.equal(r.records[0].document.type,'credit_note');
});
test('bulk partial successes and duplicates will not create a payable',()=>{
 const w=workspace(newWorkspace());const res=w.command('/api/documents/bulk',{source:'bulk.csv',items:[{document:usd},{document:usd},{document:{type:'invoice'}}]});
 assert.equal(res.saved,1);assert.equal(res.failed,2);assert.equal(w.read().documents.length,1);assert.equal(w.rows().length,0);
});
test('HTTP end-to-end upload two records, persist, edit and verify foreign posting denied',async()=>{
 const server=createServer({dbPath:':memory:',seedData:false});server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+server.address().port;
 async function post(path,data){const r=await fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:r.status,body:await r.json()}}
 try{const name='bulk.csv',data=Buffer.from('Invoice number,Supplier,Total,Currency,Country\nB-1,US Vendor,99,USD,US\nB-2,Indian Vendor,123,INR,IN').toString('base64');
 const parsed=await post('/api/extract',{mode:'bulk',document:{name,data}});assert.equal(parsed.status,200);assert.equal(parsed.body.records.length,2);
 const saved=await post('/api/documents/bulk',{source:name,items:parsed.body.records});assert.equal(saved.body.saved,2);
 const state=await (await fetch(origin+'/api/state')).json();assert.equal(state.documents.length,2);assert.equal(state.invoices.length,0);
 const foreign=state.documents.find(r=>r.document.currency==='USD');assert.equal((await post('/api/documents/'+foreign.id+'/submit',{verified:true})).status,400);
 assert.equal((await post('/api/documents/save',{id:foreign.id,document:{...foreign.document,total:100}})).status,200);
 assert.equal((await (await fetch(origin+'/api/state')).json()).documents.find(r=>r.id===foreign.id).document.total,100)
 }finally{server.close();await once(server,'close')}
});
