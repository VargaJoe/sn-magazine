import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createRepository, defaults, root, stories } from './content.mjs';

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

test('only the standalone reader, artwork and skins enter the publish directory', async () => {
  const dir = new URL('../build/showcase/', import.meta.url);
  const html = await readFile(new URL('index.html', dir), 'utf8');
  const bundle = html.match(/<script defer src="\/(reader\.[a-f0-9]{12}\.js)"/)?.[1];
  assert.ok(bundle);
  assert.doesNotMatch(html, /READER_BUNDLE|https?:\/\//);
  const files = (await readdir(dir, { recursive: true })).map(p => p.replaceAll('\\', '/'));
  const expected = ['Root', 'Root/Skins', 'Root/Skins/paper.css', 'Root/Skins/night.css',
    'index.html', 'reader.css', bundle, ...stories.map(s => s.ImageData.slice(1))];
  if (files.includes(bundle + '.LICENSE.txt')) expected.push(bundle + '.LICENSE.txt');
  assert.deepEqual(files.sort(), expected.sort());
});
