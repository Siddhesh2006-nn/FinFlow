import {parseText} from './core.js';
const tidy=s=>String(s??'').trim().replace(/^[:#|\s]+|[|\s]+$/g,'');
// Source notation is retained; no exchange-rate conversion or implied zero.
const number=s=>{
 let t=String(s??'').trim().replace(/(?:\b(?:INR|USD|EUR|GBP|CAD|AUD|NZD|SGD|HKD|JPY|AED|SAR|CHF|CNY|ZAR|MXN|BRL|SEK|NOK|DKK|PLN|KRW|THB|IDR|MYR|PHP|VND)\b|Rs\.?|US\$|CA\$|AU\$|CN¥|[₹$€£¥₩₱฿₫])/gi,'').replace(/[\s\u00a0\u202f']/g,'');
 let sign=1;if(/^\(.*\)$/.test(t)){sign=-1;t=t.slice(1,-1)}if(t.startsWith('-')){sign=-1;t=t.slice(1)}
 if(!/^\d[\d.,]*$/.test(t))return null;
 if(t.includes(',')&&t.includes('.')){const decimal=t.lastIndexOf(',')>t.lastIndexOf('.')?',':'.';t=t.replace(decimal===','?/\./g:/,/g,'').replace(decimal,'.')}
 else if(t.includes(',')){t=/^\d{1,3}(?:,\d{2})*,\d{3}$/.test(t)||/^\d{1,3}(?:,\d{3})+$/.test(t)?t.replace(/,/g,''):t.replace(',','.')}
 else if(/^\d{1,3}(?:\.\d{3}){2,}$/.test(t))t=t.replace(/\./g,'');
 return /^\d+(?:\.\d{1,6})?$/.test(t)?sign*Number(t):null;
};
const formatDate=(s,country='')=>{
 const t=tidy(s);let m=t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
 if(!m){const d=t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(d){const us=country==='US',a=Number(d[1]),b=Number(d[2]);if(a<=12&&b<=12&&!country)return '';m=[d[0],d[3],us&&b<=31&&a<=12?d[1]:b>12?d[1]:d[2],us&&b<=31&&a<=12?d[2]:b>12?d[2]:d[1]]}}
 if(!m){const d=t.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{4})$/)||t.match(/^([A-Za-z]{3,9})[\s-]+(\d{1,2})[,]?\s+(\d{4})$/);if(d){const day=/^\d/.test(d[1])?d[1]:d[2],mon=/^\d/.test(d[1])?d[2]:d[1];const month=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(mon.slice(0,3).toLowerCase())+1;if(month)m=[d[0],d[3],month,day]}}
 if(!m)return '';const v=[m[1],String(m[2]).padStart(2,'0'),String(m[3]).padStart(2,'0')].join('-');return Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v?v:'';
};
const geography=source=>{
 const countryRules=[['IN',/\b(?:India|GSTIN|[CIS]GST)\b|\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/i],['US',/\b(?:United States(?: of America)?|U\.?S\.?A\.?|New York|California)\b/i],['GB',/\b(?:United Kingdom|Great Britain|England|Scotland|Wales|Northern Ireland)\b/i],['AE',/\b(?:United Arab Emirates|UAE|Dubai|Abu Dhabi)\b/i],['CA',/\b(?:Canada|Ontario|Quebec|British Columbia|HST)\b/i],['AU',/\b(?:Australia|ABN|Australian Business Number)\b/i],['DE',/\b(?:Germany|Deutschland|USt-IdNr|MwSt)\b/i],['FR',/\b(?:France|SIRET)\b/i],['ES',/\b(?:Spain|España)\b/i],['IT',/\b(?:Italy|Italia|Partita IVA)\b/i],['SG',/\bSingapore\b/i],['JP',/\bJapan\b/i],['CH',/\b(?:Switzerland|Schweiz|Suisse)\b/i],['NZ',/\bNew Zealand\b/i],['ZA',/\bSouth Africa\b/i],['SA',/\bSaudi Arabia\b/i],['BR',/\b(?:Brazil|Brasil|CNPJ)\b/i],['MX',/\b(?:Mexico|México)\b/i]];
 const matches=countryRules.filter(([,rx])=>rx.test(source)).map(([c])=>c),country=matches.length===1?matches[0]:'UNKNOWN';
 const codes=[...new Set((source.match(/\b(?:INR|USD|EUR|GBP|CAD|AUD|NZD|SGD|HKD|JPY|AED|SAR|CHF|CNY|ZAR|MXN|BRL|SEK|NOK|DKK|PLN|KRW|THB|IDR|MYR|PHP|VND)\b/gi)||[]).map(x=>x.toUpperCase()))];
 const currency=codes.length>1?'UNKNOWN':codes[0]||(/₹|\bRs\./i.test(source)?'INR':/€/.test(source)?'EUR':/£/.test(source)?'GBP':/\$/.test(source)?({US:'USD',CA:'CAD',AU:'AUD',NZ:'NZD',SG:'SGD'}[country]||'DOLLAR_UNSPECIFIED'):/¥/.test(source)?({JP:'JPY',CN:'CNY'}[country]||'UNKNOWN'):country==='IN'&&/\bGSTIN\b/i.test(source)?'INR':'UNKNOWN');
 const taxRegime=country==='IN'?'GST':country==='US'||/sales tax/i.test(source)?'Sales tax':country==='CA'?'GST/HST':/\b(?:VAT|MwSt|TVA|IVA|USt)\b/i.test(source)||['GB','AE','DE','FR','ES','IT','SA'].includes(country)?'VAT':/\bGST\b/i.test(source)?'GST':'Other / unspecified';
 return {country,currency,taxRegime,ambiguousCountry:matches.length>1,ambiguousCurrency:codes.length>1,currencyInferred:!codes.length&&!/[₹€£$¥]/.test(source)&&currency==='INR'};
};
export const invoiceLabels={invoiceNumber:'Invoice number',vendorName:'Supplier name',vendorGstin:'Supplier GSTIN',buyerGstin:'Buyer GSTIN',poNumber:'Purchase order',invoiceDate:'Invoice date',dueDate:'Due date',bankLast4:'Bank account last four',subtotal:'Subtotal',cgst:'CGST',sgst:'SGST',igst:'IGST',total:'Grand total',lines:'Line items'};
export const fieldNames=Object.keys(invoiceLabels);
export function parseInvoiceDocument(raw, layout=raw){
 const text=String(raw).replace(/\u00a0/g,' ').replace(/[‐–—]/g,'-'),lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean), exact=parseText(text),region=geography(text).country;
 const find=(patterns)=>{for(const p of patterns){for(const line of lines){const m=line.match(new RegExp('^'+p+'\\s*(?:[:#|]\\s*|\\s+)(.+)$','i'));if(m&&tidy(m[1]))return tidy(m[1].split(/\s+\|\s+/)[0]);}}return ''};
 const num=(patterns)=>{for(const p of patterns)for(const line of lines){const m=line.match(new RegExp('^'+p+'\\s*(?:\\(?\\d+(?:\\.\\d+)?%\\)?\\s*)?[:| ]+(.+)$','i'));if(m){const parts=m[1].split(/\s{2,}|\s*\|\s*/);const v=number(parts.at(-1));if(v!==null)return v}}return null};
 const gst=(v)=>tidy(v).toUpperCase().replace(/\s/g,'').match(/\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]/)?.[0]||'';
 const fields={
 invoiceNumber:exact.invoiceNumber||find(['(?:tax )?invoice\\s*(?:no\\.?|number|#|id)','bill\\s*(?:no\\.?|number)','document no\\.?']),
 vendorName:exact.vendorName||find(['(?:supplier|seller|vendor)(?: name)?','issued by','bill from','from']),
 vendorGstin:gst(exact.vendorGstin||find(['(?:supplier|seller|vendor)\\s*(?:GSTIN|GST number|GST no\\.?)'])),
 buyerGstin:gst(exact.buyerGstin||find(['(?:buyer|customer|recipient|bill to)\\s*(?:GSTIN|GST number|GST no\\.?)'])),
 poNumber:exact.poNumber||find(['PO\\s*(?:no\\.?|number|#)','purchase order(?: no\\.?| number| #)?','order reference']),
 invoiceDate:formatDate(exact.invoiceDate||find(['(?:tax )?invoice date','bill date','date of issue','issued on','date']),region==='UNKNOWN'?'':region),
 dueDate:formatDate(exact.dueDate||find(['payment due date','due date','due on','pay by']),region==='UNKNOWN'?'':region),
 bankLast4:tidy(exact.bankLast4||find(['bank last\\s*4','account ending','bank account last four','(?:bank )?(?:a/c|account)(?: no\\.?| number)?'])).replace(/\D/g,'').match(/\d{4}$/)?.[0]||'',
 subtotal:exact.subtotal??num(['sub\\s*total','taxable (?:value|amount)','net amount','total before tax']),
 cgst:exact.cgst??num(['(?:total )?CGST','central GST']),
 sgst:exact.sgst??num(['(?:total )?SGST','state GST']),
 igst:exact.igst??num(['(?:total )?IGST','integrated GST']),
 total:exact.total??num(['grand total','invoice total','total amount(?: due)?','amount payable','amount due','total payable','total']),
 lines:lines.filter(l=>/^ITEM\s*:/i.test(l)).map(l=>{const [sku,q,p,t]=l.replace(/^ITEM\s*:\s*/i,'').split(/\s*\|\s*/);return {sku:tidy(sku),quantity:number(q),unitPrice:number(p),taxRate:number(t?.replace('%',''))}}).filter(l=>l.sku)
 };
 if(!fields.lines.length){
 let headers=null;
 const columns=s=>s.split(/\s*\|\s*|\t+|\s{2,}/).map(tidy);
 for(const line of lines){
 const c=columns(line);
 if(c.length>=3&&c.some(x=>/^(?:qty\.?|quantity|menge|quantité|cantidad|quantita)$/i.test(x))&&c.some(x=>/^(?:rate|unit price|unit rate|price|unit cost|einzelpreis|prix unitaire|precio unitario)$/i.test(x))){
 headers={sku:c.findIndex(x=>/^(?:sku|item(?: code)?|product code|description|part no)$/i.test(x)),quantity:c.findIndex(x=>/^(?:qty\.?|quantity|menge|quantité|cantidad|quantita)$/i.test(x)),price:c.findIndex(x=>/^(?:rate|unit price|unit rate|price|unit cost|einzelpreis|prix unitaire|precio unitario)$/i.test(x)),tax:c.findIndex(x=>/^(?:gst|gst rate|tax|tax rate|gst %|tax %)$/i.test(x))};continue;
 }
 if(!headers||/^(?:sub\s*total|total|cgst|sgst|igst|grand total|amount due)/i.test(line))continue;
 if(headers.sku<0||c.length<=Math.max(headers.sku,headers.quantity,headers.price))continue;
 const quantity=number(c[headers.quantity]),unitPrice=number(c[headers.price]),taxRate=headers.tax<0?null:number(c[headers.tax]?.replace('%',''));
 if(c[headers.sku]&&quantity!==null&&unitPrice!==null)fields.lines.push({sku:c[headers.sku],quantity,unitPrice,taxRate});
 if(fields.lines.length>=100)break;
 }
 }
 fields.lines=fields.lines.slice(0,100);
 const present=v=>v!==null&&v!==''&&(!Array.isArray(v)||v.length>0);
 const missing=fieldNames.filter(k=>!present(fields[k]));
 fields.confidence=Math.min(.89,Math.round((fieldNames.length-missing.length)/fieldNames.length*100)/100);
 const currency=/\b(?:USD|EUR|GBP|AUD|CAD|JPY)\b|[$€£]/i.test(text)?'non-INR or ambiguous':/₹|\bINR\b|\bRs\./i.test(text)?'INR':'not stated';
 const warnings=['Review extracted values against the original document. Unreadable or absent values remain blank.'];
 if(currency==='non-INR or ambiguous')warnings.push('Non-INR/ambiguous currency detected. FinFlow validation uses INR and Indian GST; do not confirm until currency is verified.');
 if(fields.lines.some(x=>x.taxRate===null))warnings.push('One or more line tax rates were not found.');
 const rich=structuredDocument(text,layout,fields);
 if(!fields.vendorName&&rich.document.supplierName)fields.vendorName=rich.document.supplierName;
 if(!fields.invoiceNumber&&rich.document.number)fields.invoiceNumber=rich.document.number;
 fields.invoiceDate=rich.document.issueDate||fields.invoiceDate;
 if(!fields.lines.length&&rich.document.lineItems.length)fields.lines=rich.document.lineItems.map(l=>({sku:l.sku||'',quantity:l.quantity,unitPrice:l.unitPrice,taxRate:l.taxRate}));
 // Recalculate field completeness after the layout-aware pass.
 const missingFields=fieldNames.filter(k=>!present(fields[k]));fields.confidence=Math.min(.89,Math.round((fieldNames.length-missingFields.length)/fieldNames.length*100)/100);
 const allWarnings=rich.postable?[...warnings,...rich.warnings]:['Verify printed details before exporting. This document is not eligible for the INR payable ledger.',...rich.warnings];
 return {invoice:fields,missing:missingFields,warnings:allWarnings,currency,document:rich.document,postable:rich.postable};
}

// Transactional details that are not part of the Indian GST payable ledger.
// Keep source currency and document type independent of the legacy invoice fields.
function structuredDocument(raw,layout,base){
 const source=String(raw),rows=String(layout||raw).split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(row=>({raw:row,cells:row.split(/\s*\|\s*|\t+|\s{2,}/).map(c=>c.trim()).filter(Boolean)}));
 const title=/^\s*(?:credit\s*(?:note|memo)|credit memorandum|gutschrift|avoir|nota de cr[eé]dito)\b/im.test(source)?'credit_note':/^\s*(?:debit\s*(?:note|memo)|nota de d[eé]bito)\b/im.test(source)?'debit_note':/^\s*pro\s*forma\b/im.test(source)?'proforma':base.invoiceNumber||/\b(?:invoice|rechnung|facture|factura|fattura|tax invoice|commercial invoice)\b/i.test(source)?'invoice':/^\s*(?:receipt|payment receipt)\b/im.test(source)?'receipt':'unknown';
 const {country,currency,taxRegime,ambiguousCountry,ambiguousCurrency,currencyInferred}=geography(source);
 const dateValue=s=>formatDate(s,country==='UNKNOWN'?'':country);
 const labels='(?:credit remaining|credits used|credit date|invoice date|due date|ref(?:erence)?\\s*#?|total|sub\\s*total|amount due|notes|terms(?: & conditions)?|tax(?: amount)?|invoice(?: no\\.?| number)?|credit note(?: no\\.?| number)?)';
 const value=(patterns)=>{
  for(const pat of patterns){const rx=new RegExp('^'+pat+'\\s*[:#]?\\s*$','i'),inline=new RegExp('^'+pat+'\\s*(?:[:#]\\s*|\\s+)(.+)$','i');
   for(let r=0;r<rows.length;r++){const {cells}=rows[r];for(let i=0;i<cells.length;i++){const c=cells[i];if(rx.test(c)){const next=cells[i+1]||rows[r+1]?.cells[0]||'';if(next&&!new RegExp('^'+labels+'\\s*[:#]?\\s*$','i').test(next))return tidy(next)}const m=c.match(inline);if(m&&tidy(m[1]))return tidy(m[1]);}}
  }return '';
 };
 const totals=(patterns)=>{
  for(const pat of patterns){const rx=new RegExp('^'+pat+'\\s*[:#]?\\s*$','i'),inline=new RegExp('^'+pat+'\\s*[:#]?\\s+(.+)$','i');for(let r=0;r<rows.length;r++){const cells=rows[r].cells;for(let j=0;j<cells.length;j++){const c=cells[j];const stripSign=s=>String(s??'').replace(/^\s*\(\s*-\s*\)\s*|^\s*-\s*/,'');if(rx.test(c)){const v=number(stripSign(cells[j+1]));if(v!==null)return v;if(cells.length===1){const next=number(stripSign(rows[r+1]?.cells[0]));if(next!==null)return next;}}const m=c.match(inline);if(m){const v=number(stripSign(m[1]));if(v!==null)return v;}}}}return null;
 };
 let docNumber=base.invoiceNumber;
 if(title==='credit_note'||title==='debit_note')docNumber=value(['(?:credit|debit)\\s*(?:note|memo)\\s*(?:no\\.?|number|#|id)'])||rows.slice(0,12).flatMap(r=>r.cells).find(c=>/^#\s*[A-Z0-9][A-Z0-9/-]{1,40}$/i.test(c))?.replace(/^#\s*/,'')||'';
 else if(!docNumber)docNumber=value(['(?:invoice|rechnung|facture|factura|fattura)\\s*(?:no\\.?|number|nr\\.?|n°|nº|#|id|nummer)'])||rows.slice(0,12).flatMap(r=>r.cells).find(c=>/^#\s*[A-Z0-9][A-Z0-9/-]{1,40}$/i.test(c))?.replace(/^#\s*/,'')||'';
 const printedDate=value(title==='credit_note'?['credit date','credit note date','date of issue','date']:title==='debit_note'?['debit date','debit note date','date of issue','date']:['invoice date','date of issue','rechnungsdatum','date de facture','fecha de factura','issued on','date']);
 const date=printedDate?dateValue(printedDate):base.invoiceDate;
 const printedDue=value(['payment due date','due date','due on','pay by','fälligkeitsdatum','échéance','fecha de vencimiento']);
 const billIdx=rows.findIndex(r=>r.cells.some(c=>/^(?:bill(?:ed)? to|customer|buyer|recipient)\s*:?$/i.test(c)));
 const tableIdx=rows.findIndex(r=>r.cells.some(c=>/^(?:qty\.?|quantity|menge|quantité|cantidad|quantita)$/i.test(c))&&r.cells.some(c=>/^(?:rate|unit price|unit rate|price|unit cost|einzelpreis|prix unitaire|precio unitario)$/i.test(c))&&r.cells.some(c=>/^(?:amount|line total|total|extended price|extended amount|betrag|montant|importe|tax|gst|tax rate|gst %)$/i.test(c)));
 const isMeta=c=>new RegExp('^(?:'+labels+'|(?:tax )?invoice|(?:credit|debit) note|credit memo|from|vendor|supplier|seller|bill to|ship to)\\b','i').test(c)||/^#\s*\w/.test(c)||number(c)!==null;
 const beforeBill=billIdx>=0?rows.slice(0,billIdx).map(r=>r.cells[0]).filter(c=>c&&!isMeta(c)&&!/^\d{4}-\d{2}-\d{2}$/.test(c)&&c.length>2):[];
 let supplier=base.vendorName||value(['(?:supplier|seller|vendor)(?: name)?','issued by','bill from','from']);
 if(!supplier&&beforeBill.length&&/\p{L}/u.test(beforeBill[0])&&!/^\d/.test(beforeBill[0]))supplier=beforeBill[0];
 const startSupplier=beforeBill.indexOf(supplier);
 const supplierAddress=startSupplier>=0?beforeBill.slice(startSupplier+1).filter(c=>!/^\S+@\S+/.test(c)).join('\n'):'';
 const afterBill=billIdx>=0?rows.slice(billIdx+1,tableIdx>billIdx?tableIdx:Math.min(rows.length,billIdx+7)).map(r=>r.cells[0]).filter(c=>c&&!isMeta(c)&&!/^\d{4}-\d{2}-\d{2}$/.test(c)):[];
 const customer=value(['(?:customer|buyer|recipient) name','bill to name'])||afterBill[0]||'';
 const customerAddress=afterBill.length?afterBill.slice(afterBill[0]===customer?1:0).join('\n'):'';
 const lineItems=[];
 if(tableIdx>=0){
  const c=rows[tableIdx].cells,findIndex=rx=>c.findIndex(x=>rx.test(x));
  const idx={hsnSac:findIndex(/^(?:hsn(?:\s*\/\s*sac)?|sac|hsn code|tariff code)$/i),unit:findIndex(/^(?:unit|uom|measure)$/i),discount:findIndex(/^(?:discount|disc\.?|rabatt|remise)$/i),name:findIndex(/^(?:item\s*(?:&|and)?\s*description|description|item|product|service|particulars|bezeichnung|désignation|concepto|artículo|sku|item code|product code|part no|item number|article no)$/i),sku:findIndex(/^(?:sku|item code|product code|part no|item number|article no)$/i),qty:findIndex(/^(?:qty\.?|quantity|menge|quantité|cantidad|quantita)$/i),rate:findIndex(/^(?:rate|unit price|unit rate|price|unit cost|einzelpreis|prix unitaire|precio unitario)$/i),amount:findIndex(/^(?:amount|line total|total|extended price|extended amount|betrag|montant|importe)$/i),tax:findIndex(/^(?:tax|gst|tax rate|gst rate|gst %|tax %)$/i)};
  for(let n=tableIdx+1;n<rows.length&&lineItems.length<100;n++){
   const row=rows[n],cells=row.cells;
   if(cells.some(x=>/^(?:sub\s*total|total(?: amount)?|grand total|amount due|credits used|credit remaining|taxable (?:amount|value)|CGST|SGST|IGST)\b/i.test(x)))break;
   const numericEnd=idx.amount>=0?idx.amount:Math.max(idx.qty,idx.rate);
   const quantity=number(cells[idx.qty]),rate=number(cells[idx.rate]),amount=idx.amount>=0?number(cells[idx.amount]):null;
   if(idx.name>=0&&cells.length>numericEnd&&cells[idx.name]&&quantity!==null&&rate!==null){
    lineItems.push({name:cells[idx.name],sku:idx.sku>=0?cells[idx.sku]:'',description:'',hsnSac:idx.hsnSac>=0?cells[idx.hsnSac]||'':'',unit:idx.unit>=0?cells[idx.unit]||'':'',discount:idx.discount>=0?number(cells[idx.discount]):null,quantity,unitPrice:rate,amount,taxRate:idx.tax>=0?number(cells[idx.tax]?.replace('%','')):null});
   }else if(lineItems.length&&cells.length===1&&/[A-Za-z]/.test(cells[0])&&!isMeta(cells[0])){
    const last=lineItems.at(-1);last.description=[last.description,cells[0]].filter(Boolean).join(' ');
   }
  }
 }
 if(!lineItems.length)for(const l of base.lines)lineItems.push({name:l.sku,sku:l.sku,description:'',hsnSac:'',unit:'',discount:null,quantity:l.quantity,unitPrice:l.unitPrice,amount:null,taxRate:l.taxRate});
 const taxes=[];
 for(const {cells} of rows){
  for(let j=0;j<cells.length;j++){
   const m=cells[j].match(/^(.{0,40}?(?:tax(?:\s*\d+)?|[CVIS]?GST|HST|PST|QST|VAT|MwSt|USt|TVA|IVA|sales tax|service tax))(?:\s*\(?\s*(\d+(?:[.,]\d+)?)\s*%\s*\)?)?\s*[:|]?\s*(.*)$/i);
   if(!m||/taxable|tax invoice|before tax|tax number/i.test(cells[j]))continue;
   const amount=number(m[3])??number(cells[j+1]);if(amount!==null&&!taxes.some(t=>t.name.toLowerCase()===tidy(m[1]).toLowerCase()&&t.amount===amount))taxes.push({name:tidy(m[1]),rate:m[2]?number(m[2]):null,amount});
  }
 }
 const subtotal=totals(['sub\\s*total','net amount','taxable (?:value|amount)','zwischensumme','nettobetrag','total ht','base imponible'])??base.subtotal;
 const total=totals(['grand total','invoice total','credit note total','total amount','total','gesamtbetrag','bruttobetrag','total ttc','importe total'])??base.total;
 const creditsUsed=totals(['credits? used','credits? applied','credit applied']);
 const creditRemaining=totals(['credit remaining','remaining credit','credit balance']);
 const getSection=pattern=>{const index=rows.findIndex(r=>r.cells.some(c=>pattern.test(c)));if(index<0)return '';const content=[];for(let i=index+1;i<rows.length;i++){const first=rows[i].cells[0];if(/^(?:terms(?:\s*&\s*conditions)?|notes|payment terms)\s*:?$/i.test(first))break;if(first&&!isMeta(first))content.push(first);if(content.join(' ').length>2500)break;}return content.join(' ')};
 const notes=getSection(/^notes\s*:?$/i),terms=getSection(/^terms(?:\s*&\s*conditions)?\s*:?$/i);
 const document={type:title,number:docNumber,country,currency,taxRegime,issueDate:date,dueDate:printedDue?dateValue(printedDue):base.dueDate,reference:value(['ref(?:erence)?\\s*#?','reference number','original invoice(?: no\\.?| number)?']),poNumber:base.poNumber,supplierName:supplier,supplierAddress,customerName:customer,customerAddress,
 supplierTaxId:base.vendorGstin||value(['(?:supplier|seller|vendor)\\s*(?:tax id|tax number|VAT(?: no\\.?| number)?|TRN|ABN|EIN|GSTIN)','VAT registration number','tax registration number','TRN','ABN','USt-IdNr\\.?','EIN','SIRET']),
 customerTaxId:base.buyerGstin||value(['(?:buyer|customer|recipient)\\s*(?:tax id|tax number|VAT(?: no\\.?| number)?|TRN|ABN|EIN|GSTIN)']),bankLast4:base.bankLast4,
 subtotal,taxes,total,discount:totals(['total discount','discount']),shipping:totals(['shipping(?: charges)?','freight','delivery charges']),amountPaid:totals(['amount paid','payments? received','paid amount']),amountDue:totals(['amount due','balance due','amount payable','total payable']),creditsUsed,creditRemaining,lineItems,notes,terms,paymentTerms:value(['payment terms','terms of payment']),customFields:[]};
 const warnings=[];
 if(ambiguousCountry)warnings.push('More than one country was detected; confirm the supplier jurisdiction.');
 if(ambiguousCurrency||currency==='UNKNOWN'||currency==='DOLLAR_UNSPECIFIED')warnings.push('Currency is ambiguous or absent. Select the printed ISO currency code.');
 if(currencyInferred)warnings.push('INR inferred from Indian GSTIN, not a printed currency; confirm before saving.');
 if(printedDate&&!date||printedDue&&!document.dueDate)warnings.push('A printed date could not be interpreted safely. Verify the date manually.');
 const equal=(a,b)=>Math.abs(a-b)<.011;
 if(subtotal!==null&&lineItems.length&&lineItems.every(l=>l.amount!==null)&&!equal(lineItems.reduce((s,l)=>s+l.amount,0),subtotal))warnings.push('Printed line amounts do not add up to subtotal; verify against the source.');
 if(total!==null&&subtotal!==null&&taxes.length&&!equal(subtotal-(document.discount??0)+(document.shipping??0)+taxes.reduce((s,t)=>s+t.amount,0),total))warnings.push('Subtotal plus detected taxes differs from total; verify discounts, fees, or missing taxes.');
 if(title==='credit_note'&&total!==null&&creditsUsed!==null&&creditRemaining!==null&&!equal(total-creditsUsed,creditRemaining))warnings.push('Credit total minus credits used differs from remaining credit.');
 return {document,postable:title==='invoice'&&currency==='INR'&&(country==='IN'||country==='UNKNOWN'),warnings};
}

// Bulk import deliberately treats spreadsheets as records, never as one OCR invoice.
export function parseCSVRows(text){
 const s=String(text).replace(/^\uFEFF/,''),rows=[];let row=[],cell='',quoted=false,closed=false;
 const add=()=>{row.push(cell);cell='';closed=false};
 const finish=()=>{add();if(row.some(x=>x.trim()))rows.push(row);row=[];if(rows.length>102)throw Error('Use at most 100 invoice rows per upload')};
 for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=c}
 else if(c===',' ){add()}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;finish()}
 else if(c==='"'&&!cell&&!closed){quoted=true}else{if(closed&&c.trim())throw Error('Invalid CSV quoting');cell+=c}
 if(cell.length>6000||row.length>100)throw Error('Spreadsheet cell or column limit exceeded')}
 if(quoted)throw Error('Invalid CSV: missing closing quote');if(row.length||cell)finish();return rows;
}
export function parseBulkRows(rows,{excel=false}={}){
 const key=v=>String(v??'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'');
 const aliases={number:['documentnumber','invoicenumber','invoiceno','invoice','number','creditnotenumber'],supplierName:['suppliername','supplier','vendorname','vendor','seller'],customerName:['customer','customername','buyer','client'],type:['documenttype','type'],country:['country','suppliercountry','suppliercountryjurisdiction','jurisdiction'],currency:['currency','currencyisocode','isocurrency'],issueDate:['issuedate','invoicedate','creditdate','date'],dueDate:['duedate','due'],subtotal:['subtotal','taxableamount','netamount'],total:['total','grandtotal','invoicetotal','amount','totalamount','amountinr'],poNumber:['purchaseorder','ponumber','po'],reference:['reference','referencenumber'],supplierTaxId:['suppliertaxid','suppliergstin','vendorgstin','vatnumber','trn','gstin'],customerTaxId:['customertaxid','buyergstin','customergstin'],bankLast4:['banklast4','bankaccountlastfour','banklastfour'],taxRegime:['taxregime'],amountPaid:['amountpaid'],amountDue:['amountdue','balancedue'],discount:['discount'],shipping:['shipping','shippingfreight','freight'],creditsUsed:['creditsused'],creditRemaining:['creditremaining'],paymentTerms:['paymentterms'],supplierAddress:['supplieraddress'],customerAddress:['customeraddress'],notes:['notes'],terms:['termsconditions','terms'],cgst:['cgst'],sgst:['sgst'],igst:['igst'],taxAmount:['tax','taxamount','vat','salestax','gst'],taxRate:['taxrate','taxratepercent','gstpercent','taxpercent'],item:['item','itemservice','description'],sku:['sku','skuitemcode','itemcode'],quantity:['qty','quantity'],unitPrice:['unitprice','rate'],lineAmount:['lineamount']};
 const resolve=v=>Object.keys(aliases).find(k=>aliases[k].includes(key(v)));
 const types={invoice:'invoice',taxinvoice:'invoice',commercialinvoice:'invoice',creditnote:'credit_note',creditmemo:'credit_note',debitnote:'debit_note',proforma:'proforma',proformainvoice:'proforma',receipt:'receipt',unknown:'unknown',unclassifieddocument:'unknown'};
 const countries={india:'IN',unitedstates:'US',usa:'US',us:'US',unitedkingdom:'GB',uk:'GB',germany:'DE',france:'FR',canada:'CA',australia:'AU',unitedarabemirates:'AE',uae:'AE',singapore:'SG',japan:'JP'};
 const currency=v=>String(v??'').trim().toUpperCase().replace(/^₹$/,'INR').replace(/^€$/,'EUR').replace(/^£$/,'GBP');
 const date=v=>{const t=String(v??'').trim();if(excel&&/^\d{5}(?:\.0+)?$/.test(t)){const n=Number(t);if(n>=61&&n<=100000)return new Date(Date.UTC(1899,11,30)+n*86400000).toISOString().slice(0,10)}return /^\d{4}-\d{2}-\d{2}$/.test(t)&&!isNaN(Date.parse(t))&&new Date(t).toISOString().slice(0,10)===t?t:''};
 const toDoc=(o,defaultType='invoice')=>{
   const d={type:types[key(o.type)]||(!o.type?defaultType:'unknown'),country:countries[key(o.country)]||String(o.country||'UNKNOWN').toUpperCase(),currency:currency(o.currency)||'UNKNOWN',lineItems:[],taxes:[],customFields:[]};
   for(const k of ['number','supplierName','customerName','supplierTaxId','customerTaxId','supplierAddress','customerAddress','poNumber','reference','bankLast4','paymentTerms','taxRegime','notes','terms'])d[k]=String(o[k]??'').trim();
   for(const k of ['issueDate','dueDate'])d[k]=date(o[k]);
   for(const k of ['subtotal','total','amountPaid','amountDue','discount','shipping','creditsUsed','creditRemaining'])d[k]=number(o[k]);
   for(const k of ['cgst','sgst','igst','taxAmount'])if(o[k]!==undefined&&String(o[k]).trim()!=='')d.taxes.push({name:k==='taxAmount'?'Tax':k.toUpperCase(),rate:k==='taxAmount'?number(String(o.taxRate??'').replace(/%$/g,'')):null,amount:number(o[k])});
   if(o.item||o.sku)d.lineItems.push({name:String(o.item||o.sku),sku:String(o.sku||''),quantity:number(o.quantity),unitPrice:number(o.unitPrice),amount:number(o.lineAmount),taxRate:number(String(o.taxRate??'').replace(/%$/g,''))});
   return d;
 };
 if(!rows.length)throw Error('Spreadsheet is empty');
 // Older FinFlow single-document field/value exports can be recovered without pretending that they are invoice rows.
 if(key(rows[0][0])==='field'&&key(rows[0][1])==='value'){
   const o={};let section='fields',headers=[],lines=[],taxes=[],custom=[];
   for(const row of rows.slice(1)){const k=key(row[0]);if(k==='itemservice'||k==='item'){section='lines';headers=row.map(key);continue}if(k==='tax'&&key(row[1])==='rate'){section='taxes';continue}if(k==='additionalfield'){section='custom';continue}
     if(section==='fields'){const f=resolve(row[0]);if(f)o[f]=row[1]}
     else if(section==='lines'){const m=Object.fromEntries(headers.map((h,i)=>[h,row[i]]));if(row[0])lines.push({name:String(row[0]),sku:String(m.skuitemcode||m.sku||''),description:String(m.description||''),hsnSac:String(m.hsnsac||''),unit:String(m.unitofmeasure||''),quantity:number(m.quantity),unitPrice:number(m.unitprice),discount:number(m.linediscount),amount:number(m.lineamount),taxRate:number(String(m.taxrate??'').replace(/%$/g,''))})}
     else if(section==='taxes'&&row[0])taxes.push({name:String(row[0]),rate:number(row[1]),amount:number(row[2])});
     else if(section==='custom'&&row[0])custom.push({name:String(row[0]),value:String(row[1]||'')});
   }
   const d=toDoc(o,'unknown');if(lines.length)d.lineItems=lines;if(taxes.length)d.taxes=taxes;d.customFields=custom;return {records:[{row:1,document:d}],warnings:['Imported a FinFlow single-document export. Review details before saving.']};
 }
 const h=rows[0].map(resolve);if(!h.includes('number')||!h.includes('supplierName')||!h.includes('total'))throw Error('Use the bulk template: Invoice number, Supplier, Total, Currency. Each row is one document.');
 const recognized=h.filter(Boolean);if(new Set(recognized).size!==recognized.length)throw Error('Duplicate spreadsheet columns. Keep only one column for each field.');
 if(rows.length<2||rows.length>101)throw Error('Include 1–100 invoice rows after the header.');
 const records=rows.slice(1).map((row,i)=>({row:i+2,document:toDoc(Object.fromEntries(h.flatMap((k,j)=>k?[[k,row[j]??'']]:[])))}));
 return {records,warnings:['Imported records are saved for review, never automatically approved. Missing dates must be entered as YYYY-MM-DD.']};
}
