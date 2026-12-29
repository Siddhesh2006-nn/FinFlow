import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const escscript=s=>s.replace(/<\/script/gi,'<\\/script');
const strip=s=>s.replace(/^import .*;\n/gm,'').replace(/\bexport (?=(function|const)\b)/g,'');
const adapter=`
window.realFetch=window.fetch.bind(window);
let demo;
try{demo=JSON.parse(localStorage.getItem('finflow-v2-sandbox'))}catch{}
if(!demo||!demo.bankRuns){demo=newWorkspace();seedDemo(demo)}
const persist=()=>{try{localStorage.setItem('finflow-v2-sandbox',JSON.stringify(demo))}catch{}};
persist();
window.fetch=async function(url,options={}){
 if(typeof url!=='string'||!url.startsWith('/api/'))return window.realFetch(url,options);
 try {const w=workspace(demo);let out;
 if(url==='/api/state')out={...w.read(),mode:'Offline synthetic sandbox'};
 else if(url==='/api/example')out=w.example();
 else if(url==='/api/extract'){const b=JSON.parse(options.body);if(b.mode==='preview'){if(!b.document?.name.toLowerCase().endsWith('.csv'))throw Error('Use hosted FinFlow for spreadsheet previews');const rows=parseCSVRows(new TextDecoder().decode(Uint8Array.from(atob(b.document.data),c=>c.charCodeAt(0))));out={sheets:[{name:'Sheet 1',rowCount:rows.length,rows:rows.slice(0,101).map(r=>r.slice(0,30)),truncated:rows.length>101}]}}else if(b.mode==='bulk'){if(!b.document?.name.toLowerCase().endsWith('.csv'))throw Error('Use hosted FinFlow for Excel imports');out=parseBulkRows(parseCSVRows(new TextDecoder().decode(Uint8Array.from(atob(b.document.data),c=>c.charCodeAt(0)))))}else {if(b.document&&!b.document.name.toLowerCase().endsWith('.txt'))throw Error('Use the hosted Node service for OCR');let text=b.document?new TextDecoder().decode(Uint8Array.from(atob(b.document.data),c=>c.charCodeAt(0))):b.text;if(typeof text!=='string'||!text.trim())throw Error('Invoice text required');out={name:b.document?.name||'Pasted invoice text',method:'text',pageCount:1,text,...parseInvoiceDocument(text),requiresHumanReview:true}}}
 else if(options.method==='POST'){const clone=structuredClone(demo);out=workspace(clone).command(url,JSON.parse(options.body));demo=clone;persist()}
 else throw Error('Unknown endpoint');
 return {ok:true,json:async()=>structuredClone(out)}
 }catch(e){return {ok:false,json:async()=>({error:e.message})}}
};
`;
const config='null';
const js=['window.FINFLOW_CLOUD='+config+';',strip(read('src/core.js')),strip(read('src/invoice-parser.js')),strip(read('fixtures/data.js')),strip(read('src/attachments.js')),strip(read('src/report.js')),strip(read('src/workspace.js')),adapter,read('public/auth.js'),read('public/app.js')].join('\n');
const html=read('public/index.html').replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+read('public/style.css')+'</style>').replace('<script src="/auth.js"></script>','').replace('<script src="/app.js"></script>',()=>'<script>'+escscript(js)+'</script>');
writeFileSync('dashboard-preview.html',html);
