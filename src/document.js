import { createRequire } from 'node:module';
import { dirname, join, sep } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import sharp from 'sharp';
import { createWorker, PSM } from 'tesseract.js';
import { unzipSync } from 'fflate';
import { XMLParser } from 'fast-xml-parser';
import { parseInvoiceDocument,parseCSVRows,parseBulkRows } from './invoice-parser.js';

const require=createRequire(import.meta.url);
export const MAX_DOCUMENT_BYTES=3*1024*1024;
export const MAX_PAGES=12;
const MAX_PIXELS=22_000_000, MAX_TEXT=80000;
const types={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',tif:'image/tiff',tiff:'image/tiff',bmp:'image/bmp',gif:'image/gif',avif:'image/avif',txt:'text/plain',csv:'text/csv',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
export const supportedExtensions=Object.keys(types);
function fail(s){throw new Error(s)}
function is(b,a){return b.subarray(0,a.length).equals(Buffer.from(a))}
function fileType(b,name){
 const ext=String(name||'').toLowerCase().split('.').pop();
 if(!types[ext])fail('Unsupported document. Use PDF, PNG, JPEG, WebP, TIFF, BMP, GIF, AVIF, TXT, CSV, DOCX or XLSX.');
 const m=types[ext];
 const valid={
 'application/pdf':b.subarray(0,5).toString()==='%PDF-',
 'image/png':is(b,[137,80,78,71,13,10,26,10]),
 'image/jpeg':is(b,[255,216,255]),
 'image/webp':b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP',
 'image/tiff':is(b,[73,73,42,0])||is(b,[77,77,0,42]),
 'image/bmp':b.subarray(0,2).toString()==='BM',
 'image/gif':/^GIF8[79]a$/.test(b.subarray(0,6).toString()),
 'image/avif':b.subarray(4,8).toString()==='ftyp'&&/avif|avis/.test(b.subarray(8,32).toString()),
 'text/plain':!b.includes(0),'text/csv':!b.includes(0),
 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':is(b,[80,75,3,4]),
 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':is(b,[80,75,3,4])
 };
 if(!valid[m])fail('File contents do not match the selected document format.');
 return {ext,mime:m}
}
export function decodeDocument(document){
 if(!document||typeof document.name!=='string'||document.name.length>240||typeof document.data!=='string'||document.data.length>Math.ceil(MAX_DOCUMENT_BYTES/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(document.data))fail('Invalid document or file exceeds 3 MB.');
 const buffer=Buffer.from(document.data,'base64');
 if(!buffer.length||buffer.length>MAX_DOCUMENT_BYTES||buffer.toString('base64')!==document.data)fail('Invalid document encoding or file exceeds 3 MB.');
 return {buffer,name:document.name};
}
const asArray=v=>v==null?[]:Array.isArray(v)?v:[v];
const xml=new XMLParser({ignoreAttributes:false,removeNSPrefix:true,parseTagValue:false,parseAttributeValue:false,processEntities:false});
function allText(n){if(n==null)return '';if(typeof n==='string'||typeof n==='number')return String(n);if(Array.isArray(n))return n.map(allText).join('');return Object.entries(n).filter(([k])=>!k.startsWith('@_')).map(([,v])=>allText(v)).join('')}
function officeText(buffer,ext){
 let total=0;
 const files=unzipSync(new Uint8Array(buffer),{filter:f=>{
  const wanted=ext==='docx'?f.name==='word/document.xml':/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(f.name);
  if(wanted){total+=f.originalSize;if(f.originalSize>5_000_000||total>10_000_000)fail('Office document expands beyond extraction safety limits.')}
  return wanted;
 }});
 const read=n=>{if(!files[n])return null;const text=Buffer.from(files[n]).toString('utf8');if(/<!DOCTYPE|<!ENTITY/i.test(text))fail('Unsafe XML in office document.');return xml.parse(text)};
 if(ext==='docx'){
  const d=read('word/document.xml')?.document?.body;if(!d)fail('Invalid DOCX document.');
  const paragraphs=asArray(d.p).map(p=>allText(p.r??p));
  const tableRows=asArray(d.tbl).flatMap(t=>asArray(t.tr).map(r=>asArray(r.tc).map(c=>asArray(c.p).map(p=>allText(p.r??p)).join(' ')).join(' | ')));
  return {pages:[paragraphs.concat(tableRows).join('\n')],method:'docx-text'};
 }
 const shared=asArray(read('xl/sharedStrings.xml')?.sst?.si).map(allText);
 const paths=Object.keys(files).filter(n=>/worksheets\//.test(n)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 if(!paths.length||paths.length>MAX_PAGES)fail('Spreadsheet must contain 1–12 readable sheets.');
 const sheets=paths.map(n=>asArray(read(n)?.worksheet?.sheetData?.row).map(r=>{
  const out=[];let col=0;
  for(const cell of asArray(r.c)){
   const addr=String(cell['@_r']||'').match(/^[A-Z]+/i)?.[0];if(addr){let idx=0;for(const c of addr.toUpperCase())idx=idx*26+c.charCodeAt(0)-64;col=idx-1;}
   if(col>=100)fail('Spreadsheet has more than 100 columns.');
   while(out.length<col)out.push('');
   const v=cell['@_t']==='s'?shared[Number(cell.v)]??'':cell['@_t']==='inlineStr'?allText(cell.is):cell.v??'';
   out[col++]=String(v);
  }return out;
 }).filter(r=>r.some(x=>x.trim())));
 return {pages:sheets.map(rows=>rows.map(r=>r.join(' | ')).join('\n')),method:'xlsx-text',sheets};
}
function pdfLines(items){
 const rows=[];
 for(const i of items){if(!i.str?.trim())continue;const y=i.transform[5],x=i.transform[4];let row=rows.find(r=>Math.abs(r.y-y)<3);if(!row){row={y,items:[]};rows.push(row)}row.items.push({x,end:x+i.width,text:i.str.trim()});}
 return rows.sort((a,b)=>b.y-a.y).map(row=>{const cells=row.items.sort((a,b)=>a.x-b.x);return cells.map((c,i)=>i===0?c.text:(c.x-cells[i-1].end>12?' | ':' ')+c.text).join('')}).join('\n')
}
export async function extractInvoiceDocument(buffer,name){
 if(!Buffer.isBuffer(buffer)||!buffer.length||buffer.length>MAX_DOCUMENT_BYTES)fail('Document must be 1 byte–3 MB.');
 const {ext,mime}=fileType(buffer,name);
 let worker,doc,task,pages=[],layouts=[],method;
 const ocr=async image=>{
  if(!worker){
   const langPath=join(dirname(require.resolve('@tesseract.js-data/eng/package.json')),'4.0.0_best_int');
   worker=await createWorker('eng',1,{langPath,cacheMethod:'none',gzip:true,workerPath:require.resolve('tesseract.js/src/worker-script/node/index.js'),corePath:dirname(require.resolve('tesseract.js-core/package.json'))});
   await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO,preserve_interword_spaces:'1'});
  }
  const {data}=await worker.recognize(image,{},{text:true,tsv:true});
  // Use OCR word bounding boxes to retain commercial invoice column structure.
  const blocks=new Map();
  for(const line of String(data.tsv||'').split('\n')){const p=line.split('\t');if(p[0]!=='5'||!p[11]?.trim())continue;const key=p.slice(1,5).join(':');if(!blocks.has(key))blocks.set(key,[]);blocks.get(key).push({x:Number(p[6]),y:Number(p[7]),w:Number(p[8]),h:Number(p[9]),text:p.slice(11).join('\t').trim()});}
  // OCR can return the table description and numeric columns as separate blocks.
  // Recover physical reading order by combining lines on approximately the same baseline.
  const median=values=>{const a=values.slice().sort((a,b)=>a-b);return a[Math.floor(a.length/2)]||20};
  const lines=[...blocks.values()].map(words=>({words,baseline:median(words.map(w=>w.y+w.h)),height:median(words.map(w=>w.h))})).sort((a,b)=>a.baseline-b.baseline);
  const rows=[];
  for(const line of lines){const candidate=rows.findLast(r=>Math.abs(r.baseline-line.baseline)<=Math.max(8,Math.min(r.height,line.height)*.6));if(candidate){candidate.words.push(...line.words);candidate.baseline=median(candidate.words.map(w=>w.y+w.h));}else rows.push({...line});}
  const layout=rows.map(({words})=>{words.sort((a,b)=>a.x-b.x);const height=median(words.map(w=>w.h));let out='';for(let i=0;i<words.length;i++){const w=words[i],prev=words[i-1];out+=(i===0?'':w.x-prev.x-prev.w>Math.max(18,height*1.5)?' | ':' ')+w.text;}return out}).join('\n');
  return {text:data.text.trim(),layout:layout||data.text.trim()};
 };
 try{
  if(ext==='pdf'){
   const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
   const pdfPath=dirname(require.resolve('pdfjs-dist/package.json'));
   task=getDocument({data:new Uint8Array(buffer),isEvalSupported:false,useSystemFonts:true,disableFontFace:true,maxImageSize:MAX_PIXELS,standardFontDataUrl:join(pdfPath,'standard_fonts')+sep,cMapUrl:join(pdfPath,'cmaps')+sep,cMapPacked:true,wasmUrl:join(pdfPath,'wasm')+sep,stopAtErrors:true});
   doc=await task.promise;
   if(doc.numPages<1||doc.numPages>MAX_PAGES)fail('PDF must contain 1–12 pages.');
   let scans=0;
   for(let n=1;n<=doc.numPages;n++){
    const page=await doc.getPage(n);const content=await page.getTextContent();let text=pdfLines(content.items);
    if(text.replace(/\W/g,'').length<55){
     const base=page.getViewport({scale:1}),scale=Math.min(2.4,Math.sqrt(MAX_PIXELS/(base.width*base.height)));
     const viewport=page.getViewport({scale}),canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
     await page.render({canvas,canvasContext:canvas.getContext('2d'),viewport,background:'#ffffff'}).promise;
     const scanned=await ocr(canvas.toBuffer('image/png'));text=scanned.text;layouts.push(scanned.layout);scans++;
    }
    pages.push(text);if(layouts.length<pages.length)layouts.push(text);page.cleanup();
   }
   method=scans===0?'pdf-text':scans===pages.length?'pdf-ocr':'pdf-mixed';
  }else if(mime.startsWith('image/')){
   if(ext==='bmp'){const width=buffer.readInt32LE(18),height=Math.abs(buffer.readInt32LE(22));if(width<1||height<1||width*height>MAX_PIXELS)fail('Image is too large.');const scanned=await ocr(buffer);pages=[scanned.text];layouts=[scanned.layout]}
   else{
    const meta=await sharp(buffer,{limitInputPixels:MAX_PIXELS,failOn:'error'}).metadata(),count=ext==='tif'||ext==='tiff'?meta.pages||1:1;
    if(count>MAX_PAGES)fail('Image has more than 12 pages.');
    for(let n=0;n<count;n++){
     let pipeline=sharp(buffer,{page:n,limitInputPixels:MAX_PIXELS,failOn:'error'}).rotate().flatten({background:'#ffffff'});
     // Screenshots and compact invoices need enlargement before OCR to preserve dots and hyphens.
     if(Math.min(meta.width||0,meta.pageHeight||meta.height||0)<1400)pipeline=pipeline.resize({width:2000,height:3200,fit:'inside'}).sharpen();
     else pipeline=pipeline.resize({width:2400,height:3200,fit:'inside',withoutEnlargement:true}).grayscale().normalise();
     const scanned=await ocr(await pipeline.png().toBuffer());pages.push(scanned.text);layouts.push(scanned.layout);
    }
   }
   method='image-ocr';
  }else if(ext==='docx'||ext==='xlsx')({pages,method}=officeText(buffer,ext));
  else{const t=new TextDecoder('utf-8',{fatal:true}).decode(buffer);pages=[t];method='text';}
  const text=pages.map((p,i)=>pages.length>1?'--- Page / sheet '+(i+1)+' ---\n'+p:p).join('\n\n').trim();
  if(!text||!/[\p{L}\p{N}]/u.test(text))fail('No readable text found. Upload a clearer, unlocked document.');
  if(text.length>MAX_TEXT)fail('Document contains too much text. Split it into smaller invoices.');
  const layoutText=(layouts.length===pages.length?layouts:pages).join('\n\n');
  const parsed=parseInvoiceDocument(text,layoutText);
  return {name:name.replace(/[\x00-\x1f]/g,''),method,pageCount:pages.length,text,...parsed,requiresHumanReview:true};
 }finally{if(task)await task.destroy().catch(()=>{});if(worker)await worker.terminate().catch(()=>{})}
}

export function extractBulkDocuments(buffer,name){
 if(!Buffer.isBuffer(buffer)||!buffer.length||buffer.length>MAX_DOCUMENT_BYTES)fail('Document must be 1 byte–3 MB.');
 const {ext}=fileType(buffer,name);if(!['csv','xlsx'].includes(ext))fail('Bulk import supports CSV and Excel .xlsx files.');
 if(ext==='csv')return parseBulkRows(parseCSVRows(new TextDecoder('utf-8',{fatal:true}).decode(buffer)));
 const {sheets}=officeText(buffer,'xlsx');const nonempty=sheets.filter(r=>r.length);
 if(nonempty.length!==1)fail('Use one non-empty worksheet per bulk import.');
 return parseBulkRows(nonempty[0],{excel:true});
}

// Exact stored spreadsheet values (cached values for formulas); bounded, non-executing preview.
export function previewSpreadsheet(buffer,name){
 if(!Buffer.isBuffer(buffer)||!buffer.length||buffer.length>MAX_DOCUMENT_BYTES)fail('Document must be 1 byte–3 MB.');
 const {ext}=fileType(buffer,name);if(!['csv','xlsx'].includes(ext))fail('Bulk import supports CSV and Excel .xlsx files.');
 const sheets=ext==='csv'?[parseCSVRows(new TextDecoder('utf-8',{fatal:true}).decode(buffer))]:officeText(buffer,'xlsx').sheets;
 return {sheets:sheets.map((rows,i)=>({name:'Sheet '+(i+1),rowCount:rows.length,rows:rows.slice(0,101).map(r=>r.slice(0,30).map(c=>String(c).slice(0,300))),truncated:rows.length>101||rows.some(r=>r.length>30||r.some(c=>String(c).length>300))}))};
}
