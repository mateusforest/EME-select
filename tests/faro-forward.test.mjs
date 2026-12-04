import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {leadInput} from '../shared/leads.mjs';
import {createFaroForward,faroBatch,faroDefaultUrl} from '../server/faro-forward.mjs';
import {createLeads} from '../server/leads.mjs';

const token='t'.repeat(48);
const owner=()=>leadInput({requestId:randomUUID(),name:'Pessoa de teste',phone:'(54) 99999-0000',message:'Casa de 3 dormitórios.',interest:'Proprietário · Vender · Casa em Vacaria',consent:true,source:{page:'/#/proprietarios'}});

test('Faro batch carries the site contact with its origin and no extra fields',()=>{
 const input=owner(),batch=faroBatch(input);
 assert.equal(batch.company,'EME Select');assert.equal(batch.leads.length,1);
 const [lead]=batch.leads;
 assert.deepEqual(Object.keys(lead).sort(),['contact','name','origin','signal']);
 assert.equal(lead.contact,'+5554999990000');assert.match(lead.origin,/^Site EME Select · Proprietário · \/#\/proprietarios$/);
 assert.match(lead.signal,/Autorizou contato pelo site\. Protocolo [0-9A-F]{8}\./);
});

test('Faro forwarding stays off without a valid token or https address',()=>{
 assert.equal(createFaroForward({}),null);
 assert.equal(createFaroForward({MF_FARO_INTAKE_TOKEN:'curto'}),null);
 assert.equal(createFaroForward({MF_FARO_INTAKE_TOKEN:token,MF_FARO_INTAKE_URL:'http://inseguro.test'}),null);
});

test('Faro forwarding posts with Bearer and never throws',async()=>{
 const calls=[];const ok=createFaroForward({MF_FARO_INTAKE_TOKEN:token},async(url,init)=>{calls.push({url,init});return {ok:true,status:201};});
 assert.equal(await ok(owner()),true);
 assert.equal(calls[0].url,faroDefaultUrl);assert.equal(calls[0].init.headers.Authorization,'Bearer '+token);assert.equal(JSON.parse(calls[0].init.body).company,'EME Select');
 const errors=console.error;console.error=()=>{};
 try{
  assert.equal(await createFaroForward({MF_FARO_INTAKE_TOKEN:token},async()=>({ok:false,status:503}))(owner()),false);
  assert.equal(await createFaroForward({MF_FARO_INTAKE_TOKEN:token},async()=>{throw new Error('rede');})(owner()),false);
 }finally{console.error=errors;}
});

test('a lead is saved before the Faro copy and survives a Faro failure',async()=>{
 const order=[];let sent;
 const leads=createLeads({store:{receive:async()=>{order.push('portal');}},rate:async()=>{},ai:null,forward:async()=>{order.push('faro');throw new Error('falhou');}});
 const body={requestId:randomUUID(),name:'Pessoa de teste',phone:'54999990000',message:'',interest:'Imóvel: Casa',consent:true,source:{page:'/'}};
 assert.equal(await leads.publicHandle('/api/public/leads',{method:'POST',headers:{}},body,(status,value)=>{sent={status,value};}),true);
 assert.deepEqual(order,['portal','faro']);assert.equal(sent.status,201);assert.equal(sent.value.received,true);
});
