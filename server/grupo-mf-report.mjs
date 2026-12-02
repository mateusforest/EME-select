// Relatório agregado para o painel da holding Grupo MF.
// Somente leitura, somente números inteiros agregados: nenhum nome, e-mail,
// telefone, endereço, identificador ou texto livre sai deste módulo.
import {timingSafeEqual} from 'node:crypto';
import {FINANCE_CATEGORIES} from '../shared/finance.mjs';
import {propertyRecordsQuery} from '../shared/portal-content.mjs';
import {publicAccess} from './select-access.mjs';

export const reportPath='/api/grupo-mf/relatorio';
export const reportSource='EME Select · API';
const MIN_KEY_LENGTH=32;
const MAX_BODY_BYTES=12*1024;
const PAGE=500;
const MAX_LISTING_PAGES=20; // até 10.000 anúncios publicados; acima disso falha em vez de truncar
const DAY_MS=86400000;
const revenueCategories=new Set(FINANCE_CATEGORIES.filter(item=>item.dreGroup==='revenue').map(item=>item.id));

const reportError=(status,message)=>Object.assign(new Error(message),{status});
// Dia civil de São Paulo, igual ao usado pela medição do site (server/analytics.mjs).
export const saoPauloDay=date=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const count=value=>{if(!Number.isSafeInteger(value)||value<0)throw reportError(502,'Contagem inválida retornada pelo banco.');return value;};
const add=(total,value)=>{const next=total+value;if(!Number.isSafeInteger(next))throw reportError(502,'Soma fora do intervalo seguro.');return next;};

/** A chave só vale quando configurada com pelo menos 32 caracteres; caso contrário a rota fica fechada. */
export function configuredKey(env){const key=typeof env?.GRUPO_MF_REPORT_KEY==='string'?env.GRUPO_MF_REPORT_KEY:'';return key.length>=MIN_KEY_LENGTH?key:null;}

export function authorized(header,key){
 const match=/^Bearer[ ]+(\S+)$/.exec(typeof header==='string'?header.trim():'');
 if(!match)return false;
 const given=Buffer.from(match[1]),expected=Buffer.from(key);
 return given.length===expected.length&&timingSafeEqual(given,expected);
}

/**
 * Calcula as métricas a partir de um acesso de leitura ao banco.
 * db.count(tabela, filtros) -> inteiro, ou null quando a tabela não existe.
 * db.rows(tabela, filtros)  -> lista, ou null quando a tabela não existe.
 * Qualquer outra falha é propagada: nunca se inventam zeros.
 */
export async function buildMetrics(db,now=new Date()){
 const today=saoPauloDay(now);
 const month=today.slice(0,7);
 // Janela de 30 dias civis de São Paulo, a mesma do relatório "30 dias" do portal.
 const from=saoPauloDay(new Date(now.getTime()-29*DAY_MS));
 const metrics={};
 const put=(key,value)=>{if(value!==null&&value!==undefined)metrics[key]=count(value);};

 const [leads,leads30d,accounts,aiRuns,switchRequests]=await Promise.all([
  db.count('eme_leads','select=id'),
  db.count('eme_leads','select=id&created_at=gte.'+encodeURIComponent(from+'T00:00:00-03:00')),
  db.count('eme_cases','select=id&data->>kind=eq.select_account'),
  db.count('eme_ai_runs','select=id'),
  db.count('eme_switch_requests','select=id'),
 ]);
 put('leads',leads);put('leads30d',leads30d);

 const days=await db.rows('eme_cases','select=visits:data->visits,pageViews:data->pageViews&data->>kind=eq.site_analytics&data->>day=gte.'+from+'&data->>day=lte.'+today+'&order=id&limit=497');
 if(days){
  // O portal grava até 16 registros por dia (um por grupo de sessões) e o relatório de 30 dias soma todos.
  // Acima de 16 × 31 registros a leitura estaria cortada: melhor recusar do que somar a menos.
  if(days.length>496)throw reportError(502,'Medição diária acima do limite de leitura.');
  let visits=0,pageViews=0;
  for(const day of days){visits=add(visits,count(day.visits));pageViews=add(pageViews,count(day.pageViews));}
  put('visits30d',visits);put('pageViews30d',pageViews);
 }

 const listings=await publishedListings(db,now);
 if(listings){
  const prices=listings.map(row=>row.price).filter(price=>typeof price==='number'&&Number.isFinite(price)&&price>0).map(price=>count(Math.round(price*100)));
  put('publishedPricedListings',prices.length);
  if(prices.length){put('publishedListingMinPriceCents',Math.min(...prices));put('publishedListingMaxPriceCents',Math.max(...prices));}
 }

 const finance=await db.rows('eme_finance_state','select=entries:data->entries,adjustments:data->adjustments&id=eq.company&limit=1');
 // Tabela ausente ou central financeira ainda não ativada: as métricas financeiras são omitidas.
 if(finance?.length){
  const {entries,adjustments}=finance[0];
  if(!Array.isArray(entries)||!Array.isArray(adjustments))throw reportError(502,'Formato inesperado da central financeira.');
  const active=entries.filter(entry=>entry&&entry.status!=='cancelled');
  put('financeEntries',active.length);
  // Mesma regra do acumulado da DRE do portal (shared/finance.mjs): lançamentos
  // reconhecidos de categorias de receita, mais ajustes manuais ativos da linha
  // "revenue", com competência até hoje. Lançamentos previstos ficam de fora.
  let total=0,monthTotal=0;
  const include=(amount,competence)=>{
   if(!Number.isSafeInteger(amount)||typeof competence!=='string')throw reportError(502,'Lançamento financeiro inválido.');
   if(competence>today)return;
   total=add(total,amount);
   if(competence.slice(0,7)===month)monthTotal=add(monthTotal,amount);
  };
  for(const entry of active)if(entry.recognition==='recognized'&&revenueCategories.has(entry.category))include(entry.amountCents,entry.competenceDate);
  for(const adjustment of adjustments)if(adjustment&&adjustment.status==='active'&&adjustment.group==='revenue')include(adjustment.amountCents,adjustment.competenceDate);
  // Ajustes negativos podem levar o total abaixo de zero; o contrato só aceita
  // inteiros não negativos, então nesse caso a métrica é omitida.
  if(total>=0)put('recognizedRevenueCents',total);
  if(monthTotal>=0)put('recognizedRevenueMonthCents',monthTotal);
 }

 put('accounts',accounts);put('aiRuns',aiRuns);put('switchRequests',switchRequests);
 return metrics;
}

// Anúncios publicados e visíveis ao público (mesmo critério do catálogo do site).
async function publishedListings(db,now){
 const output=[];
 for(let page=0;page<MAX_LISTING_PAGES;page++){
  const rows=await db.rows('eme_cases','select=price:data->published->price,access:data->access,archived:data->archived&data->>published=not.is.null'+propertyRecordsQuery+'&order=id&limit='+PAGE+'&offset='+page*PAGE);
  if(!rows)return null;
  output.push(...rows.filter(row=>publicAccess({data:{access:row.access,archived:row.archived}},now.getTime())));
  if(rows.length<PAGE)return output;
 }
 throw reportError(502,'Quantidade de anúncios acima do limite do relatório.');
}

export function reportBody(metrics,now=new Date()){
 const body=JSON.stringify({version:1,source:reportSource,capturedAt:now.toISOString(),metrics});
 if(Buffer.byteLength(body)>MAX_BODY_BYTES)throw reportError(500,'Relatório acima do tamanho permitido.');
 return body;
}

const missingTable=(status,code)=>(status===404||status===400)&&['PGRST205','42P01'].includes(code);

/** Leitor PostgREST do Supabase com a chave de serviço (somente no servidor, somente GET). */
export function createSupabaseReader(env=process.env,fetcher=fetch){
 const url=env.SUPABASE_URL,secret=env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_SECRET_KEY;
 if(!url||!secret)throw reportError(503,'Banco de dados não configurado.');
 const headers={apikey:secret,...(secret.startsWith('eyJ')?{Authorization:'Bearer '+secret}:{})};
 async function get(table,query,extra={}){
  const response=await fetcher(url+'/rest/v1/'+table+'?'+query,{method:'GET',headers:{...headers,...extra},signal:AbortSignal.timeout(15000)});
  if(!response.ok){
   let code='';try{code=(await response.json())?.code||'';}catch{}
   if(missingTable(response.status,code))return null;
   throw reportError(502,'Falha ao consultar o banco ('+response.status+').');
  }
  return response;
 }
 return {
  async count(table,query){
   const response=await get(table,query+'&limit=0',{Prefer:'count=exact'});
   if(!response)return null;
   const total=/\/(\d+)$/.exec(response.headers.get('content-range')||'');
   if(!total)throw reportError(502,'Contagem indisponível.');
   return Number(total[1]);
  },
  async rows(table,query){
   const response=await get(table,query);
   if(!response)return null;
   const rows=await response.json();
   if(!Array.isArray(rows))throw reportError(502,'Resposta inesperada do banco.');
   return rows;
  },
 };
}

/** Handler HTTP fino. O leitor só é criado depois da chave e da autenticação conferidas. */
export async function handleReport(req,res,{env=process.env,reader=()=>createSupabaseReader(env),now=()=>new Date()}={}){
 const send=(status,value,extra={})=>{
  res.statusCode=status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  for(const [name,headerValue] of Object.entries(extra))res.setHeader(name,headerValue);
  res.end(typeof value==='string'?value:JSON.stringify(value));
 };
 const key=configuredKey(env);
 if(!key)return send(503,{error:'Relatório indisponível.'});
 if(!authorized(req.headers?.authorization,key))return send(401,{error:'Não autorizado.'},{'WWW-Authenticate':'Bearer'});
 if(req.method!=='GET')return send(405,{error:'Método não permitido.'},{Allow:'GET'});
 try{
  const date=now();
  const metrics=await buildMetrics(reader(),date);
  if(!Object.keys(metrics).length)return send(503,{error:'Nenhuma métrica disponível.'});
  return send(200,reportBody(metrics,date));
 }catch(error){
  const status=Number.isInteger(error?.status)&&error.status>=500&&error.status<600?error.status:500;
  console.error('Relatório Grupo MF indisponível:',error?.message||'erro desconhecido');
  return send(status,{error:'Relatório indisponível no momento.'});
 }
}
