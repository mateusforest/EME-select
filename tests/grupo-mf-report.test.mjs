import test from 'node:test';
import assert from 'node:assert/strict';
import {buildMetrics,handleReport,createSupabaseReader,authorized,configuredKey,reportPath} from '../server/grupo-mf-report.mjs';
import portal from '../api/portal.js';

const KEY='k'.repeat(40);
const NOW=new Date('2026-12-02T15:00:00Z'); // 12h em São Paulo
const PERSONAL=['Maria Souza','maria@exemplo.com','5551999998888','Rua das Flores','11111111-1111-4111-8111-111111111111'];

// Banco falso: devolve linhas com dados pessoais misturados para provar que nada vaza.
function fakeDb({missing=[],failOn=null,finance=true}={}){
 const calls=[];
 const guard=table=>{if(failOn===table)throw Object.assign(new Error('falha simulada'),{status:502});return !missing.includes(table);};
 return {calls,
  async count(table,query){calls.push(['count',table,query]);if(!guard(table))return null;
   if(table==='eme_leads')return query.includes('created_at=gte.')?7:42;
   if(table==='eme_cases')return 5;
   if(table==='eme_ai_runs')return 13;
   if(table==='eme_switch_requests')return 3;
   return 0;},
  async rows(table,query){calls.push(['rows',table,query]);if(!guard(table))return null;
   if(table==='eme_cases'&&query.includes('data->>kind=eq.site_analytics'))return [{visits:10,pageViews:30},{visits:5,pageViews:12}];
   if(table==='eme_cases')return [
    {price:850000,access:{visibility:'public'},archived:null,owner:PERSONAL[0]},
    {price:1250000.5,access:null,archived:false},
    {price:null,access:{visibility:'public'}},
    {price:99,access:{visibility:'reserved',allowed:[PERSONAL[4]]}},
    {price:500000,access:{visibility:'public'},archived:true},
   ];
   if(table==='eme_finance_state')return finance?[{entries:[
    {category:'sale_fee',recognition:'recognized',status:'settled',amountCents:1000000,competenceDate:'2026-11-10',description:PERSONAL[0]},
    {category:'rental_fee',recognition:'recognized',status:'open',amountCents:200000,competenceDate:'2026-12-01'},
    {category:'rental_fee',recognition:'recognized',status:'open',amountCents:777,competenceDate:'2026-12-20'},
    {category:'sale_fee',recognition:'forecast',status:'open',amountCents:500000,competenceDate:'2026-12-01'},
    {category:'sale_fee',recognition:'recognized',status:'cancelled',amountCents:900000,competenceDate:'2026-12-01'},
    {category:'third_party_in',recognition:'recognized',status:'settled',amountCents:300000,competenceDate:'2026-12-01'},
    {category:'marketing',recognition:'recognized',status:'settled',amountCents:40000,competenceDate:'2026-12-01'},
   ],adjustments:[
    {group:'revenue',status:'active',amountCents:-50000,competenceDate:'2026-12-01',reason:PERSONAL[3]},
    {group:'revenue',status:'cancelled',amountCents:999999,competenceDate:'2026-12-01'},
    {group:'opex',status:'active',amountCents:1234,competenceDate:'2026-12-01'},
   ]}]:[];
   return [];}};
}
function fakeRes(){const headers={};return {headers,statusCode:0,body:'',setHeader(k,v){headers[k.toLowerCase()]=v;},end(v){this.body=String(v??'');}};}
const call=async(opts,{method='GET',auth='Bearer '+KEY}={})=>{const res=fakeRes();await handleReport({method,headers:auth?{authorization:auth}:{}},res,opts);return res;};

test('relatório Grupo MF: rota fechada sem chave (ou chave curta) não toca no banco',async()=>{
 for(const env of [{},{GRUPO_MF_REPORT_KEY:''},{GRUPO_MF_REPORT_KEY:'x'.repeat(31)}]){
  let touched=false;
  const res=await call({env,reader:()=>{touched=true;return fakeDb();}});
  assert.equal(res.statusCode,503);assert.equal(res.headers['cache-control'],'no-store');assert.equal(touched,false);
 }
 assert.equal(configuredKey({GRUPO_MF_REPORT_KEY:'x'.repeat(32)}),'x'.repeat(32));
});

test('relatório Grupo MF: sem bearer ou com bearer errado responde 401 sem ler dados',async()=>{
 for(const auth of [null,'Bearer','Basic '+KEY,'Bearer '+KEY+'x','Bearer '+'k'.repeat(39)+'j','bearer  '+KEY.slice(1)]){
  let touched=false;
  const res=await call({env:{GRUPO_MF_REPORT_KEY:KEY},reader:()=>{touched=true;return fakeDb();}},{auth});
  assert.equal(res.statusCode,401);assert.equal(res.headers['cache-control'],'no-store');assert.equal(touched,false);
 }
 assert.equal(authorized('Bearer '+KEY,KEY),true);
 let touched=false;
 const res=await call({env:{GRUPO_MF_REPORT_KEY:KEY},reader:()=>{touched=true;return fakeDb();}},{method:'POST'});
 assert.equal(res.statusCode,405);assert.equal(res.headers.allow,'GET');assert.equal(touched,false);
});

test('relatório Grupo MF: 200 com formato exato, apenas inteiros e sem dados pessoais',async()=>{
 const res=await call({env:{GRUPO_MF_REPORT_KEY:KEY},reader:()=>fakeDb(),now:()=>NOW});
 assert.equal(res.statusCode,200);assert.equal(res.headers['cache-control'],'no-store');
 assert.ok(Buffer.byteLength(res.body)<=12*1024);
 const body=JSON.parse(res.body);
 assert.deepEqual(Object.keys(body),['version','source','capturedAt','metrics']);
 assert.equal(body.version,1);assert.equal(body.source,'EME Select · API');assert.equal(body.capturedAt,NOW.toISOString());
 assert.deepEqual(body.metrics,{
  leads:42,leads30d:7,visits30d:15,pageViews30d:42,
  publishedPricedListings:2,publishedListingMinPriceCents:85000000,publishedListingMaxPriceCents:125000050,
  financeEntries:6,
  // 1.000.000 (nov) + 200.000 (dez) - 50.000 (ajuste) ; o lançamento de 20/12 ainda não tem competência
  recognizedRevenueCents:1150000,recognizedRevenueMonthCents:150000,
  accounts:5,aiRuns:13,switchRequests:3,
 });
 for(const value of Object.values(body.metrics))assert.ok(Number.isSafeInteger(value)&&value>=0);
 for(const secret of PERSONAL)assert.ok(!res.body.includes(secret));
});

test('relatório Grupo MF: a janela de 30 dias e o filtro de anúncios seguem o portal',async()=>{
 const db=fakeDb();await buildMetrics(db,NOW);
 assert.ok(db.calls.some(([,t,q])=>t==='eme_leads'&&q.includes('created_at=gte.'+encodeURIComponent('2026-11-03T00:00:00-03:00'))));
 assert.ok(db.calls.some(([,t,q])=>t==='eme_cases'&&q.includes('data->>day=gte.2026-11-03&data->>day=lte.2026-12-02')));
 assert.ok(db.calls.some(([,t,q])=>t==='eme_cases'&&q.includes('data->>published=not.is.null')&&q.includes('data->>deletedAt=is.null')));
});

test('relatório Grupo MF: tabela ausente omite apenas as métricas dela',async()=>{
 const metrics=await buildMetrics(fakeDb({missing:['eme_finance_state','eme_switch_requests','eme_ai_runs']}),NOW);
 for(const key of ['financeEntries','recognizedRevenueCents','recognizedRevenueMonthCents','switchRequests','aiRuns'])assert.equal(key in metrics,false);
 assert.equal(metrics.leads,42);assert.equal(metrics.visits30d,15);
 const inactive=await buildMetrics(fakeDb({finance:false}),NOW);
 assert.equal('financeEntries' in inactive,false);assert.equal(inactive.leads,42);
 const res=await call({env:{GRUPO_MF_REPORT_KEY:KEY},reader:()=>fakeDb({missing:['eme_leads','eme_cases','eme_ai_runs','eme_switch_requests','eme_finance_state']}),now:()=>NOW});
 assert.equal(res.statusCode,503);assert.ok(!res.body.includes('"metrics"'));
});

test('relatório Grupo MF: outras falhas viram 5xx, nunca zeros',async()=>{
 const res=await call({env:{GRUPO_MF_REPORT_KEY:KEY},reader:()=>fakeDb({failOn:'eme_leads'}),now:()=>NOW});
 assert.equal(res.statusCode,502);assert.ok(!res.body.includes('metrics'));
 const thrown=await call({env:{GRUPO_MF_REPORT_KEY:KEY},reader:()=>{throw new Error('sem configuração');},now:()=>NOW});
 assert.equal(thrown.statusCode,500);
 const bad={...fakeDb(),async count(){return -1;}};
 assert.equal((await call({env:{GRUPO_MF_REPORT_KEY:KEY},reader:()=>bad,now:()=>NOW})).statusCode,502);
});

test('leitor Supabase: contagem pelo Content-Range, tabela ausente vira null, demais erros propagam',async()=>{
 const seen=[];
 const fetcher=async(url,init)=>{seen.push([url,init]);
  if(url.includes('/eme_missing'))return new Response(JSON.stringify({code:'PGRST205',message:'x'}),{status:404});
  if(url.includes('/eme_broken'))return new Response(JSON.stringify({code:'42501',message:'x'}),{status:403});
  if(url.includes('/eme_leads'))return new Response('[]',{status:200,headers:{'Content-Range':'*/42'}});
  return new Response('[{"visits":1}]',{status:200});};
 const db=createSupabaseReader({SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'eyJservico'},fetcher);
 assert.equal(await db.count('eme_leads','select=id'),42);
 assert.equal(seen[0][0],'https://db.test/rest/v1/eme_leads?select=id&limit=0');
 assert.equal(seen[0][1].method,'GET');assert.equal(seen[0][1].headers.Prefer,'count=exact');assert.equal(seen[0][1].headers.Authorization,'Bearer eyJservico');
 assert.equal(await db.count('eme_missing','select=id'),null);
 assert.equal(await db.rows('eme_missing','select=id'),null);
 await assert.rejects(db.count('eme_broken','select=id'),e=>e.status===502);
 assert.deepEqual(await db.rows('eme_cases','select=x'),[{visits:1}]);
 assert.throws(()=>createSupabaseReader({},fetcher),e=>e.status===503);
});

test('api/portal.js encaminha a rota antes do portal e mantém fechada sem chave',async()=>{
 const previous=process.env.GRUPO_MF_REPORT_KEY;delete process.env.GRUPO_MF_REPORT_KEY;
 try{
  const res=fakeRes();await portal({method:'GET',url:'/api/portal?route='+reportPath.slice(5),headers:{authorization:'Bearer '+KEY}},res);
  assert.equal(res.statusCode,503);assert.equal(res.headers['cache-control'],'no-store');assert.match(res.body,/Relatório indisponível/);
 }finally{if(previous!==undefined)process.env.GRUPO_MF_REPORT_KEY=previous;}
});

test('soma todos os grupos de sessões de cada dia, como o relatório de 30 dias do portal',async()=>{
 const {buildMetrics}=await import('../server/grupo-mf-report.mjs');
 const shards=Array.from({length:48},(_,i)=>({visits:i%3,pageViews:i%5}));
 const db={count:async()=>0,rows:async(table,query)=>query.includes('site_analytics')?shards:[],one:async()=>null};
 const metrics=await buildMetrics(db,new Date('2026-12-02T12:00:00Z')).catch(e=>({erro:e.message}));
 assert.equal(metrics.visits30d,shards.reduce((s,r)=>s+r.visits,0));
 assert.equal(metrics.pageViews30d,shards.reduce((s,r)=>s+r.pageViews,0));
});

