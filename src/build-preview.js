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
 else if(options.method==='POST'){const clone=structuredClone(demo);out=workspace(clone).command(url,JSON.parse(options.body));demo=clone;persist()}
 else throw Error('Unknown endpoint');
 return {ok:true,json:async()=>structuredClone(out)}
 }catch(e){return {ok:false,json:async()=>({error:e.message})}}
};
`;
const config='null';
const js=['window.FINFLOW_CLOUD='+config+';',strip(read('src/core.js')),strip(read('fixtures/data.js')),strip(read('src/workspace.js')),adapter,read('public/auth.js'),read('public/app.js')].join('\n');
const html=read('public/index.html').replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+read('public/style.css')+'</style>').replace('<script src="/auth.js"></script>','').replace('<script src="/app.js"></script>',()=>'<script>'+escscript(js)+'</script>');
writeFileSync('dashboard-preview.html',html);
