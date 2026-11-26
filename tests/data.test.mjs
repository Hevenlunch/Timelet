import assert from 'node:assert/strict';
import test from 'node:test';
import { filterRecords, memoryRecords, normalizeBackup, dateInput } from '../web/data.mjs';

const base = { id: 'example', name: '山茶花', category: 'flowers', location: '小区花园', photos: [{ src: 'data:image/jpeg;base64,AAAA' }], taken: '2025-11-23T02:00:00.000Z' };

test('search matches names, locations and dates and combines filters', () => {
  assert.equal(filterRecords([base], { query: '小区 山茶', category: 'flowers' }).length, 1);
  assert.equal(filterRecords([base], { query: '山茶', category: 'birds' }).length, 0);
  assert.equal(filterRecords([base], { date: dateInput(base.taken).slice(0, 10) }).length, 1);
});

test('memories use the same local month and day in earlier years', () => {
  const now = new Date(2026, 10, 23, 16);
  const today = { ...base, id: 'today', taken: now.toISOString() };
  assert.deepEqual(memoryRecords([base, today], now), [base]);
});

test('backup validates all photos and rejects broken references before restoring', () => {
  const backup = { format: 'shiguang', version: 1, records: [base], pets: [] };
  assert.equal(normalizeBackup(backup).records[0].name, '山茶花');
  assert.throws(() => normalizeBackup({ ...backup, records: [{ ...base, petId: 'missing' }] }));
  assert.throws(() => normalizeBackup({ ...backup, records: [{ ...base, photos: [{ src: 'https://example.org/photo' }] }] }));
});


import { calendarStats, monthGrid } from '../web/calendar.mjs';

test('calendar counts retained photos by shooting day, month and consecutive days', () => {
  const local = (day, month = 10) => new Date(2026, month, day, 12).toISOString();
  const records = [
    { ...base, taken: local(21), photos: [{}, { taken: local(22) }] },
    { ...base, taken: local(23), photos: [{}, {}] },
    { ...base, taken: local(3, 11) }
  ];
  const result = calendarStats(records, 2026);
  assert.equal(result.days.size, 4);
  assert.equal(result.longest, 3);
  assert.equal(result.photos, 5);
  assert.equal(result.months[10], 4);
  assert.equal(result.days.get('2026-11-23').length, 2);
  assert.equal(monthGrid('2026-11')[0].key, '2026-10-26');
  assert.equal(monthGrid('2026-11').length, 42);
});
