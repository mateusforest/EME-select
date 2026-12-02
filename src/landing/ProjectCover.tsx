import {useEffect, useState} from 'react';
import {ChevronLeft, ChevronRight, Expand, Play} from 'lucide-react';
import {Dialog} from '../ui';

const views = [
  {src: '/assets/developments/casa-m-veredas/piscina-filme.jpg', label: 'Pátio ao entardecer'},
  {src: '/assets/developments/casa-m-veredas/fachada-filme.jpg', label: 'Fachada principal'},
  {src: '/assets/developments/casa-m-veredas/patio-filme.jpg', label: 'Vista do jardim'},
];

export default function ProjectCover() {
  const [mode, setMode] = useState<'gallery' | 'film' | 'plans' | null>(null);
  const [index, setIndex] = useState(0);
  const [floor, setFloor] = useState(0);
  // A entrada da capa roda uma vez por visita, não a cada volta à página inicial.
  const [enter] = useState(() => {
    try { return !sessionStorage.getItem('ms-cover-seen'); } catch { return false; }
  });
  useEffect(() => { try { sessionStorage.setItem('ms-cover-seen', '1'); } catch { /* sem storage */ } }, []);
  const move = (step: number) => setIndex(i => (i + step + views.length) % views.length);
  return <>
    <section className={'rx-hero' + (enter ? ' is-entering' : '')} aria-labelledby="ms-title">
      <div className="rx-hero-media">
        {views.map((view, i) => <img key={view.src} src={view.src} alt={i === index ? view.label : ''} aria-hidden={i !== index} className={i === index ? 'is-active' : ''} fetchPriority={i === 0 ? 'high' : 'low'}/>)}
      </div>
      <div className="rx-hero-copy">
        <p className="rx-hero-place">Vacaria, Rio Grande do Sul</p>
        <h1 id="ms-title">Casa M<br/>Veredas</h1>
        <p className="rx-hero-lede">Quatro suítes, dois pavimentos e um pátio que aproxima a casa do jardim.</p>
        <div className="rx-hero-actions">
          <button type="button" className="rx-btn rx-btn-light" onClick={() => setMode('gallery')}><span className="rx-dot" aria-hidden="true"><Expand size={13}/></span>Ver projeto</button>
          <button type="button" className="rx-btn rx-btn-dark" onClick={() => setMode('film')}><Play size={14} aria-hidden="true"/>Ver filme</button>
        </div>
      </div>
      <div className="rx-hero-rail" role="group" aria-label="Perspectivas do projeto">
        {views.map((view, i) => <button key={view.src} type="button" aria-pressed={i === index} aria-label={'Mostrar ' + view.label.toLowerCase()} onClick={() => setIndex(i)}><img src={view.src} alt="" loading="lazy"/></button>)}
        <p><span aria-live="polite">{views[index].label}</span><small>Perspectiva ilustrativa · {index + 1} de {views.length}</small></p>
      </div>
    </section>
    {mode && <Dialog title="Casa M Veredas" wide className="edition-dialog" onClose={() => setMode(null)}>
      <div className="edition-view-switch"><button aria-pressed={mode === 'film'} onClick={() => setMode('film')}>Filme</button><button aria-pressed={mode === 'gallery'} onClick={() => setMode('gallery')}>Galeria</button><button aria-pressed={mode === 'plans'} onClick={() => setMode('plans')}>Plantas</button></div>
      {mode === 'plans' ? <div className="edition-plan">
        <div role="group" aria-label="Escolher pavimento">{['Térreo','Superior'].map((label,i)=><button key={label} aria-pressed={floor===i} onClick={()=>setFloor(i)}>{label}</button>)}</div>
        <img src={floor===0?'/assets/developments/casa-m-veredas/planta-terreo.webp':'/assets/developments/casa-m-veredas/planta-superior.webp'} alt={'Planta do pavimento '+(floor===0?'térreo':'superior')}/>
        <p>{floor===0?'Área social, lazer e uma suíte no térreo.':'Três suítes no pavimento superior.'}</p></div> : mode === 'film' ? <video className="edition-video" controls playsInline autoPlay preload="metadata" poster={views[0].src} src="/assets/developments/casa-m-veredas/apresentacao.mp4" aria-label="Filme de apresentação da Casa M Veredas"/> :
      <div className="edition-lightbox" onKeyDown={e=>{if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1);}}>
        <img src={views[index].src} alt={views[index].label}/><div><span aria-live="polite">{index + 1} / {views.length}　{views[index].label}</span><button aria-label="Perspectiva anterior" onClick={() => move(-1)}><ChevronLeft/></button><button aria-label="Próxima perspectiva" onClick={() => move(1)}><ChevronRight/></button></div>
      </div>}
      <p className="edition-note">Perspectivas ilustrativas do projeto em Vacaria, RS.</p>
    </Dialog>}
  </>;
}
