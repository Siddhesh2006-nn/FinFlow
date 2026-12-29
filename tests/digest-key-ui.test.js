import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync('public/app.js','utf8');
const fakeSecret='synthetic-test-value-not-a-real-credential';
function harness({clipboardBlocked=false}={}){
 const els=new Map(),copies=[],events={},pendingTimers=new Map();let counter=0;
 function make(){return {textContent:'',innerHTML:'',className:'',isConnected:true,value:'',disabled:false,attrs:{},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},addEventListener(type,fn){events[type]=fn}}}
 const dialog=make();dialog.open=false;dialog.showModal=()=>dialog.open=true;dialog.close=()=>{dialog.open=false;events.close?.()};els.set('#dialog',dialog);
 const body=make();let markup='';Object.defineProperty(body,'innerHTML',{get:()=>markup,set(v){
  markup=v;for(const id of ['digestSecretDisplay','digestToggle','digestCopyStatus','digestRecipient']){const old=els.get('#'+id);if(old)old.isConnected=false;els.delete('#'+id);if(v.includes('id="'+id+'"'))els.set('#'+id,make())}
  const toggle=els.get('#digestToggle');if(toggle)toggle.attrs['aria-pressed']='false';
 }});els.set('#dialogBody',body);
 for(const id of ['dialogTitle','toast','main','company'])els.set('#'+id,make());
 const ctx={window:{FinFlowAuth:{enabled:true,start(){}},addEventListener(type,fn){events[type]=fn}},document:{querySelector:k=>els.get(k)||null,addEventListener(type,fn){events[type]=fn},hidden:false},navigator:{clipboard:{writeText:async x=>{if(clipboardBlocked)throw Error('Denied');copies.push(x)}}},setTimeout:fn=>{const id=++counter;pendingTimers.set(id,fn);return id},clearTimeout:id=>pendingTimers.delete(id),console};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, 'window.digestTest={renderDigestConfig,copyDigestKey,toggleDigestKey,clearDigestSecret,close};})();'),ctx);
 return {api:ctx.window.digestTest,body,els,copies,events,ctx,pendingTimers};
}
test('issued report key never appears in generated HTML; copy action is available',async()=>{
 const h=harness();h.api.renderDigestConfig({connected:true,recipient:''},fakeSecret);
 assert.equal(h.body.innerHTML.includes(fakeSecret),false);assert.match(h.body.innerHTML,/Copy key/);assert.match(h.body.innerHTML,/Rotate key/);
 await h.api.copyDigestKey();assert.deepEqual(h.copies,[fakeSecret]);assert.doesNotMatch(h.els.get('#digestSecretDisplay').textContent,/synthetic/);assert.match(h.els.get('#digestCopyStatus').textContent,/Copied/);
});
test('reveal requires an explicit action, hides on blur, and clearing the dialog forgets the secret',async()=>{
 const h=harness();h.api.renderDigestConfig({connected:true,recipient:''},fakeSecret);
 h.api.toggleDigestKey();assert.equal(h.els.get('#digestSecretDisplay').textContent,fakeSecret);
 h.events.blur();assert.notEqual(h.els.get('#digestSecretDisplay').textContent,fakeSecret);
 h.api.close();await h.api.copyDigestKey();assert.deepEqual(h.copies,[]);
});
test('blocked clipboard does not falsely claim success or expose key',async()=>{
 const h=harness({clipboardBlocked:true});h.api.renderDigestConfig({connected:true,recipient:''},fakeSecret);
 await h.api.copyDigestKey();assert.deepEqual(h.copies,[]);assert.match(h.els.get('#digestCopyStatus').textContent,/blocked/);assert.equal(h.body.innerHTML.includes(fakeSecret),false);
});

test('owner digest instructions describe built-in Bearer Auth without a custom secret template',()=>{
 const h=harness();h.api.renderDigestConfig({connected:true,recipient:''},fakeSecret);
 assert.match(h.body.innerHTML,/Bearer Auth/);assert.match(h.body.innerHTML,/Bearer Token/);
 assert.doesNotMatch(h.body.innerHTML,/api_key/);
});
test('public workflow export uses SMTP and a placeholder sender, with TLS verification and disabled delivery',()=>{
 const workflow=JSON.parse(readFileSync('workflows/04-owner-digest.n8n.json','utf8'));
 const http=workflow.nodes.find(n=>n.type==='n8n-nodes-base.httpRequest');
 const smtp=workflow.nodes.find(n=>n.type==='n8n-nodes-base.emailSend');
 assert.equal(http.parameters.genericAuthType,'httpBearerAuth');
 assert.equal(smtp.parameters.fromEmail,'FinFlow AI <owner@example.com>');
 assert.equal(smtp.parameters.options.allowUnauthorizedCerts,false);assert.equal(smtp.disabled,true);
 assert.equal(workflow.active,false);assert.equal(workflow.settings.timezone,'Asia/Kolkata');
});
