// Private original-file metadata and byte validation shared by the local and hosted APIs.
const attachmentTypes={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',tif:'image/tiff',tiff:'image/tiff',bmp:'image/bmp',gif:'image/gif',avif:'image/avif',txt:'text/plain',csv:'text/csv',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
export const MAX_ORIGINAL_BYTES=3*1024*1024;
export function originalInput(input){
 if(!input||typeof input.name!=='string'||typeof input.data!=='string'||input.data.length>4*1024*1024+4)throw Error('Choose a supported original file up to 3 MB.');
 const name=input.name.replace(/[\u0000-\u001f\u007f/\\]/g,'_').trim().slice(0,240),ext=name.split('.').pop().toLowerCase(),mime=attachmentTypes[ext];
 if(!name||!mime)throw Error('Unsupported original file format.');
 let bytes;try{bytes=Uint8Array.from(atob(input.data),c=>c.charCodeAt(0))}catch{throw Error('Invalid original file.')}
 if(!bytes.length||bytes.length>MAX_ORIGINAL_BYTES)throw Error('Original file must be 1 byte to 3 MB.');
 const starts=(...a)=>a.every((v,i)=>bytes[i]===v),str=(a,b)=>String.fromCharCode(...bytes.slice(a,b));
 const valid={pdf:str(0,5)==='%PDF-',png:starts(137,80,78,71,13,10,26,10),jpg:starts(255,216,255),jpeg:starts(255,216,255),webp:str(0,4)==='RIFF'&&str(8,12)==='WEBP',tif:starts(73,73,42,0)||starts(77,77,0,42),tiff:starts(73,73,42,0)||starts(77,77,0,42),bmp:str(0,2)==='BM',gif:/^GIF8[79]a$/.test(str(0,6)),avif:str(4,8)==='ftyp'&&/avif|avis/.test(str(8,32)),txt:!bytes.includes(0),csv:!bytes.includes(0),docx:starts(80,75,3,4),xlsx:starts(80,75,3,4)};
 if(!valid[ext])throw Error('Original file contents do not match its extension.');
 return {name,mime,bytes};
}
export function originalMeta(file,key,now=new Date().toISOString()){
 return {key,name:file.name,mime:file.mime,size:file.bytes.length,uploadedAt:now};
}
export function attachmentRecord(s,kind,id){
 const r=(kind==='document'?(s.documents||[]):kind==='invoice'?(s.invoices||[]):[]).find(x=>x.id===id);
 if(!r)throw Error('Record not found.');
 return kind==='invoice'?(s.documents||[]).find(d=>d.invoiceId===id)||r:r;
}
export function fileTarget(s,path){
 const m=path.match(/^\/api\/(documents|invoices)\/(\d+)\/attach$/);
 if(!m)return null;return attachmentRecord(s,m[1]==='documents'?'document':'invoice',+m[2]);
}
export function fileDownloadTarget(s,path){
 const m=path.match(/^\/api\/files\/(document|invoice)\/(\d+)$/);
 if(!m)return null;return attachmentRecord(s,m[1],+m[2]);
}
