import {parseText} from './core.js';
const tidy=s=>String(s??'').trim().replace(/^[:#|\s]+|[|\s]+$/g,'');
const number=s=>{const t=String(s??'').replace(/(?:INR|Rs\.?|₹|USD|EUR|GBP|\$|€|£|,)/gi,'').trim();return /^\d+(?:\.\d{1,6})?$/.test(t)?Number(t):null};
const formatDate=s=>{
 const t=tidy(s);let m=t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
 if(!m){const d=t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(d)m=[d[0],d[3],d[2],d[1]]}
 if(!m){const d=t.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{4})$/);if(d){const month=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(d[2].slice(0,3).toLowerCase())+1;if(month)m=[d[0],d[3],month,d[1]]}}
 if(!m)return '';const v=[m[1],String(m[2]).padStart(2,'0'),String(m[3]).padStart(2,'0')].join('-');return Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v?v:'';
};
export const invoiceLabels={invoiceNumber:'Invoice number',vendorName:'Supplier name',vendorGstin:'Supplier GSTIN',buyerGstin:'Buyer GSTIN',poNumber:'Purchase order',invoiceDate:'Invoice date',dueDate:'Due date',bankLast4:'Bank account last four',subtotal:'Subtotal',cgst:'CGST',sgst:'SGST',igst:'IGST',total:'Grand total',lines:'Line items'};
export const fieldNames=Object.keys(invoiceLabels);
export function parseInvoiceDocument(raw){
 const text=String(raw).replace(/\u00a0/g,' ').replace(/[‐–—]/g,'-'),lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean), exact=parseText(text);
 const find=(patterns)=>{for(const p of patterns){for(const line of lines){const m=line.match(new RegExp('^'+p+'\\s*(?:[:#|]\\s*|\\s+)(.+)$','i'));if(m&&tidy(m[1]))return tidy(m[1].split(/\s+\|\s+/)[0]);}}return ''};
 const num=(patterns)=>{for(const p of patterns)for(const line of lines){const m=line.match(new RegExp('^'+p+'\\s*(?:\\(?\\d+(?:\\.\\d+)?%\\)?\\s*)?[:| ]+(.+)$','i'));if(m){const parts=m[1].split(/\s{2,}|\s*\|\s*/);const v=number(parts.at(-1));if(v!==null)return v}}return null};
 const gst=(v)=>tidy(v).toUpperCase().replace(/\s/g,'').match(/\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]/)?.[0]||'';
 const fields={
 invoiceNumber:exact.invoiceNumber||find(['(?:tax )?invoice\\s*(?:no\\.?|number|#|id)','bill\\s*(?:no\\.?|number)','document no\\.?']),
 vendorName:exact.vendorName||find(['(?:supplier|seller|vendor)(?: name)?','issued by','bill from','from']),
 vendorGstin:gst(exact.vendorGstin||find(['(?:supplier|seller|vendor)\\s*(?:GSTIN|GST number|GST no\\.?)'])),
 buyerGstin:gst(exact.buyerGstin||find(['(?:buyer|customer|recipient|bill to)\\s*(?:GSTIN|GST number|GST no\\.?)'])),
 poNumber:exact.poNumber||find(['PO\\s*(?:no\\.?|number|#)','purchase order(?: no\\.?| number| #)?','order reference']),
 invoiceDate:formatDate(exact.invoiceDate||find(['(?:tax )?invoice date','bill date','date of issue','issued on','date'])),
 dueDate:formatDate(exact.dueDate||find(['payment due date','due date','due on','pay by'])),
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
 if(c.length>=3&&c.some(x=>/^(?:qty|quantity)$/i.test(x))&&c.some(x=>/^(?:rate|unit price|unit rate|price)$/i.test(x))){
 headers={sku:c.findIndex(x=>/^(?:sku|item(?: code)?|product code|description|part no)$/i.test(x)),quantity:c.findIndex(x=>/^(?:qty|quantity)$/i.test(x)),price:c.findIndex(x=>/^(?:rate|unit price|unit rate|price)$/i.test(x)),tax:c.findIndex(x=>/^(?:gst|gst rate|tax|tax rate|gst %|tax %)$/i.test(x))};continue;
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
 return {invoice:fields,missing,warnings,currency};
}
