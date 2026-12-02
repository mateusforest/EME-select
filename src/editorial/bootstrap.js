import './editorial.css';
import {editorialAssets} from './assets.js';
import {mountEditorial} from './view.js';
import {mountAnalytics} from '../experience/analytics.js';

export async function startEditorial(){
 const container=document.getElementById('root');
 container.innerHTML='<main class="section" style="min-height:80vh;display:grid;place-content:center" aria-busy="true"><p role="status">Preparando sua seleção…</p></main>';
 try {
  const get=async path=>{const response=await fetch(path,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('catalog-unavailable');return response.json();};
  const [properties,content,people]=await Promise.all([get('/api/public/properties'),get('/api/public/site-content'),get('/api/public/people')]);
  if(!Array.isArray(properties.properties)||!Array.isArray(people.people)||!Array.isArray(content.regions))throw Error('invalid-catalog');
  content.opportunityIds=Array.isArray(content.opportunityIds)?content.opportunityIds:properties.properties.map(p=>p.id);
  container.innerHTML='<div id="eme-continuo" data-page="home"><a class="skip" href="#main">Ir para o conteúdo</a><header id="header"></header><main id="main" tabindex="-1"></main><footer id="footer" class="ec-footer"></footer><div class="toast" role="status" id="toast"></div><dialog id="modal" aria-labelledby="modal-title"><div class="modal-top"><span class="eyebrow" id="modal-kicker">EME SELECT</span><button class="icon" data-close aria-label="Fechar janela">×</button></div><div id="modal-body"></div></dialog></div>';
  mountEditorial({properties,content,people},editorialAssets);
  container.querySelector('.skip').addEventListener('click',event=>{event.preventDefault();const main=container.querySelector('#main');main.focus();main.scrollIntoView();});
  mountAnalytics(container);
 }catch(error){
  console.error('EME Select: não foi possível iniciar o catálogo.',error);
  container.innerHTML='<main class="section" style="min-height:80vh;display:grid;place-content:center"><span class="eyebrow">EME Select</span><h1 style="font-size:48px;margin-top:24px">Vamos tentar novamente?</h1><p>Não foi possível carregar a seleção agora. Confira sua conexão e tente outra vez.</p><button class="btn" id="retry-catalog">Carregar seleção</button></main>';
  document.getElementById('retry-catalog').addEventListener('click',startEditorial);
 }
}
