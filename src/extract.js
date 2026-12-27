import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const run=(cmd,args)=>execFileSync(cmd,args,{timeout:30000,maxBuffer:1e6,encoding:'utf8'}).trim();
export function extractDocument(buffer,mime){
 if(!Buffer.isBuffer(buffer)||buffer.length>5*1024*1024||!buffer.length)throw Error('Document must be 1 byte–5 MB');
 if(mime==='text/plain')return {text:buffer.toString('utf8'),method:'text'};
 const pdf=mime==='application/pdf'&&buffer.subarray(0,5).toString()==='%PDF-';
 const png=mime==='image/png'&&buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const jpg=mime==='image/jpeg'&&buffer[0]===255&&buffer[1]===216;
 if(!pdf&&!png&&!jpg)throw Error('Unsupported or invalid file signature');
 const dir=mkdtempSync(join(tmpdir(),'finflow-'));
 try{const path=join(dir,pdf?'doc.pdf':png?'doc.png':'doc.jpg');writeFileSync(path,buffer);
 if(pdf){const info=run('pdfinfo',[path]);const pages=Number(info.match(/^Pages:\s+(\d+)/m)?.[1]);if(pages!==1)throw Error('Demo supports single-page invoices only');const text=run('pdftotext',['-layout',path,'-']);if(text.length>40)return {text,method:'pdf-text'};const img=join(dir,'page');run('pdftoppm',['-f','1','-l','1','-r','200','-singlefile','-png',path,img]);return {text:run('tesseract',[img+'.png','stdout','--psm','6']),method:'pdf-ocr'}}
 return {text:run('tesseract',[path,'stdout','--psm','6']),method:'image-ocr'};
 }finally{rmSync(dir,{recursive:true,force:true})}
}
