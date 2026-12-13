import { contentRoute, isHidden } from './components/editorial/repository';
import { publicationTime } from './page-meta';

const scriptId = 'sn-gtm';
const state = new WeakMap();
const denied = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' };

// The ordinary dataLayer may contain views from before permission was given.
// Only forward a verified current page to the independent GTM queue.
function currentView(browser, item) {
  if (!item || item.IsSystemContent || isHidden(item)) return null;
  const route = contentRoute(item, process.env.REACT_APP_DATA_PATH);
  const path = browser.location.pathname;
  if (!route) return null;
  try { if (decodeURI(route) !== decodeURI(path)) return null; } catch { return null; }
  const undatedBio = item.Type === 'LeisureMangakaBio' && item.PublishDate === '0001-01-01T00:00:00Z';
  if (!undatedBio && (item.PublishDate || /^Leisure(?:Article|.*Review|MangaTranslation)$/.test(item.Type))) {
    const time = publicationTime(item.PublishDate);
    if (time == null || time > Date.now() || new Date(time).getUTCFullYear() <= 1) return null;
  }
  const last = browser.dataLayer?.at(-1);
  if (last?.event !== 'react_page_view' || last.page_path !== path || last.page_type !== 'content') return null;
  return last;
}

function forget(doc, hostname) {
  for (const part of doc.cookie.split(';')) {
    const name = part.split('=')[0].trim();
    if (!/^_(?:ga|gid|gat)(?:_|$)/.test(name)) continue;
    for (const scope of ['', '; Domain=' + hostname]) {
      doc.cookie = name + '=; Max-Age=0; Path=/' + scope;
    }
  }
}

export function syncMeasurement(browser, allowed, item) {
  const id = process.env.REACT_APP_SN_GTM_ID;
  const host = process.env.REACT_APP_SITE_HOST;
  if (!host || browser.location.origin !== host || !host.startsWith('https://') ||
      !id || !/^GTM-[A-Z0-9]+$/.test(id)) return;
  const doc = browser.document;
  const layer = browser.snMeasurementLayer = browser.snMeasurementLayer || [];
  function consent() { layer.push(arguments); }
  if (!state.has(browser)) {
    consent('consent', 'default', { ...denied });
    state.set(browser, { last: null, revoking: false });
  }
  const current = state.get(browser);
  if (current.revoking) return;
  const loaded = doc.getElementById(scriptId);
  if (allowed !== true) {
    if (loaded) {
      current.revoking = true;
      consent('consent', 'update', { ...denied });
    }
    if (loaded || allowed === false) forget(doc, new URL(host).hostname);
    if (loaded) browser.location.reload();
    return;
  }
  const view = currentView(browser, item);
  if (!view || current.last === view) return;
  if (!loaded) {
    consent('consent', 'update', { ...denied, analytics_storage: 'granted' });
    layer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const script = doc.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=' + id + '&l=snMeasurementLayer';
    doc.head.appendChild(script);
  }
  current.last = view;
  const { event, page_title, page_path, page_type } = view;
  layer.push({ event, page_title, page_path, page_type });
}
