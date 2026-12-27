export function assess(invoice, context) {
  const str=v=>typeof v==='string'?v.trim():'';
  const norm=v=>str(v).toUpperCase().replace(/\s+/g,'');
  const money=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e9?Math.round(v*100):null;
  const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
  const gst=v=>/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v);
  const src=invoice&&typeof invoice==='object'?invoice:{};
  const inv={invoiceNumber:norm(src.invoiceNumber),vendorGstin:norm(src.vendorGstin),vendorName:str(src.vendorName),buyerGstin:norm(src.buyerGstin),poNumber:norm(src.poNumber),invoiceDate:str(src.invoiceDate),dueDate:str(src.dueDate),bankLast4:str(src.bankLast4),subtotal:money(src.subtotal),cgst:money(src.cgst),sgst:money(src.sgst),igst:money(src.igst),total:money(src.total),confidence:typeof src.confidence==='number'?src.confidence:0,lines:Array.isArray(src.lines)?src.lines.map(l=>({sku:norm(l?.sku),quantity:typeof l?.quantity==='number'?l.quantity:null,unitPrice:money(l?.unitPrice),taxRate:typeof l?.taxRate==='number'?l.taxRate:null})):[]};
  const checks=[];
  const check=(code,ok,detail)=>checks.push({code,passed:!!ok,detail});
  check('REQUIRED',!!(inv.invoiceNumber&&inv.vendorName&&inv.poNumber&&inv.lines.length&&[inv.subtotal,inv.cgst,inv.sgst,inv.igst,inv.total].every(x=>x!==null)),'Required invoice, PO, lines and totals');
  check('GSTIN_FORMAT',gst(inv.vendorGstin)&&gst(inv.buyerGstin),'GSTIN format only; no registry verification');
  check('DATES',validDate(inv.invoiceDate)&&validDate(inv.dueDate)&&inv.dueDate>=inv.invoiceDate,'Valid ISO dates; due date cannot precede invoice');
  check('EXTRACTION',Number.isFinite(inv.confidence)&&inv.confidence>=0.9&&inv.confidence<=1,'Extraction confidence ≥ 90%; heuristic, not calibrated');
  const key=inv.vendorGstin+'|'+inv.invoiceNumber;
  check('DUPLICATE',!!inv.invoiceNumber&&!(context.existingKeys||[]).includes(key),'Supplier GSTIN + normalized invoice number');
  const vendor=(context.vendors||[]).find(v=>norm(v.gstin)===inv.vendorGstin);
  check('VENDOR',!!vendor,'Supplier exists in approved master');
  check('BANK_DETAILS',!!vendor&&/^\d{4}$/.test(inv.bankLast4)&&inv.bankLast4===vendor.bankLast4,'Bank last four match supplier master (not full verification)');
  const lineValid=inv.lines.length>0&&inv.lines.every(l=>l.sku&&Number.isInteger(l.quantity)&&l.quantity>0&&l.quantity<=100000&&l.unitPrice!==null&&[0,5,12,18,28].includes(l.taxRate))&&new Set(inv.lines.map(l=>l.sku)).size===inv.lines.length;
  check('LINE_FIELDS',lineValid,'Positive integer quantities, supported demo GST rates, unique SKU');
  const calcSub=lineValid?inv.lines.reduce((s,l)=>s+l.quantity*l.unitPrice,0):null;
  const calcTax=lineValid?inv.lines.reduce((s,l)=>s+Math.round(l.quantity*l.unitPrice*l.taxRate/100),0):null;
  check('TOTALS',calcSub!==null&&inv.subtotal===calcSub&&[inv.cgst,inv.sgst,inv.igst,inv.total].every(x=>x!==null)&&inv.cgst+inv.sgst+inv.igst===calcTax&&inv.total===calcSub+calcTax,'Recompute subtotal, total tax and grand total in paise');
  const same=inv.vendorGstin.slice(0,2)===inv.buyerGstin.slice(0,2);
  check('TAX_SPLIT',calcTax!==null&&(same?inv.igst===0&&inv.cgst===Math.floor(calcTax/2)&&inv.sgst===Math.ceil(calcTax/2):inv.igst===calcTax&&inv.cgst===0&&inv.sgst===0),'Demo intra/inter-state split using GSTIN prefixes');
  const po=(context.purchaseOrders||[]).find(p=>norm(p.number)===inv.poNumber&&norm(p.vendorGstin)===inv.vendorGstin);
  const receipt=(context.receipts||[]).find(r=>norm(r.poNumber)===inv.poNumber);
  check('PO',!!po,'Purchase order belongs to supplier');
  check('RECEIPT',!!receipt,'Goods receipt exists');
  check('THREE_WAY',!!po&&!!receipt&&lineValid&&inv.lines.length===po.lines.length&&inv.lines.every(l=>{const p=po.lines.find(x=>norm(x.sku)===l.sku),r=receipt.lines.find(x=>norm(x.sku)===l.sku);return p&&r&&p.quantity===l.quantity&&r.quantity===l.quantity&&money(p.unitPrice)===l.unitPrice&&p.taxRate===l.taxRate;}),'Exact full invoice / PO / received quantity and price; no partial billing');
  const exceptions=checks.filter(c=>!c.passed).map(c=>c.code);
  return {invoice:inv,key,checks,exceptions,status:exceptions.length?'REVIEW':'PENDING_APPROVAL'};
}
export function parseText(text) {
  const field=k=>String(text).match(new RegExp('^'+k+'\\s*:\\s*(.*?)\\s*$','im'))?.[1]||'';
  const number=k=>{let x=field(k).replace(/,/g,'');return /^\d+(\.\d{1,2})?$/.test(x)?Number(x):null};
  const lines=String(text).split(/\r?\n/).filter(s=>/^ITEM\s*:/i.test(s)).map(s=>{const [sku,q,p,t]=s.replace(/^ITEM\s*:\s*/i,'').split(/\s*\|\s*/);return {sku,quantity:Number(q),unitPrice:Number(p),taxRate:Number(t)}});
  const out={invoiceNumber:field('Invoice Number'),vendorName:field('Vendor'),vendorGstin:field('Vendor GSTIN'),buyerGstin:field('Buyer GSTIN'),poNumber:field('PO Number'),invoiceDate:field('Invoice Date'),dueDate:field('Due Date'),bankLast4:field('Bank Last4'),subtotal:number('Subtotal'),cgst:number('CGST'),sgst:number('SGST'),igst:number('IGST'),total:number('Total'),lines};
  out.confidence=(Object.values(out).filter(v=>v!==null&&v!==''&&(!Array.isArray(v)||v.length)).length)/Object.keys(out).length;
  return out;
}
export function bankMatch(rows,reference,invoiceNumber,amount) {
  const ref=String(reference||'').trim().toUpperCase(), num=String(invoiceNumber||'').trim().toUpperCase().replace(/\s+/g,''),paise=typeof amount==='number'&&Number.isFinite(amount)&&amount>0?Math.round(amount*100):null;
  if(!ref||!num||paise===null)return {status:'REVIEW',reason:'INVALID_BANK_INPUT'};
  if(rows.some(r=>r.bank_ref===ref))return {status:'REVIEW',reason:'DUPLICATE_BANK_REFERENCE'};
  const matches=rows.filter(r=>r.status==='APPROVED'&&r.invoice_number===num&&r.total===paise);
  return matches.length===1?{status:'RECONCILED',id:matches[0].id,reference:ref}:{status:'REVIEW',reason:matches.length?'AMBIGUOUS_MATCH':'NO_APPROVED_EXACT_MATCH'};
}
