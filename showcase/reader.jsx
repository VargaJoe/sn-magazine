import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, useLocation } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { RepositoryContext } from '@sensenet/hooks-react';
import PageWrapper from '../src/components/page-wrapper';
import EditorialFlowPage from '../src/components/layouts/page-editorial-flow';
import NotFound from '../src/components/layouts/page-not-found';
import { registerComponentLoaders } from '../src/components/utils/component-registry';
import { useSnStore } from '../src/components/store/sn-store';
import { articleBody } from '../src/components/editorial/body';
import { publishedDate, coverUrl, plainText } from '../src/components/editorial/repository';
import { EditorialFeature, EditorialNavigation, EditorialStories,
  EditorialTimeline, EditorialNote } from '../src/components/editorial/sections';
import Maintenance from '../src/components/layouts/page-maintenance';

function Article() {
  const item = useSnStore(s => s.context);
  if (!item) return null;
  const image = coverUrl(item);
  const date = publishedDate(item.PublishDate)?.label;
  return <article className="story">
    <Link to="/">← Címlap</Link>
    <p className="eyebrow">{[plainText(item.SectionLabel || item.Section?.DisplayName), date].filter(Boolean).join(' · ')}</p>
    <h1>{item.DisplayName}</h1>
    <p className="lead">{item.Lead}</p>
    {image && <img alt="" src={image} />}
    <div dangerouslySetInnerHTML={{ __html: articleBody(item.Body) }} />
  </article>;
}

registerComponentLoaders({
  'layouts/page-editorial-flow': () => EditorialFlowPage,
  'layouts/page-not-found': () => NotFound,
  'layouts/page-maintenance': () => Maintenance,
  'widgets/manual-editorial-navigation': () => EditorialNavigation,
  'widgets/manual-editorial-feature': () => EditorialFeature,
  'widgets/manual-editorial-stories': () => EditorialStories,
  'widgets/manual-editorial-timeline': () => EditorialTimeline,
  'widgets/manual-editorial-note': () => EditorialNote,
  'widgets/manual-showcase-article': () => Article,
});

function Icon({ name }) {
  const paths = {
    grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    list: 'M4 5h16M4 12h16M4 19h16',
    moon: 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
    sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1 1m14 14 1 1M4 20l1-1M19 5l1-1',
    code: 'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
    close: 'M5 5l14 14M5 19 19 5',
  };
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

function Controls({ settings = {}, change, defaults }) {
  const dialog = useRef(null);
  const { pathname } = useLocation();
  const { context, page, widgets } = useSnStore();
  const article = context?.Type === 'Article';
  const files = page?.Stylesheets?.results || page?.Stylesheets || [];
  const skinTitle = settings.night ? 'Világos téma' : 'Sötét téma';
  const toggle = key => () => change(previous => ({ ...previous, [key]: !previous[key] }));
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return <>
    <div className="toolbar">
      <div className="bar-content">
        <div className="signature"><span className="mark" aria-hidden="true">▰</span> SN Magazine <span className="demo-label">{change ? 'Offline bemutató' : 'SenseNet CMS'}</span></div>
        <div className="tools">
          {change && !article && <div role="group" aria-label="Cikkek elrendezése" className="view">
            <button type="button" aria-label="Rács" title="Rács" aria-pressed={!settings.timeline} onClick={() => change({ ...settings, timeline: false })}><Icon name="grid" /></button>
            <button type="button" aria-label="Lista" title="Lista" aria-pressed={settings.timeline} onClick={() => change({ ...settings, timeline: true })}><Icon name="list" /></button>
          </div>}
          {change && <button type="button" aria-label={skinTitle} title={skinTitle} onClick={toggle('night')}><Icon name={settings.night ? 'sun' : 'moon'} /></button>}
          <button className="inspect" type="button" onClick={() => dialog.current.showModal()} aria-haspopup="dialog">
            <Icon name="code" /> Felépítés
          </button>
        </div>
      </div>
    </div>
    <dialog ref={dialog} aria-labelledby="inspector-title">
      <button className="close" type="button" aria-label="Bezárás" onClick={() => dialog.current.close()}><Icon name="close" /></button>
      <h2 id="inspector-title">Az oldal felépítése</h2>
      <p>{change ? 'Helyi mintaadatokkal böngészel.' :
        'A tartalmat, a sablont és a widgetek sorrendjét a SenseNet tárolja. Szerkesztés után töltsd újra az oldalt.'}</p>
      {page && context ? <>
        <dl>
          {!change && <><dt>Forrás</dt><dd>{process.env.REACT_APP_API_URL}</dd></>}
          <dt>Tartalom</dt><dd>{context.Path}</dd>
          <dt>Elrendezés</dt><dd>{page.Path}</dd>
          <dt>Sablon</dt><dd>{page.PageTemplate}</dd>
          <dt>Stíluslap</dt><dd>{files.map(file => file.Path).join(', ') || 'Alapértelmezett'}</dd>
        </dl>
        <h3>Widgetek</h3>
        <ol>{widgets?.map(w => <li key={w.Id}><span>{w.PortletZone}</span> <code>{w.ClientComponent}</code></li>)}</ol>
        {change && <>
        {pathname === '/' && <label><input type="checkbox" checked={settings.featured} onChange={toggle('featured')} /> Kiemelt történet a címlapon</label>}
        {!article && <label><input type="checkbox" checked={settings.timeline} onChange={toggle('timeline')} /> Lista rács helyett</label>}
        <label><input type="checkbox" checked={settings.night} onChange={toggle('night')} /> Sötét stíluslap</label>
        </>}
      </> : <p>Ehhez a címhez nincs betöltött elrendezés.</p>}
      <div className="actions">
        {change ? <button type="button" onClick={() => change(defaults)}>Alaphelyzet</button> :
          <button type="button" onClick={() => window.location.reload()}>Újratöltés</button>}
        <button type="button" onClick={() => dialog.current.close()}>Megnézem →</button>
      </div>
    </dialog>
  </>;
}

export function Reader({ repository, ...controls }) {
  return <RepositoryContext.Provider value={repository}>
    <Controls {...controls} />
    <PageWrapper siteLayoutsOnly={!controls.change} />
  </RepositoryContext.Provider>;
}

export function mount(children) {
  createRoot(document.getElementById('root')).render(
    <HelmetProvider><BrowserRouter>{children}</BrowserRouter></HelmetProvider>
  );
}
