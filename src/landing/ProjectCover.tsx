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
  const [moved, setMoved] = useState(false);
  // A entrada da capa roda uma vez por visita, não a cada volta à página inicial.
  const [enter] = useState(() => {
    try { return !sessionStorage.getItem('ms-cover-seen'); } catch { return false; }
  });
  useEffect(() => { try { sessionStorage.setItem('ms-cover-seen', '1'); } catch { /* sem storage */ } }, []);
  const move = (step: number) => { setMoved(true); setIndex(i => (i + step + views.length) % views.length); };
  return <>
    <section className={'edition-cover' + (enter ? ' is-entering' : '')} aria-labelledby="ms-title">
      <div className="res-intro">
        <span className="res-location">Vacaria <i/> Rio Grande do Sul</span>
        <div className="res-title"><h1 id="ms-title">Casa M<br/><em>Veredas.</em></h1>
          <p>Quatro suítes, dois pavimentos e um pátio que aproxima a casa do jardim.</p>
        </div>
        <div className="edition-actions"><button onClick={() => setMode('gallery')}>Ver projeto <Expand size={14}/></button><button className="res-film" onClick={() => setMode('film')}><Play size={13}/> Ver filme</button></div>
      </div>
      <figure className={'res-frame' + (moved ? ' has-moved' : '')}>
        {views.map((view, i) => <img key={view.src} src={view.src} alt={i === index ? view.label : ''} aria-hidden={i !== index} className={i === index ? 'is-active' : ''} fetchPriority={i === 0 ? 'high' : 'low'}/>)}
        <figcaption><span aria-live="polite">{views[index].label}</span><div><span className="res-count" aria-hidden="true">{index + 1} / {views.length}</span><button aria-label="Ver imagem anterior" onClick={()=>move(-1)}><ChevronLeft size={18} aria-hidden="true"/><span className="res-tip" aria-hidden="true">Ver imagem anterior</span></button><button aria-label="Ver imagem seguinte" onClick={()=>move(1)}><ChevronRight size={18} aria-hidden="true"/><span className="res-tip" aria-hidden="true">Ver imagem seguinte</span></button></div></figcaption>
      </figure>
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
