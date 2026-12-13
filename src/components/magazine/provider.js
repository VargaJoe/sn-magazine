import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRepository } from '@sensenet/hooks-react';
import { loadWithTimeout } from '../../page-load';
import { contentRoute, references, isHidden } from '../editorial/repository';
import { publishedItems } from './model';
import { loadEditorialData } from './editorial-loader';
import { createEditorialLayer } from './editorial-layer';

const MagazineContext = createContext(null);
export const oneReference = value => references(value)[0] || (value?.Path ? value : null);
export const magazineReferences = value => references(value).length ? references(value) : (value?.Path ? [value] : []);
export const useMagazine = () => useContext(MagazineContext);
const roleFields = ['ArchivePage', 'CollectionsPage', 'SearchPage', 'AboutPage', 'NewsRoot', 'CategoryRoots', 'BrandingFolder', 'EditorialRoot', 'CollectionRoots'];
const catalogueFields = ['Id', 'Path', 'Name', 'DisplayName', 'Title', 'Type', 'Hidden', 'PublishDate',
  'Subtitle', 'Lead', 'Description', 'Body', 'Image', 'ImageData', 'Author', 'Publisher',
  'RelatedContent', 'Index', 'Series', 'Tags', 'Query',
  ...['Id', 'Path', 'Name', 'DisplayName', 'Title', 'Type', 'Hidden'].map(field => `BookAuthor/${field}`)];

// Keep the configured selection as one predicate, including optional OR clauses.
export const editorialCatalogueQuery = query => `+(${query}) -Type:(EditorialAnnotation EditorialItem EditorialCollection EditorialMembership)`;

function publicCategories(source, root) {
  return references(source.CategoryRoots).filter(item => !isHidden(item) && contentRoute(item, root));
}

export async function loadMagazineCatalogue(repo, source, signal, root, readerProjection = false) {
  const items = [], seen = new Set();
  for (let skip = 0; skip < 5000; skip += 200) {
    const result = await loadWithTimeout({ load: request => repo.loadCollection(request) }, {
      path: root, oDataOptions: { query: source.ContentQuery, top: 200, skip,
        select: readerProjection ? catalogueFields : 'all',
        expand: readerProjection ? ['BookAuthor', 'RelatedContent'] : ['BookAuthor', 'Target', 'RelatedContent'],
        metadata: 'no', enableautofilters: 'on', enablelifespanfilter: 'on' },
    }, signal);
    const page = result?.d?.results;
    if (!Array.isArray(page)) throw Error('Incomplete catalogue');
    for (const item of page) {
      if (!contentRoute(item, root) || seen.has(item.Id)) throw Error('Invalid catalogue page');
      seen.add(item.Id); items.push(item);
    }
    const count = Number(result.d.__count);
    if (Number.isFinite(count) && items.length >= count) return items;
    if (page.length < 200) {
      if (Number.isFinite(count) && count > items.length) throw Error('Truncated catalogue');
      return items;
    }
  }
  throw Error('Catalogue limit reached');
}

export function MagazineProvider({ context, widgets, children }) {
  const repo = useRepository();
  const source = widgets?.find(widget => widget.ClientComponent === 'magazine-source');
  const root = process.env.REACT_APP_DATA_PATH?.replace(/\/+$/, '');
  const key = JSON.stringify([root, context?.Path, source?.Id, source?.ContentQuery]);
  const [state, setState] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const finish = value => { if (!cancelled) setState({ key, repo, ...value }); };
    if (!source?.Id || !source.ContentQuery || !root) {
      finish({ settled: true, catalogueReady: true, catalogueError: true, error: true, items: [], source: {} }); return;
    }
    let configuration = source, optedIn = false, catalogueItems = [], catalogueReady = false;
    (async () => {
      const expanded = await loadWithTimeout(repo, { idOrPath: source.Id,
        oDataOptions: { select: 'all', expand: roleFields, metadata: 'no' } }, controller.signal);
      if (!expanded?.d) throw Error('Incomplete magazine configuration');
      configuration = expanded.d;
      const editorialRoot = oneReference(configuration.EditorialRoot);
      optedIn = !!editorialRoot || !!configuration.EditorialRoot?.__deferred;
      finish({ source: configuration, items: [], catalogueItems, catalogueReady, editorialEnabled: optedIn });
      const catalogueSource = optedIn ? { ...configuration,
        ContentQuery: editorialCatalogueQuery(configuration.ContentQuery) } : configuration;
      const catalogue = loadMagazineCatalogue(repo, catalogueSource, controller.signal, root, optedIn);
      // Start the independent editorial reads now. Observe rejection immediately,
      // while the ordinary list is allowed to finish without this graph.
      const graph = optedIn ? loadEditorialData(repo, { root, editorialRoot, catalogue }, controller.signal)
        .then(data => ({ data }), error => ({ error })) : null;
      catalogueItems = await catalogue;
      catalogueReady = true;
      if (!optedIn) return finish({ settled: true, catalogueReady, catalogueItems,
        items: catalogueItems, source: configuration, editorial: null });
      finish({ source: configuration, items: [], catalogueItems, catalogueReady, editorialEnabled: true });
      const result = await graph;
      if (result.error) throw result.error;
      const data = result.data;
      const articles = publishedItems(catalogueItems, root);
      const editorial = createEditorialLayer({ ...data, root, editorialRoot: editorialRoot?.Path, articles });
      if (editorial.error) throw Error('Invalid editorial catalogue');
      finish({ settled: true, catalogueReady, catalogueItems, editorialEnabled: true,
        items: [...catalogueItems, ...data.annotations], source: configuration, editorial });
    })().catch(() => {
      controller.abort();
      finish({ settled: true, error: true, items: [], source: configuration,
        catalogueItems, catalogueReady: true, catalogueError: !catalogueReady, editorialEnabled: optedIn,
        editorial: optedIn ? createEditorialLayer({ root }) : null });
    });
    return () => { cancelled = true; controller.abort(); };
  }, [key, repo, root, source]);
  const ready = state?.key === key && state?.repo === repo;
  // Existing consumers still receive only a complete validated graph. Ordinary
  // lists opt in to the separate catalogue state, never to a partial graph.
  const items = ready && state.settled ? state.items : [];
  const catalogueItems = ready ? state.catalogueItems || [] : [];
  const expanded = ready ? state.source : {};
  const newsRoot = oneReference(expanded.NewsRoot)?.Path;
  const articles = publishedItems(items, root);
  const catalogueArticles = publishedItems(catalogueItems, root);
  const configuredCategories = references(expanded.CategoryRoots);
  const categories = publicCategories(expanded, root);
  const stories = values => values.filter(item => (!newsRoot || !item.Path.startsWith(newsRoot + '/')) &&
    (!configuredCategories.length || categories.some(category => item.Path.startsWith(category.Path + '/'))));
  const value = { context, source: expanded, root, items, loading: !ready || !state.settled, error: ready && state.error,
    catalogueLoading: !ready || !state.catalogueReady, catalogueError: ready && !!state.catalogueError,
    catalogueArticles, catalogueStories: stories(catalogueArticles), editorialEnabled: ready && !!state.editorialEnabled,
    editorial: ready ? state.editorial || null : null,
    annotations: items.filter(item => item.Type === 'EditorialAnnotation' && !isHidden(item)),
    categories,
    articles, stories: stories(articles),
    routeFor: role => {
      const target = oneReference(expanded[role]);
      return isHidden(target) ? '' : contentRoute(target);
    } };
  return <MagazineContext.Provider value={value}>{children}</MagazineContext.Provider>;
}
