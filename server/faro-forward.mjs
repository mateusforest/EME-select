// Cópia dos contatos do site para o Faro, a mesa de vendas do Grupo MF.
// O contato já foi gravado no portal antes daqui: falha no Faro nunca perde o contato
// nem atrasa a resposta além do limite de tempo abaixo.
export const faroDefaultUrl='https://groupmf.com.br/api/faro/intake';
const TOKEN=/^[A-Za-z0-9+/=_-]{43,64}$/;
const clip=(value,max)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);

/** Monta o lote no formato aceito pelo Faro (empresa + lista de contatos). */
export function faroBatch(input){
 const data=input.data,kind=/^Propriet/i.test(data.interest)?'Proprietário':/^M Switch/i.test(data.interest)?'M Switch':data.intent==='visit'?'Pedido de visita':'Interessado';
 return {company:'EME Select',leads:[{name:clip(data.name,140),contact:'+'+data.phone,origin:clip('Site EME Select · '+kind+' · '+data.source.page,180),signal:clip([data.interest,data.message,'Autorizou contato pelo site. Protocolo '+input.requestId.slice(0,8).toUpperCase()+'.'].filter(Boolean).join(' — '),1200)}]};
}

/** Devolve a função de envio, ou null quando o Faro não está configurado nesta instalação. */
export function createFaroForward(env=process.env,fetcher=fetch){
 const token=typeof env.MF_FARO_INTAKE_TOKEN==='string'?env.MF_FARO_INTAKE_TOKEN.trim():'';
 if(!TOKEN.test(token))return null;
 const url=env.MF_FARO_INTAKE_URL||faroDefaultUrl;
 if(!/^https:\/\//.test(url))return null;
 return async input=>{
  try{
   const response=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(faroBatch(input)),signal:AbortSignal.timeout(5000)});
   if(!response.ok)console.error('Faro: contato não copiado ('+response.status+'). Ele segue salvo no portal.');
   return response.ok;
  }catch(error){console.error('Faro: contato não copiado ('+(error?.name||'erro')+'). Ele segue salvo no portal.');return false;}
 };
}
