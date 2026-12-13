import { syncMeasurement } from './measurement';

const original = process.env;
const host = 'https://reader.example';
const root = '/Root/Content/reader';
const fakeId = 'GTM-' + 'X'.repeat(7);
const article = { Type: 'LeisureMangaReview', Id: 2, Path: root + '/manga', PublishDate: '2006-01-01T00:00:00Z' };
const view = { event: 'react_page_view', page_type: 'content', page_title: 'Review', page_path: '/manga' };
function setup() {
  return {
    document: document.implementation.createHTMLDocument(),
    location: { origin: host, pathname: '/manga', reload: jest.fn() },
    dataLayer: [{ ...view, page_path: '/previous' }, view],
  };
}
beforeEach(() => {
  process.env = { ...original, REACT_APP_SITE_HOST: host, REACT_APP_SN_GTM_ID: fakeId, REACT_APP_DATA_PATH: root };
});
afterEach(() => { process.env = original; });

test('an absent or invalid container and any host mismatch leave the tag and queue uninitialized', () => {
  for (const bad of ['', 'bad', fakeId + '&l=other']) {
    const browser = setup();
    process.env.REACT_APP_SN_GTM_ID = bad;
    syncMeasurement(browser, true, article);
    expect(browser.document.scripts).toHaveLength(0);
    expect(browser.snMeasurementLayer).toBeUndefined();
  }
  process.env.REACT_APP_SN_GTM_ID = fakeId;
  for (const origin of ['http://localhost:3000', 'http://reader.example', 'https://preview.netlify.app', 'https://www.reader.example']) {
    const browser = setup();
    browser.location.origin = origin;
    syncMeasurement(browser, true, article);
    expect(browser.document.scripts).toHaveLength(0);
    expect(browser.snMeasurementLayer).toBeUndefined();
  }
});

test('default deny precedes grant and startup, with only the current navigation forwarded', () => {
  const b = setup();
  syncMeasurement(b, undefined, article);
  syncMeasurement(b, false, article);
  expect(b.document.scripts).toHaveLength(0);
  expect(b.snMeasurementLayer).toHaveLength(1);
  syncMeasurement(b, true, article);
  syncMeasurement(b, true, article);
  const [initial, update, startup, first] = b.snMeasurementLayer;
  expect(Array.from(initial)).toEqual(['consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' }]);
  expect(Array.from(update)).toEqual(['consent', 'update', { ...initial[2], analytics_storage: 'granted' }]);
  expect(startup.event).toBe('gtm.js');
  expect(first).toEqual(view);
  expect(b.document.scripts).toHaveLength(1);
  expect(b.document.scripts[0].src).toBe('https://www.googletagmanager.com/gtm.js?id=' + fakeId + '&l=snMeasurementLayer');
  expect(b.snMeasurementLayer).toHaveLength(4);
  b.location.pathname = '/other';
  b.dataLayer.push({ ...view, page_path: '/other', unknown: 'discard' });
  syncMeasurement(b, true, { ...article, Path: root + '/other' });
  expect(b.snMeasurementLayer.at(-1)).toEqual({ ...view, page_path: '/other' });
  syncMeasurement(b, false);
  syncMeasurement(b, false);
  syncMeasurement(b, true, article);
  expect(Array.from(b.snMeasurementLayer.at(-1))).toEqual(['consent', 'update', initial[2]]);
  expect(b.location.reload).toHaveBeenCalledTimes(1);
});

test('a saved grant sends no hidden, future, system, invalid or mismatched content', () => {
  const b = setup();
  for (const change of [{ Hidden: true }, { IsSystemContent: true }, { PublishDate: null },
    { PublishDate: '2099-12-01T00:00:00Z' }, { Path: root + '/other' }, { Path: root + '-old/manga' }]) {
    syncMeasurement(b, true, { ...article, ...change });
  }
  b.dataLayer.push({ ...view, page_type: 'not_found' });
  syncMeasurement(b, true, article);
  expect(b.document.scripts).toHaveLength(0);
  expect(b.snMeasurementLayer).toHaveLength(1);
});
