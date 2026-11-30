import {createRoot} from 'react-dom/client';
import LandingPage from '../landing/LandingPage';
import {registerPublishedProperties, type Property} from '../data';
import type {SiteContent} from '../../shared/portal-content.mjs';

export function mountPropertyLanding(container: HTMLElement, properties: Property[], content?: SiteContent) {
  registerPublishedProperties(properties);
  const home = container.querySelector('.ec-home');
  if (!home) return;

  const host = document.createElement('div');
  host.className = 'property-first-host';
  home.append(host);
  const experience = container.querySelector('#eme-continuo');
  experience?.classList.add('has-property-landing');

  const landing = createRoot(host);
  const render = (settings?: SiteContent) => landing.render(<LandingPage embedded regions={settings?.regions}/>);
  render(content);
  experience?.addEventListener('eme-site-content', event => render((event as CustomEvent<SiteContent>).detail));
}
