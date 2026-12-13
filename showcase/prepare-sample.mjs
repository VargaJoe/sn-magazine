// Generate a native SenseNet import package. No connection or credentials here.
import { mkdir, mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root, stories, sections } from './content.mjs';
import { draw } from './illustrations.cjs';

const parent = fileURLToPath(new URL('../temp/', import.meta.url));
await mkdir(parent, { recursive: true });
const out = await mkdtemp(join(parent, 'tavlat-'));
const write = async (stage, path, value) => {
  const name = join(out, stage, path);
  await mkdir(join(name, '..'), { recursive: true });
  await writeFile(name, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n');
};
const sidecar = (stage, path, ContentType, Fields, extra = {}) =>
  write(stage, path + '.Content', {
    ContentType, ContentName: path.split('/').pop(), Fields, ...extra,
  });

const types = '/Root/System/Schema/ContentTypes/GenericContent';
async function define(name, base, fields) {
  const type = types + (base === 'Folder' ? '/Folder/' : '/') + name;
  const handler = 'SenseNet.ContentRepository.' + base;
  await write('types', type + '.xml', `<ContentType name="${name}" parentType="${base}" handler="${handler}" xmlns="http://schemas.sensenet.com/SenseNet/ContentRepository/ContentTypeDefinition">
  <DisplayName>${name}</DisplayName>
  <Icon>${base}</Icon>
  <Fields>${fields.map(([field, kind]) =>
    `<Field name="${field}" type="${kind}"><DisplayName>${field}</DisplayName>${kind === 'Image' ? '<Bind property="ImageRef"/><Bind property="ImageData"/>' : ''}</Field>`).join('')}</Fields>
</ContentType>`);
  await sidecar('types', type, 'ContentType', {
    ParentTypeName: base, HandlerName: handler, Binary: { Attachment: name + '.xml' }, IsSystemType: false,
  });
}
await define('ShowcaseCategory', 'Folder', []);
await define('ShowcaseArticle', 'GenericContent', [
  ['Lead', 'LongText'], ['Body', 'LongText'], ['ImageRef', 'Reference'], ['ImageData', 'Binary'], ['Image', 'Image'],
  ['PublishDate', 'DateTime'], ['SectionLabel', 'ShortText'],
]);

const assets = root + '/assets';
const layout = root + '/(layout)';
await sidecar('content', root, 'Workspace', {
  DisplayName: 'Távlat', AllowedChildTypes: ['Folder', 'ShowcaseCategory', 'ShowcaseArticle', 'File', 'Image', 'Layout',
    'WidgetContentCollection', 'WidgetContentView'],
}, { Permissions: { IsInherited: true, Entries: [{
  Identity: '/Root/IMS/BuiltIn/Portal/Visitor', LocalOnly: false, Permissions: { See: 'allow', Open: 'allow' },
}] } });
await sidecar('content', assets, 'Folder', { AllowedChildTypes: ['File', 'Image'] });
await sidecar('content', layout, 'Folder', { AllowedChildTypes: ['Layout'] });

async function asset(name, data) {
  await write('content', assets + '/' + name, data);
  await sidecar('content', assets + '/' + name, name.endsWith('.svg') ? 'Image' : 'File', { Binary: { Attachment: name } });
}
for (const name of ['paper.css', 'night.css']) {
  await asset(name, await readFile(new URL(name, import.meta.url), 'utf8'));
}
for (const [Index, section] of sections.entries()) {
  await sidecar('content', section.Path, 'ShowcaseCategory', {
    DisplayName: section.DisplayName, Index, AllowedChildTypes: ['ShowcaseArticle', 'Folder'],
  });
}
for (const [Index, item] of stories.entries()) {
  const { Path, DisplayName, Lead, Body, PublishDate, ImageData, Section } = item;
  await asset(ImageData.slice(1), draw(ImageData.slice(1, -4)));
  await sidecar('content', Path, 'ShowcaseArticle', {
    DisplayName, Lead, Body, PublishDate, SectionLabel: Section.DisplayName, Index,
    ImageRef: assets + ImageData,
  });
}

// Use native layout inheritance. All current and future articles share one layout.
for (const name of ['This', 'ShowcaseCategory', 'ShowcaseArticle']) {
  const page = layout + '/' + name;
  await sidecar('pages', page, 'Layout', {
    PageTemplate: 'editorial-flow', Stylesheets: [assets + '/paper.css'],
  });
  const widget = (id, Index, PortletZone, ClientComponent, Title, fields = {}, collection = false) =>
    sidecar('pages', page + '/' + id, collection ? 'WidgetContentCollection' : 'WidgetContentView',
      { Index, PortletZone, ClientComponent, Title, ...fields });
  await widget('Navigation', 1, 'header', 'editorial-navigation', 'Rovatok', {
    ContextBinding: ['customroot'], CustomRoot: root, ChildrenLevel: ['deep'],
    ContentQuery: `InFolder:'${root}' AND TypeIs:ShowcaseCategory .SORT:Index`,
  }, true);
  if (name === 'This') {
    await widget('Feature', 2, 'main', 'editorial-feature', 'Kiemelt történet', {
      ContextBinding: ['customroot'], CustomRoot: stories[0].Path,
    });
    await widget('Feed', 3, 'main', 'editorial-stories', 'Friss írások', {
      ContextBinding: ['customroot'], CustomRoot: root, ChildrenLevel: ['deep'],
      ContentQuery: `InTree:'${root}' AND TypeIs:ShowcaseArticle AND NOT Path:'${stories[0].Path}' .SORT:Index`,
    }, true);
  } else if (name === 'ShowcaseCategory') {
    await widget('Feed', 2, 'main', 'editorial-stories', 'A rovat írásai', {
      ContextBinding: ['currentcontext'], ChildrenLevel: ['child'], ContentQuery: 'TypeIs:ShowcaseArticle',
    }, true);
  } else {
    await widget('Story', 2, 'main', 'showcase-article', '');
  }
  await widget('Note', 4, 'footer', 'editorial-note', 'Távlat · SN Magazine');
}
console.log(out);
