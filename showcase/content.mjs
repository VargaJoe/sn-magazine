// The sample is deliberately small. It implements only the two read operations
// used by PageWrapper and the selected editorial widgets.
export const root = '/Root/Content/Tavlat';
const site = { Id: 1, Path: root, Type: 'Workspace', DisplayName: 'Távlat',
  MetaTitle: 'Távlat · SN Magazine', Description: 'Képes történetek tájról és építészetről.' };
export const sections = ['Tájak', 'Építészet', 'Útinapló'].map((name, i) => ({
  Id: 10 + i, Type: 'Category', Path: root + '/' + ['tajak', 'epiteszet', 'utinaplo'][i],
  DisplayName: name, Workspace: site,
}));

const story = (id, section, slug, art, title, lead, paragraphs) => ({
  Id: id, Type: 'Article', Path: sections[section].Path + '/' + slug,
  Workspace: site, Section: sections[section], DisplayName: title, Lead: lead,
  ImageData: '/' + art + '.svg', PublishDate: '2026-09-' + (48 - id) + 'T09:00:00Z',
  Body: paragraphs.map(text => '<p>' + text + '</p>').join(''),
});

export const stories = [
  story(21, 0, 'dunakanyar', 'river', 'A folyó kanyarulatában',
    'Egy szeptemberi hajnal a Dunakanyar fölött, amikor a pára még összeköti a két partot.', [
      'A kilátóhoz vezető ösvényen már világosodott. A völgyből egy motor hangja kapaszkodott fel, aztán a fák ritkulni kezdtek, és előbukkant a Duna.',
      'Az első hajót csak a hullámai árulták el. Két vonal nyílt szét mögötte a vízen, egy darabig a part formáját követték, aztán eltűntek a ködben.',
      'Mire előkerült a hátizsákból a reggeli, a túlparton már látszottak a házak. A nap egyenként gyújtotta fel az ablakaikat.',
    ]),
  story(22, 2, 'gerinc', 'ridge', 'A gerincen túl',
    'Egy hátizsák, két bögre és egy keskeny ösvény a fenyők között.', [
      'A térképen az út egyenesnek tűnt. A hegyen minden kidőlt fa után új irányt vett, és minden kanyarban másik csúcs látszott.',
      'A nyeregben forró teát töltöttünk. A fenyők mögül egyszer csak előkerült a völgy, ahonnan reggel elindultunk.',
    ]),
  story(23, 1, 'vilagitotorony', 'tower', 'Őrszem a parton',
    'A világítótorony lakói a lépcsőfokok számával mérték a napot.', [
      'Odabent csupán egy keskeny fénycsík követte a lépcső ívét. A torony fala minden fordulóban vékonyabb lett.',
      'A lámpaházból egyszerre látszott a kikötő két mólója. Az egyik mellett egy halász éppen a csónakját húzta partra.',
    ]),
  story(24, 0, 'nadas', 'lake', 'A nádas csendje',
    'Alkonyatkor a tó felszínén már csak a récék hagynak nyomot.', [
      'A palló végén leültünk a víz fölé. Ha figyelmesen néztük, a nád tövénél apró örvények rajzolódtak ki.',
      'A szél elállt. A túlpart tükörképe addig nyúlt felénk, amíg el nem érte a cipőnk orrát.',
    ]),
  story(25, 2, 'fenyves', 'forest', 'Ködben a fenyves',
    'Visszaút a régi erdészlakhoz az eső utáni reggelen.', [
      'A kapu nyitva állt. A keskeny úton friss keréknyom futott a tisztás felé, a gumik mintázatában megült az esővíz.',
      'Az erdészlaknál a tornác száraz volt. Leültünk a lépcsőre, és hallgattuk, ahogy a víz a fenyőágakról az ereszre koppan.',
    ]),
];

const records = [site, ...sections, ...stories];
export const defaults = { night: false, timeline: false, featured: true };

export function createRepository(settings) {
  const layouts = new Map();
  const sources = new Map([[root + '/menu', sections]]);
  for (const item of records) {
    const path = item.Path;
    const id = item.Id * 100;
    const page = { Id: id, Type: 'Layout', Path: path + '/(layout)/This', PageTemplate: 'editorial-flow',
      Stylesheets: [{ Type: 'File', Path: '/Root/Skins/' + (settings.night ? 'night' : 'paper') + '.css' }],
      Depth: path.split('/').length + 2 };
    const widgets = [];
    function add(index, zone, component, title, source) {
      widgets.push({ Id: id + index, Type: 'WidgetContentView', ParentId: id, Index: index,
        PortletZone: zone, ClientComponent: component, Title: title,
        ...(source && { ContextBinding: ['customroot'], CustomRoot: { Path: source, Type: 'Folder' } }) });
    }
    add(1, 'header', 'editorial-navigation', 'Rovatok', root + '/menu');
    if (item.Type === 'Article') {
      add(2, 'main', 'showcase-article', item.DisplayName);
    } else {
      const feed = item === site ? stories : stories.filter(entry => entry.Section === item);
      const highlight = settings.featured && item === site;
      if (highlight) add(2, 'main', 'editorial-feature', 'Kiemelt történet', feed[0].Path);
      sources.set(path + '/feed', feed.slice(highlight ? 1 : 0));
      add(3, 'main', settings.timeline ? 'editorial-timeline' : 'editorial-stories',
        item === site ? 'Friss írások' : item.DisplayName, path + '/feed');
    }
    add(4, 'footer', 'editorial-note', 'Távlat · SN Magazine');
    layouts.set(page.Path, [page, ...widgets]);
  }

  return {
    async load({ idOrPath }) {
      return { d: records.find(item => item.Path === idOrPath) || null };
    },
    async loadCollection({ path, oDataOptions }) {
      if (path === '/Root/Content') {
        const match = /Path:'([^']+\/\(layout\)\/This)'/.exec(oDataOptions.query);
        if (!match || !layouts.has(match[1])) throw Error('Unknown sample layout');
        return { d: { results: layouts.get(match[1]) } };
      }
      if (!sources.has(path)) throw Error('Unknown sample collection');
      return { d: { results: sources.get(path) } };
    },
  };
}
