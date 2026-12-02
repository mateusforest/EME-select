import {useEffect, useState, type FormEvent} from 'react';
import {ArrowUpRight, ChevronDown, Menu, Search, SlidersHorizontal, X} from 'lucide-react';
import {properties, type Property} from '../data';
import {initialRegions, type ManagedRegion} from '../../shared/portal-content.mjs';
import ProjectCover from './ProjectCover';
import {Dialog} from '../ui';
import TeamProfiles from '../TeamProfiles';
import FeaturedDevelopment from '../experience/FeaturedDevelopment';
import VeredasDevelopment from './VeredasDevelopment';
import ReservedLaunch from './ReservedLaunch';
import './property-first.css';
import './team-cards.css';
import './launches-mobile.css';
import './editorial-home.css';
import './edition.css';
import './refinement.css';
import './residences.css';

const categories = [
  {name: 'Casas', type: 'Casa', image: 'casaindependente'},
  {name: 'Apartamentos', type: 'Apartamento', image: 'apartamento'},
  {name: 'Terrenos', type: 'Terreno', image: 'rural'},
  {name: 'Comercial', type: 'Comercial', image: 'loja'},
];

function PropertySearch({regions, items}: {regions: ManagedRegion[]; items: Property[]}) {
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filters = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, key) => {if (value) filters.set(key, String(value));});
    location.hash = '/colecao' + (filters.size ? '?' + filters.toString() : '');
  }
  const types = [...new Set([...categories.map(c => c.type), ...items.map(p => p.type)])];
  return <form className="ms-search" id="selecao" onSubmit={search} aria-label="Busca por região, tipo e valor">
    <label><span>Localização</span><span className="ms-select-wrap"><select name="regiao" defaultValue=""><option value="">Todas as regiões</option>{regions.filter(r => r.enabled !== false).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select><ChevronDown aria-hidden="true"/></span></label>
    <label><span>Tipo de imóvel</span><span className="ms-select-wrap"><select name="tipo" defaultValue=""><option value="">Todos os tipos</option>{types.map(v => <option key={v}>{v}</option>)}</select><ChevronDown aria-hidden="true"/></span></label>
    <label><span>Faixa de valor</span><span className="ms-select-wrap"><select name="max" defaultValue=""><option value="">Qualquer valor</option><option value="400000">Até R$ 400 mil</option><option value="800000">Até R$ 800 mil</option><option value="1500000">Até R$ 1,5 milhão</option><option value="3000000">Até R$ 3 milhões</option></select><ChevronDown aria-hidden="true"/></span></label>
    <button className="ms-button ms-button-forest" type="submit"><Search size={17} aria-hidden="true"/>Buscar imóveis</button>
  </form>;
}

const money = (value: number) => value.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL', maximumFractionDigits: 0});
function ListingCard({p}: {p: Property & {originalPrice?: number}}) {
  const details = [p.area && p.area.toLocaleString('pt-BR') + ' m²', p.bedrooms && p.bedrooms + (p.bedrooms === 1 ? ' dormitório' : ' dormitórios'), p.parking && p.parking + (p.parking === 1 ? ' vaga' : ' vagas')].filter(Boolean);
  return <a className="ms-listing" href={'#/imovel/' + p.id}>
    <div><img src={p.image || '/assets/property-placeholder.svg'} alt={p.title} loading="lazy"/><span>{p.operation === 'alugar' ? 'Para alugar' : 'À venda'}</span></div>
    <p>{p.location}</p><h3>{p.title}</h3><small>{details.join(' · ')}</small>
    <strong>{p.originalPrice && p.originalPrice > p.price ? <del>{money(p.originalPrice)} </del> : null}{p.price > 0 ? money(p.price) + (p.operation === 'alugar' ? ' / mês' : '') : 'Valor sob consulta'}</strong>
  </a>;
}

const launches = [
  {label: 'Moradas da Serra', Content: FeaturedDevelopment},
  {label: 'Veredas · Etapa III', Content: VeredasDevelopment},
  {label: 'Pré-lançamento reservado', Content: ReservedLaunch},
];

export default function LandingPage({route = '#/', embedded = false, regions = initialRegions}: {route?: string; embedded?: boolean; regions?: ManagedRegion[]}) {
  const [menu, setMenu] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [launch, setLaunch] = useState(0);
  const items = properties.filter(p => p.isIllustrative === false);
  const Launch = launches[launch].Content;
  useEffect(() => {
    if (embedded) return;
    document.title = 'EME Select · Seu próximo lugar';
    if (route.includes('secao=equipe')) document.getElementById('consultores')?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [route, embedded]);

  return <div className="pfh ms-home" onClick={e => {
    const href = (e.target as HTMLElement).closest('a')?.getAttribute('href');
    if (!href?.startsWith('#') || href.startsWith('#/')) return;
    const section = document.getElementById(href.slice(1));
    if (section) {e.preventDefault(); section.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});}
  }}>
    {!embedded && <header className="pfh-header">
      <a href="#/" aria-label="EME Select, início"><img src="/assets/select-ribbon-lockup.webp" alt="EME Select"/></a>
      <button className="pfh-menu" onClick={() => setMenu(!menu)} aria-label={menu ? 'Fechar menu' : 'Abrir menu'} aria-expanded={menu}>{menu ? <X/> : <Menu/>}</button>
      <nav className={menu ? 'is-open' : ''} onClick={() => setMenu(false)}><a href="#/colecao">Imóveis</a><a href="#/oportunidades">Oportunidades</a><a href="#lancamentos">Lançamentos</a><a href="#consultores">Consultores</a><a href="/acesso-select">Acesso Select</a></nav>
    </header>}
    <div className="ms-page">
      <div className="ms-front"><ProjectCover/></div>
      <div className="edition-directory">
        <span>Explore por região</span>
        <div>{regions.filter(r => r.enabled !== false).slice(0, 2).map(r => <a key={r.id} href={"#/regiao/" + encodeURIComponent(r.id)}>{r.name}</a>)}</div>
        <button type="button" aria-label="Filtrar imóveis" onClick={()=>setFilterOpen(true)}><SlidersHorizontal size={16} aria-hidden="true"/>Filtrar<span className="rx-wide-only"> imóveis</span></button>
      </div>
      {filterOpen && <Dialog title="Encontre seu imóvel" className="edition-filter" onClose={()=>setFilterOpen(false)}>
        <div onSubmit={()=>setFilterOpen(false)}><PropertySearch regions={regions} items={items}/></div>
      </Dialog>}
      <section className="ms-section rx-collection" id="imoveis" aria-labelledby="rx-collection-title">
        <div className="rx-collection-head">
          <h2 id="rx-collection-title">A coleção Select</h2>
          <p>Escolha o tipo de imóvel e veja o que a nossa equipe tem disponível agora.</p>
          <a className="rx-link" href="#/colecao">Ver todos os imóveis <ArrowUpRight size={16} aria-hidden="true"/></a>
        </div>
        <div className="rx-cards">{categories.map((c, i) => <a className="rx-card" key={c.type} href={'#/colecao?tipo=' + encodeURIComponent(c.type)}>
          <img src={'/assets/landing/' + c.image + '-hq.avif'} loading="lazy" alt=""/>
          <small aria-hidden="true">{String(i + 1).padStart(2, '0')}</small>
          <span>{c.name}</span>
          <i aria-hidden="true"><ArrowUpRight size={18}/></i>
        </a>)}</div>
      </section>
      {items.length > 0 && <section className="ms-section ms-listings" aria-label="Imóveis publicados em destaque">
        <div className="ms-heading"><h2>Imóveis em destaque</h2><a className="ms-text-link" href="#/oportunidades">Ver oportunidades</a></div>
        <div className="ms-listing-grid">{items.slice(0, 3).map(p => <ListingCard key={p.id} p={p}/>)}</div>
      </section>}
      <section className="ms-launches" id="lancamentos">
        <div className="ms-section">
          <div className="ms-heading"><h2>Lançamentos</h2>
          <div className="ms-switch" role="group" aria-label="Escolher lançamento">{launches.map(({label}, i) => <button key={label} type="button" aria-pressed={i === launch} onClick={() => setLaunch(i)}>{label}</button>)}</div></div>
          <div className="pfh-development ms-development"><Launch/></div>
        </div>
      </section>
      <section className="ms-section pfh-team" id="consultores"><TeamProfiles/></section>
      <section className="ms-owner"><div className="ms-owner-copy"><h2>Seu imóvel na<br/><em>coleção Select</em></h2><p>Apresente seu imóvel para a nossa equipe avaliar a venda ou a locação.</p><a className="ms-button ms-button-ivory" href="/enviar-imovel">Apresentar meu imóvel</a></div><img loading="lazy" src="/assets/landing/garden-hq.avif" alt="Varanda integrada ao jardim"/></section>
      <footer className="ms-footer"><div className="ms-footer-brand"><img src="/assets/experience/brand-monogram-transparent.webp" alt=""/><span>SELECT</span></div><nav aria-label="Mais sobre a EME"><a href="/acesso-select">Acesso Select</a><a href="/acesso-select?criar=1">Criar meu acesso</a><a href="/inovacao">Inovação</a><a href="https://www.emespatial.com">EME Spatial</a><a href="https://wa.me/5554984007919">WhatsApp</a></nav><small>© 2026 EME Select</small></footer>
    </div>
  </div>;
}
