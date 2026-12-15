const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const { createOptionStore } = require('../dist/main/options/option-store');

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(path.join(__dirname, '../database/schema.sql'), 'utf8'));
  return { store: createOptionStore(db), db };
}

const input = {
  comment: '  Test option  ', category: 'items', itemInit: true, gameInit: true,
  writes: [{ type: 'word', value: '0x12', comment: 'first' }, { type: 'short', value: 0 }]
};

test('option edits round-trip through SQLite without losing placement or write order', t => {
  const { store } = fixture(t);
  const created = store.createOption(input);
  assert.equal(created.comment, 'Test option');
  assert.equal(created.itemInit, true);
  assert.equal(created.gameInit, false);
  assert.deepEqual(created.writes, input.writes);
  assert.deepEqual(store.listOptions(), [created]);
  const updated = store.updateOption(created.id, { ...input, rawJson: true, value: '{"music":true}' });
  assert.equal(updated.itemInit, false);
  assert.deepEqual(updated.writes, []);
  assert.deepEqual(store.loadOption(created.id), updated);
  store.deleteOption(created.id);
  assert.deepEqual(store.listOptions(), []);
});

test('validation and read-only protection leave the catalog intact', t => {
  const { db, store } = fixture(t);
  assert.throws(() => store.createOption({ ...input, writes: [] }), /between 1 and 257/);
  const created = store.createOption(input);
  db.prepare('UPDATE options SET read_only = 1 WHERE id = ?').run(created.id);
  assert.throws(() => store.updateOption(created.id, input), /read-only/);
  assert.throws(() => store.deleteOption(created.id), /read-only/);
  assert.deepEqual(store.listOptions(), [{ ...created, readOnly: true }]);
});
