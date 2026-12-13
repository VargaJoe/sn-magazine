import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createRepository, defaults, root, stories } from './content.mjs';
import config from './settings.cjs';

const load = async (repo, idOrPath) => (await repo.load({ idOrPath })).d;
const collection = async (repo, path, query) =>
  (await repo.loadCollection({ path, oDataOptions: { query } })).d.results;
const layout = (repo, path) => collection(repo, '/Root/Content', `Path:'${path}/(layout)/This'`);

test('the home layout supplies named zones, a native stylesheet and a separate lead story', async () => {
  const repo = createRepository(defaults);
  const [page, navigation, feature, grid, footer] = await layout(repo, root);
  assert.equal(page.PageTemplate, 'editorial-flow');
  assert.equal(page.Stylesheets[0].Path, '/Root/Skins/paper.css');
  assert.deepEqual([navigation, feature, grid, footer].map(w => w.PortletZone),
    ['header', 'main', 'main', 'footer']);
  assert.equal(grid.ClientComponent, 'editorial-stories');
  assert.deepEqual([await load(repo, feature.CustomRoot.Path), ...await collection(repo, grid.CustomRoot.Path)], stories);
});

test('theme and timeline changes are local to the selected configuration', async () => {
  const first = createRepository(defaults);
  const next = createRepository({ night: true, timeline: true, featured: false });
  const [page, , list, footer] = await layout(next, root);
  assert.equal(page.Stylesheets[0].Path, '/Root/Skins/night.css');
  assert.equal(list.ClientComponent, 'editorial-timeline');
  assert.equal(footer.PortletZone, 'footer');
  assert.deepEqual(await collection(next, list.CustomRoot.Path), stories);
  assert.equal((await layout(first, root))[2].ClientComponent, 'editorial-feature');
  assert.deepEqual(await collection(first, list.CustomRoot.Path), stories.slice(1));
});

test('category feeds and article paths are reachable through navigation', async () => {
  const repo = createRepository(defaults);
  const [, menu] = await layout(repo, root);
  const paths = [];
  for (const section of await collection(repo, menu.CustomRoot.Path)) {
    assert.equal((await load(repo, section.Path)).Type, 'Category');
    const [, , grid] = await layout(repo, section.Path);
    for (const item of await collection(repo, grid.CustomRoot.Path)) {
      assert.equal(item.Section.Path, section.Path);
      assert.equal((await load(repo, item.Path)).Type, 'Article');
      assert.equal((await layout(repo, item.Path))[2].ClientComponent, 'showcase-article');
      paths.push(item.Path);
    }
  }
  assert.deepEqual(paths.sort(), stories.map(s => s.Path).sort());
});

test('missing paths cannot fall through to a real repository', async () => {
  const repo = createRepository(defaults);
  assert.equal(await load(repo, '/Root/Missing'), null);
  await assert.rejects(layout(repo, '/Root/Missing'), /Unknown sample layout/);
  await assert.rejects(collection(repo, '/Root/Missing'), /Unknown sample collection/);
});

test('Netlify requires an explicit public repository and accepts only origins', () => {
  const netlify = { NETLIFY: 'true' };
  const origin = 'https://reader.example';
  const env = { ...netlify, SN_SHOWCASE_REPOSITORY_URL: origin };
  assert.deepEqual(config.settings(env), { origin, root });
  assert.equal(config.settings({}).origin, 'http://127.0.0.1:51216');
  assert.throws(() => config.settings(netlify));
  for (const url of ['http://reader.example', 'https://localhost', 'https://127.0.0.1',
    'https://user:pass@reader.example', origin + '/api', origin + '?key=foo', origin + '#bar']) {
    assert.throws(() => config.settings({ ...env, SN_SHOWCASE_REPOSITORY_URL: url }));
  }
  assert.throws(() => config.settings({ ...env, SN_SHOWCASE_ROOT: '/Root/Content/../System' }));
  assert.match(config.headers(origin), /connect-src https:\/\/reader\.example;/);
  assert.match(config.headers(''), /connect-src 'none'/);
});

test('the publish directory contains the real reader and no sample content, credentials or mock', async () => {
  const dir = new URL('../build/showcase/', import.meta.url);
  const html = await readFile(new URL('index.html', dir), 'utf8');
  const bundle = html.match(/<script defer src="\/(reader\.[a-f0-9]{12}\.js)"/)?.[1];
  assert.ok(bundle);
  assert.doesNotMatch(html, /READER_BUNDLE|https?:\/\//);
  const files = await readdir(dir);
  const expected = ['index.html', 'reader.css', 'river.svg', '_headers', bundle];
  if (files.includes(bundle + '.LICENSE.txt')) expected.push(bundle + '.LICENSE.txt');
  assert.deepEqual(files.sort(), expected.sort());
  const script = await readFile(new URL(bundle, dir), 'utf8');
  assert.match(script, /OData\.svc/i);
  assert.doesNotMatch(script, /Unknown sample (layout|collection)|dunakanyar|LOCAL_API_KEY|SQL_PASSWORD/);
  const headers = await readFile(new URL('_headers', dir), 'utf8');
  const { origin } = config.settings(process.env);
  assert.ok(headers.includes('connect-src ' + origin + ';'));
  assert.ok(script.includes(origin));
});
test('native imports link CMS records, typed images, scoped layouts and widget sources', async () => {
  const { execFileSync } = await import('node:child_process');
  const output = execFileSync(process.execPath, ['showcase/prepare-sample.mjs'], { encoding: 'utf8' }).trim();
  const record = async (stage, path) => JSON.parse(await readFile(output + '/' + stage + root + path + '.Content', 'utf8'));
  const types = output + '/types/Root/System/Schema/ContentTypes/GenericContent/ShowcaseArticle.xml';
  const schema = await readFile(types, 'utf8');
  assert.match(schema, /name="Body" type="LongText"/);
  assert.match(schema, /name="ImageData" type="Binary"/);
  assert.match(schema, /<Bind property="ImageRef"\/><Bind property="ImageData"\/>/);
  const workspace = await record('content', '');
  assert.equal(workspace.ContentType, 'Workspace');
  assert.ok(workspace.Fields.AllowedChildTypes.includes('Image'));
  assert.deepEqual(workspace.Permissions.Entries[0].Permissions, { See: 'allow', Open: 'allow' });
  for (const item of stories) {
    const article = await record('content', item.Path.slice(root.length));
    assert.equal(article.ContentType, 'ShowcaseArticle');
    const image = await record('content', article.Fields.ImageRef.slice(root.length));
    assert.equal(image.ContentType, 'Image');
  }
  for (const name of ['This', 'ShowcaseArticle', 'ShowcaseCategory']) {
    const page = await record('pages', '/(layout)/' + name);
    assert.equal(page.Fields.PageTemplate, 'editorial-flow');
    assert.deepEqual(page.Fields.Stylesheets, [root + '/assets/paper.css']);
  }
  const feed = await record('pages', '/(layout)/This/Feed');
  assert.equal(feed.Fields.CustomRoot, root);
  assert.ok(feed.Fields.ContentQuery.includes("NOT Path:'" + stories[0].Path + "'"));
});
