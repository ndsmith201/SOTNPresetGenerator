const assert = require('node:assert/strict');
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { exportPreset } = require('../dist/main/presets/preset-export');
const { BuiltPresetStore } = require('../dist/main/presets/preset-generation');
const { presetIdFromName } = require('../dist/domain/preset-names');

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'sotn-export-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const dir of ['presets', 'tools', 'build/presets', 'RandoTools']) {
    await mkdir(path.join(root, dir), { recursive: true });
  }
  await writeFile(path.join(root, 'package.json'), '{"presets":[]}');
  await writeFile(path.join(root, 'tools/build-presets'), `
    const fs = require('node:fs');
    for (const id of JSON.parse(fs.readFileSync('package.json')).presets) {
      fs.copyFileSync('presets/' + id + '.json', 'build/presets/' + id + '.js');
    }
  `);
  const request = {
    presetName: '  Café  Race! ', localPresetId: 'draft', sotnRandoPath: root,
    randoToolsPath: path.join(root, 'RandoTools'), json: '{"metadata":{"id":"old"}}'
  };
  return { request, root, builds: new BuiltPresetStore(), target: path.join(root, 'presets/cafe-race.json') };
}

test('export, registration, build tracking and RandoTools use the same preview ID', async t => {
  const { request, root, builds, target } = await fixture(t);
  const result = await exportPreset(request, builds, assert.fail);
  assert.equal(result.status, 'exported');
  assert.equal(result.presetId, presetIdFromName(request.presetName));
  assert.equal(result.path, target);
  assert.deepEqual(JSON.parse(await readFile(target)), { metadata: { id: 'cafe-race' } });
  assert.deepEqual(await readFile(result.randoToolsPath), await readFile(target));
  assert.equal((await builds.resolve(result.buildToken)).previewJson, request.json);

  const prompts = [];
  const repeat = await exportPreset(request, builds, async (_, destination) => {
    prompts.push(destination);
    return destination === 'sotnrando';
  });
  assert.deepEqual(prompts, ['sotnrando', 'randotools']);
  assert.equal(repeat.status, 'exported');
  assert.match(repeat.warning, /copy canceled/);
  assert.deepEqual(JSON.parse(await readFile(path.join(root, 'package.json'))).presets, ['cafe-race']);
});

test('canceling or failing the overwrite dialog never replaces a preset', async t => {
  const { request, builds, target } = await fixture(t);
  await writeFile(target, 'original');
  assert.equal((await exportPreset(request, builds, async () => false)).status, 'canceled');
  t.mock.method(console, "error", () => {});
  const failed = await exportPreset(request, builds, async () => { throw new Error('dialog unavailable'); });
  assert.equal(failed.status, 'error');
  assert.match(failed.error, /dialog unavailable/);
  assert.equal(await readFile(target, 'utf8'), 'original');
});
