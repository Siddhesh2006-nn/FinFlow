import {assess,bankMatch,parseText} from './core.js';
import {base,context,textInvoice} from '../fixtures/data.js';
import {fileTarget} from './attachments.js';
import {summarizeWorkspace} from './report.js';
export const newWorkspace = () => ({invoices:[],documents:[],documentSeq:0,audit:[],master:structuredClone(context),settings:{company:'Northstar Manufacturing',paused:false,reviewThreshold:0,reminderDays:7},bankRuns:[],seq:0,auditSeq:0,revisionSeq:0});
const clean=v=>String(v??'').trim(), norm=v=>clean(v).toUpperCase().replace(/\s+/g,'');
const must=(p,msg)=>{if(!p)throw Error(msg)};
const tim=()=>new Date().toISOString();
const gst=v=>/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v);
const strNote=v=>{const n=clean(v);must(n.length>0,'A reason is required');return n.slice(0,500)};
const locked=r=>['APPROVED','RECONCILED'].includes(r.status);
export function workspace(s) {
  s.documents??=[];s.documentSeq??=Math.max(0,...s.documents.map(r=>r.id||0));
  const audit=(id,event,actor,note)=>s.audit.unshift({id:++s.auditSeq,invoice_id:id,event,actor,note,at:tim()});
  const master=(except)=>({...s.master,existingKeys:s.invoices.filter(r=>r.id!==except).map(r=>r.invoice_key)});
  const row=id=>{const r=s.invoices.find(r=>r.id===id);must(r,'Invoice not found');return r};
  const fill=(r,result)=>Object.assign(r,{invoice_key:result.invoice.invoiceNumber&&result.invoice.vendorGstin?result.key:'INVALID|'+r.id,invoice_number:result.invoice.invoiceNumber||'UNREADABLE',vendor:result.invoice.vendorName||'Unknown',total:result.invoice.total,status:result.status,details:result});
  function intake(input,external) {
    must(!s.settings.paused,'Intake is paused by the operator');
    const result=assess(input,master());if(external&&JSON.stringify(external)!==JSON.stringify(result))throw Error('Remote decision disagrees with local integrity checks');
    const old=s.invoices.find(r=>r.invoice_key===result.key);if(old){audit(old.id,'DUPLICATE_BLOCKED','automation','Repeat invoice key');return {id:old.id,...result,status:'DUPLICATE_BLOCKED'}}
    const r={id:++s.seq,created_at:tim(),bank_ref:null,revisions:[],reviewed:false};fill(r,result);s.invoices.unshift(r);audit(r.id,'INGESTED','automation',result.status+' • '+result.exceptions.join(', '));return {id:r.id,...result};
  }
  function decision(id,action,note){
    const r=row(id),n=strNote(note);must(['approve','reject'].includes(action),'Invalid decision');
    if(action==='reject'){must(['PENDING_APPROVAL','REVIEW','SECOND_REVIEW'].includes(r.status),'Cannot reject this status');r.status='REJECTED'}
    else{
      must(['PENDING_APPROVAL','SECOND_REVIEW'].includes(r.status),'Only clean pending invoices can be approved');
      // Recheck current master so a stale approval cannot bypass changed reference data.
      const result=assess(r.raw??toInput(r.details.invoice),master(id));
      must(result.status==='PENDING_APPROVAL','Reference data changed; revalidate first');
      must(!s.invoices.some(o=>o.id!==id&&locked(o)&&o.details.invoice.poNumber===r.details.invoice.poNumber),'Purchase order already approved or reconciled; duplicate full billing blocked');
      if(r.status==='PENDING_APPROVAL'&&s.settings.reviewThreshold>0&&r.total>=s.settings.reviewThreshold*100){r.status='SECOND_REVIEW';r.reviewed=true}
      else r.status='APPROVED';
    }
    audit(id,r.status,'workspace owner',n);return {id,status:r.status}
  }
  function revise(id,input,note){
    const r=row(id),n=strNote(note);must(['REVIEW','PENDING_APPROVAL','SECOND_REVIEW'].includes(r.status),'Only unapproved invoices can be corrected');
    const res=assess(input,master(id));must(!res.exceptions.includes('DUPLICATE'),'Correction would duplicate an existing invoice');
    r.revisions.unshift({version:++s.revisionSeq,at:tim(),note:n,previous:r.details});fill(r,res);r.reviewed=false;delete r.raw;audit(id,'REVALIDATED','workspace owner',n+' • '+res.status);return {id,...res}
  }
  function reconcile(input){
    const res=bankMatch(s.invoices,input.reference,input.invoiceNumber,input.amount);if(res.status==='RECONCILED'){const r=row(res.id);r.status=res.status;r.bank_ref=res.reference;audit(r.id,'RECONCILED','automation','Bank reference '+res.reference)}else audit(null,'BANK_REVIEW','automation',res.reason);
    s.bankRuns.unshift({at:tim(),reference:clean(input.reference),invoiceNumber:clean(input.invoiceNumber),amount:input.amount,...res});return res
  }
  function batch(items){must(Array.isArray(items)&&items.length>0&&items.length<=100,'Provide 1–100 bank lines');must(items.every(x=>x&&typeof x==='object'),'Invalid bank line');const results=items.map(reconcile);return {matched:results.filter(r=>r.status==='RECONCILED').length,review:results.filter(r=>r.status==='REVIEW').length,results}}
  function settings(b){
    must(typeof b.paused==='boolean','Invalid pause setting');const company=clean(b.company);must(company.length>1&&company.length<=100,'Company name must be 2–100 characters');must(Number.isFinite(b.reviewThreshold)&&b.reviewThreshold>=0&&b.reviewThreshold<=1e9,'Invalid threshold');must(Number.isInteger(b.reminderDays)&&b.reminderDays>=1&&b.reminderDays<=30,'Reminder window must be 1–30 days');
    s.settings={company,paused:b.paused,reviewThreshold:b.reviewThreshold,reminderDays:b.reminderDays};audit(null,'POLICY_UPDATED','workspace owner','Intake '+(b.paused?'paused':'active')+'; second review ₹'+b.reviewThreshold);return s.settings
  }
  function saveVendor(b){
    const v={gstin:norm(b.gstin),name:clean(b.name),bankLast4:clean(b.bankLast4)};must(gst(v.gstin)&&v.name.length>1&&v.name.length<=100&&/^\d{4}$/.test(v.bankLast4),'Valid GSTIN, name and bank last four required');
    const existing=s.master.vendors.find(x=>x.gstin===v.gstin);must(!existing||existing.bankLast4===v.bankLast4,'Bank details cannot be changed here; independent verification is required');const note=strNote(b.note);
    if(existing)Object.assign(existing,v);else s.master.vendors.push(v);audit(null,'SUPPLIER_SAVED','workspace owner',v.gstin+' • '+note);return v
  }
  function lines(input,po){must(Array.isArray(input)&&input.length>0&&input.length<=100,'1–100 item lines required');const out=input.map(l=>({sku:norm(l?.sku),quantity:Number(l?.quantity),...(po?{unitPrice:Number(l?.unitPrice),taxRate:Number(l?.taxRate)}:{})}));must(out.every(l=>l.sku&&Number.isInteger(l.quantity)&&l.quantity>0&&l.quantity<=1e5&&(!po||Number.isFinite(l.unitPrice)&&l.unitPrice>=0&&l.unitPrice<=1e9&&[0,5,12,18,28].includes(l.taxRate)))&&new Set(out.map(l=>l.sku)).size===out.length,'Invalid or duplicate item line');return out}
  const poUnlocked=num=>must(!s.invoices.some(r=>locked(r)&&r.details.invoice.poNumber===num),'Approved or reconciled PO is locked');
  function savePO(b){const number=norm(b.number),vendorGstin=norm(b.vendorGstin);must(number&&s.master.vendors.some(v=>v.gstin===vendorGstin),'PO number and approved supplier required');poUnlocked(number);const v={number,vendorGstin,lines:lines(b.lines,true)},note=strNote(b.note);const i=s.master.purchaseOrders.findIndex(p=>p.number===number);if(i<0)s.master.purchaseOrders.push(v);else s.master.purchaseOrders[i]=v;audit(null,'PO_SAVED','workspace owner',number+' • '+note);return v}
  function saveReceipt(b){const poNumber=norm(b.poNumber),p=s.master.purchaseOrders.find(x=>x.number===poNumber);must(p,'PO not found');poUnlocked(poNumber);const v={poNumber,lines:lines(b.lines,false)},note=strNote(b.note);must(v.lines.every(l=>p.lines.some(x=>x.sku===l.sku&&l.quantity<=x.quantity)),'Receipt quantity or SKU exceeds PO');const i=s.master.receipts.findIndex(x=>x.poNumber===poNumber);if(i<0)s.master.receipts.push(v);else s.master.receipts[i]=v;audit(null,'RECEIPT_SAVED','workspace owner',poNumber+' • '+note);return v}
  function digest(asOf=new Date().toISOString().slice(0,10)){
    must(/^\d{4}-\d{2}-\d{2}$/.test(asOf)&&!isNaN(Date.parse(asOf))&&new Date(asOf).toISOString().slice(0,10)===asOf,'Invalid as-of date');
    const due=r=>{const d=r.details.invoice.dueDate;return /^\d{4}-\d{2}-\d{2}$/.test(d)?Math.round((Date.parse(d)-Date.parse(asOf))/864e5):NaN};
    const total=rs=>rs.reduce((a,r)=>a+(r.total||0),0);
    const approved=s.invoices.filter(r=>r.status==='APPROVED'), pending=s.invoices.filter(r=>['PENDING_APPROVAL','SECOND_REVIEW'].includes(r.status)), exceptions=s.invoices.filter(r=>r.status==='REVIEW'),paid=s.invoices.filter(r=>r.status==='RECONCILED');
    const aging=[{label:'Not due',rows:approved.filter(r=>due(r)>=0)},{label:'1–30 days',rows:approved.filter(r=>due(r)<0&&due(r)>=-30)},{label:'31–60 days',rows:approved.filter(r=>due(r)<-30&&due(r)>=-60)},{label:'60+ days',rows:approved.filter(r=>due(r)<-60)}].map(b=>({label:b.label,count:b.rows.length,total:total(b.rows)}));
    const actions=approved.filter(r=>due(r)<=s.settings.reminderDays).sort((a,b)=>due(a)-due(b)).map(r=>({id:r.id,invoice:r.invoice_number,vendor:r.vendor,total:r.total,due:r.details.invoice.dueDate,days:due(r),action:due(r)<0?'Overdue review':'Upcoming payment review'}));
    return {asOf,approved:total(approved),pending:total(pending),exceptions:total(exceptions),paid:total(paid),overdue:total(approved.filter(r=>due(r)<0)),aging,actions,counts:{approved:approved.length,pending:pending.length,exceptions:exceptions.length,paid:paid.length}}
  }
  function example(){const po=s.master.purchaseOrders.find(p=>!s.invoices.some(r=>r.details.invoice.poNumber===p.number)&&p.vendorGstin===base.vendorGstin&&JSON.stringify(p.lines)===JSON.stringify(base.lines));return {text:textInvoice({...base,poNumber:po?.number||base.poNumber,invoiceNumber:'INV-NEW-'+Date.now().toString().slice(-8)})}}
  // Save source-currency records separately from the INR approval ledger.
  // Original file bytes live outside workspace JSON; attachments are server-validated metadata.
  const docTypes=['invoice','credit_note','debit_note','proforma','receipt','unknown'];
  const docString=(v,max=500)=>{must(v==null||typeof v==='string','Invalid document text');const t=clean(v);must(t.length<=max,'Document field is too long');return t};
  const docAmount=v=>{must(v==null||(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12),'Invalid document amount');return v??null};
  const docTextFields=['number','country','currency','taxRegime','issueDate','dueDate','reference','poNumber','supplierName','supplierAddress','supplierTaxId','customerName','customerAddress','customerTaxId','bankLast4','paymentTerms','notes','terms'];
  const docAmounts=['subtotal','discount','shipping','total','amountPaid','amountDue','creditsUsed','creditRemaining'];
  const docList=(v,max,fn)=>{must(v==null||Array.isArray(v)&&v.length<=max,'Too many document entries');return (v||[]).map(x=>{must(x&&typeof x==='object'&&!Array.isArray(x),'Invalid document entry');return fn(x)})};
  function normalizedDocument(d){
    must(d&&typeof d==='object'&&!Array.isArray(d),'Document details required');
    const x={type:docTypes.includes(d.type)?d.type:'unknown'};
    for(const k of docTextFields)x[k]=docString(d[k],['notes','terms','supplierAddress','customerAddress'].includes(k)?3000:500);
    x.country=x.country.toUpperCase();x.currency=x.currency.toUpperCase();
    for(const k of docAmounts)x[k]=docAmount(d[k]);
    x.lineItems=docList(d.lineItems,100,l=>({...Object.fromEntries(['name','sku','description','hsnSac','unit'].map(k=>[k,docString(l[k],1000)])),...Object.fromEntries(['quantity','unitPrice','discount','amount','taxRate'].map(k=>[k,docAmount(l[k])]))}));
    x.taxes=docList(d.taxes,50,t=>({name:docString(t.name),amount:docAmount(t.amount),rate:docAmount(t.rate)}));
    x.customFields=docList(d.customFields,50,t=>({name:docString(t.name),value:docString(t.value,1000)}));
    must(JSON.stringify(x).length<=60000,'Document exceeds saved detail limit');
    return x;
  }
  const docIssues=d=>[!d.number&&'Document number',!d.supplierName&&'Supplier name',(!/^[A-Z]{3}$/.test(d.currency))&&'Currency',d.total===null&&'Total amount',d.type==='unknown'&&'Document type'].filter(Boolean);
  const docKey=d=>d.number&&d.supplierName&&/^[A-Z]{3}$/.test(d.currency)?[d.type,norm(d.number),norm(d.supplierName),d.currency].join('|'):null;
  function saveDocument(b){
    const d=normalizedDocument(b.document),edit=b.id!==undefined&&b.id!==null;
    let r=edit?s.documents.find(x=>x.id===b.id):null;
    if(edit){must(r,'Saved document not found');must(!r.invoiceId,'Document already sent to the invoice workflow; correct the linked invoice instead')}
    else must(!s.settings.paused,'Intake is paused');
    const key=docKey(d);must(!key||!s.documents.some(x=>x.id!==r?.id&&docKey(x.document)===key),'This document is already saved. Open it in All documents.');
    const issues=docIssues(d);
    must(!b.attachment||!r?.attachment,'An original file is already attached');
    if(!r){must(s.documents.length<500,'Document library limit reached (500 records)');r={id:++s.documentSeq,created_at:tim(),source:docString(b.source,240),invoiceId:null};s.documents.unshift(r)}
    Object.assign(r,{...(b.attachment?{attachment:b.attachment}:{}),document:d,issues,status:issues.length?'DRAFT':'SAVED',updated_at:tim()});
    audit(null,edit?'DOCUMENT_UPDATED':'DOCUMENT_SAVED','workspace owner',(d.number||'Untitled document')+' • '+(d.supplierName||'Unknown supplier'));
    return {id:r.id,status:r.status,issues};
  }
  function bulkDocuments(b){
    must(!s.settings.paused,'Intake is paused');must(Array.isArray(b.items)&&b.items.length>=1&&b.items.length<=100,'Choose 1–100 document rows');
    const results=b.items.map((item,i)=>{try{must(item&&typeof item==='object','Invalid row');const d=normalizedDocument(item.document),issues=docIssues(d);must(!issues.length,'Missing: '+issues.join(', '));return {row:i+1,ok:true,...saveDocument({document:d,source:b.source,attachment:b.attachment})}}catch(err){return {row:i+1,ok:false,error:String(err.message)}}});
    return {saved:results.filter(r=>r.ok).length,failed:results.filter(r=>!r.ok).length,results};
  }
  function submitDocument(id,b){
    const r=s.documents.find(x=>x.id===id);must(r,'Saved document not found');must(!r.invoiceId,'This document has already been submitted');const d=r.document;
    must(d.type==='invoice'&&d.country==='IN'&&d.currency==='INR','Only Indian INR invoices can enter automated approval');
    must(b.verified===true,'Confirm that the original invoice details are correct');must(!docIssues(d).length,'Complete the basic document details before submitting');
    const tax=k=>{const a=d.taxes.filter(t=>norm(t.name)===k);return a.length&&a.every(t=>t.amount!==null)?a.reduce((v,t)=>v+t.amount,0):null};
    const res=intake({invoiceNumber:d.number,vendorName:d.supplierName,vendorGstin:d.supplierTaxId,buyerGstin:d.customerTaxId,poNumber:d.poNumber,invoiceDate:d.issueDate,dueDate:d.dueDate,bankLast4:d.bankLast4,subtotal:d.subtotal,total:d.total,cgst:tax('CGST'),sgst:tax('SGST'),igst:tax('IGST'),lines:d.lineItems.map(l=>({sku:l.sku||l.name,quantity:l.quantity,unitPrice:l.unitPrice,taxRate:l.taxRate})),confidence:1});
    if(res.status==='DUPLICATE_BLOCKED')throw Error('This invoice already exists in the approval ledger');
    r.invoiceId=res.id;r.status='SUBMITTED';r.updated_at=tim();return {id:r.id,invoiceId:res.id,status:res.status};
  }
  function command(path,b){
    const target=fileTarget(s,path);if(target){must(b.attachment,'Choose the original file');must(!target.attachment,'An original file is already attached');target.attachment=b.attachment;audit(null,'ORIGINAL_ATTACHED','workspace owner',b.attachment.name);return {id:target.id,attachment:target.attachment}}
    if(path==='/api/documents/save')return saveDocument(b);
    if(path==='/api/documents/bulk')return bulkDocuments(b);
    const docMatch=path.match(/^\/api\/documents\/(\d+)\/submit$/);if(docMatch)return submitDocument(+docMatch[1],b);
    if(path==='/api/intake'){must(!b.document||b.document.mime==='text/plain','PDF and image OCR require the local Node server');return intake(b.invoice||parseText(b.document?atob(b.document.data):b.text))}
    let m=path.match(/^\/api\/invoices\/(\d+)\/(decision|revise)$/);if(m)return m[2]==='decision'?decision(+m[1],b.action,b.note):revise(+m[1],b.invoice,b.note);
    if(path==='/api/reconcile')return reconcile(b);
    if(path==='/api/bank/batch')return batch(b.items);
    if(path==='/api/settings')return settings(b);
    if(path==='/api/master/vendor')return saveVendor(b);
    if(path==='/api/master/po')return savePO(b);
    if(path==='/api/master/receipt')return saveReceipt(b);
    throw Error('Unknown command');
  }
  return {intake,decision,revise,reconcile,batch,settings,saveVendor,savePO,saveReceipt,digest,example,command,master,rows:()=>s.invoices,audit:()=>s.audit,read:()=>({...s,master:master(),digest:digest(),analytics:summarizeWorkspace(s),analyticsLive:summarizeWorkspace(s,{excludeDemo:true})})}
}
export function toInput(inv){return {...inv,...Object.fromEntries(['subtotal','cgst','sgst','igst','total'].map(k=>[k,inv[k]===null?null:inv[k]/100])),lines:inv.lines.map(l=>({...l,unitPrice:l.unitPrice===null?null:l.unitPrice/100}))}}
export function seedDemo(s){
 if(s.invoices.length)return;const w=workspace(s),today=new Date();
 const date=n=>{const d=new Date(today);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
 const suppliers=[{gstin:'27LMNOP1234Q1Z7',name:'Aster Logistics',bankLast4:'7318'},{gstin:'27RSTUV5678W1Z4',name:'Atlas Components',bankLast4:'9265'},{gstin:'27KLMNO4321P1Z6',name:'Vertex Technology',bankLast4:'1942'},{gstin:'27TUVWX8765Y1Z3',name:'Horizon Packaging',bankLast4:'6032'}];s.master.vendors.push(...suppliers);
 const specs=[['INV-1042',0,25000,-12,'APPROVED'],['INV-1043',1,85000,5,'REVIEW'],['INV-1044',2,124000,12,'PENDING_APPROVAL'],['INV-1045',3,52000,-4,'RECONCILED'],['INV-1046',4,18200,-2,'REVIEW'],['INV-1047',1,64000,-35,'APPROVED'],['INV-1048',2,97000,4,'APPROVED'],['INV-1049',3,36000,20,'PENDING_APPROVAL'],['INV-1050',4,210000,-66,'APPROVED'],['INV-1051',2,42000,-1,'RECONCILED'],['INV-1052',1,17200,9,'REVIEW'],['INV-1053',3,112000,18,'PENDING_APPROVAL'],['INV-1054',0,38000,11,'APPROVED']];
 specs.forEach(([num,v,sub,due,status],i)=>{const vendor=s.master.vendors[v],po='PO-DEMO-'+String(101+i),lines=[{sku:'ITEM-'+(101+i),quantity:10,unitPrice:sub/10,taxRate:18}];s.master.purchaseOrders.push({number:po,vendorGstin:vendor.gstin,lines});s.master.receipts.push({poNumber:po,lines:[{sku:lines[0].sku,quantity:10}]});const tax=sub*.09;const inv={...base,invoiceNumber:num,vendorName:vendor.name,vendorGstin:vendor.gstin,bankLast4:status==='REVIEW'&&i===1?'0000':vendor.bankLast4,invoiceDate:date(Math.min(-2,due-30)),dueDate:date(due),poNumber:po,lines,subtotal:sub,cgst:tax,sgst:tax,igst:0,total:status==='REVIEW'&&i!==1?sub:sub+2*tax,confidence:1};const r=w.intake(inv);if(['APPROVED','RECONCILED'].includes(status))w.decision(r.id,'approve','Synthetic PO and receipt verified');if(status==='RECONCILED')w.reconcile({reference:'DEMO-UTR-'+i,invoiceNumber:num,amount:inv.total});const row=s.invoices.find(x=>x.id===r.id);row.created_at=date(-Math.max(0,12-i))+'T10:00:00.000Z';});
}
