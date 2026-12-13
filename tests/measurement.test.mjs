import assert from 'node:assert/strict';
import test from 'node:test';
import { measurementEnvironment } from '../scripts/lib/site-settings.mjs';
const container = 'GTM-' + 'X'.repeat(7);
const settings = { CONTEXT: 'production', REACT_APP_SITE_HOST: 'https://reader.example', SN_GTM_CONTAINER_ID: container };
test('only the single public ID passes through, never unrelated site or private fields', () => {
  assert.deepEqual(measurementEnvironment({ ...settings, OTHER_SETTING: 'omit', REACT_APP_SN_GTM_ID: 'overridden' }), { REACT_APP_SN_GTM_ID: container });
  assert.deepEqual(measurementEnvironment({ ...settings, SN_GTM_CONTAINER_ID: undefined }), { REACT_APP_SN_GTM_ID: '' });
});
test('all previews and local contexts stay disabled even when an ID is supplied', () => {
  for (const CONTEXT of [undefined, 'dev', 'deploy-preview', 'branch-deploy']) {
    assert.deepEqual(measurementEnvironment({ ...settings, CONTEXT }), { REACT_APP_SN_GTM_ID: '' });
  }
});
test('invalid production values cannot select a script or an unexpected host', () => {
  for (const host of ['http://reader.example', 'https://preview.netlify.app', 'https://reader.example/subpage', 'https://localhost']) {
    assert.throws(() => measurementEnvironment({ ...settings, REACT_APP_SITE_HOST: host }));
  }
  assert.throws(() => measurementEnvironment({ ...settings, SN_GTM_CONTAINER_ID: container + '&l=other' }));
});
