// This local-only editing example is never part of either browser entry point.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { Repository } = createRequire(import.meta.url)('@sensenet/client-core');
const repositoryUrl = 'http://127.0.0.1:51216';
const root = '/Root/Content/Tavlat';
const page = root + '/(layout)/This';
const feed = page + '/Feed';
const modes = {
  grid: { component: 'editorial-stories', css: root + '/assets/paper.css' },
  list: { component: 'editorial-timeline', css: root + '/assets/night.css' },
};

async function main(mode) {
  if (!Object.hasOwn(modes, mode)) throw Error('Use npm run showcase:layout -- grid or list.');
  const url = new URL('../deploy/local/runtime/tavlat/import.json', import.meta.url);
  const writer = JSON.parse((await readFile(url, 'utf8')).replace(/^\uFEFF/, '')).repositoryWriter;
  if (writer.url !== repositoryUrl || !writer.authentication?.apiKey) {
    throw Error('Expected the dedicated local Távlat writer.');
  }
  const repo = new Repository({ repositoryUrl }, (input, init) => {
    const request = new Request(input, init);
    if (new URL(request.url).origin !== repositoryUrl) throw Error('Unexpected repository origin.');
    const headers = new Headers(request.headers);
    headers.set('apikey', writer.authentication.apiKey);
    if (request.body) headers.set('content-type', 'application/json');
    return fetch(request, { headers, redirect: 'error', signal: AbortSignal.timeout(20000) });
  });
  const read = async (idOrPath, expand) => (await repo.load({
    idOrPath, oDataOptions: { select: 'all', metadata: 'no', ...(expand && { expand }) },
  })).d;
  const inspect = async () => {
    const [layout, widget] = await Promise.all([read(page, 'Stylesheets'), read(feed)]);
    const styles = layout.Stylesheets?.results || layout.Stylesheets;
    if (layout.Path !== page || layout.Type !== 'Layout' || layout.PageTemplate !== 'editorial-flow' ||
        widget.Path !== feed || widget.Type !== 'WidgetContentCollection' || styles?.length !== 1 ||
        !Object.values(modes).some(m => m.css === styles[0]?.Path) ||
        !Object.values(modes).some(m => m.component === widget.ClientComponent)) {
      throw Error('The local example was customized. Leaving it unchanged.');
    }
    return { component: widget.ClientComponent, css: styles[0].Path };
  };
  const current = await inspect();
  const next = modes[mode];
  if (current.component !== next.component) {
    await repo.patch({ idOrPath: feed, content: { ClientComponent: next.component } });
  }
  if (current.css !== next.css) {
    await repo.patch({ idOrPath: page, content: { Stylesheets: [next.css] } });
  }
  const saved = await inspect();
  if (saved.component !== next.component || saved.css !== next.css) throw Error('Unexpected CMS response.');
  console.log('Verified in SenseNet:', saved.component, saved.css, 'Reload the reader.');
}

main(process.argv[2]).catch(() => {
  console.error('Cannot apply the requested layout. Check the local Távlat sample and choose grid or list.');
  process.exitCode = 1;
});
