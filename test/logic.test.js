import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, bestStreak, currentStreak, dayKey, dayProgress, parseData } from '../logic.js';

const days = (...k) => Object.fromEntries(k.map((d) => [d, 1]));

test('day keys use local time and cross year and DST boundaries', () => {
  assert.equal(dayKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-07', 2), '2026-03-09');
  assert.equal(addDays('2026-11-02', -2), '2026-10-31');
});

test('current streak survives an unfinished today but not a missed yesterday', () => {
  assert.equal(currentStreak(days('2026-12-30', '2026-12-31', '2027-01-01'), '2027-01-01'), 3);
  assert.equal(currentStreak(days('2026-12-30', '2026-12-31'), '2027-01-01'), 2);
  assert.equal(currentStreak(days('2026-12-30'), '2027-01-01'), 0);
  assert.equal(currentStreak({}, '2027-01-01'), 0);
});

test('best streak finds the longest run regardless of key order', () => {
  assert.equal(bestStreak(days('2026-01-10', '2026-01-03', '2026-01-01', '2026-01-02')), 3);
  assert.equal(bestStreak({}), 0);
});

test('day progress', () => {
  assert.equal(dayProgress([], '2026-01-01'), 0);
  assert.equal(dayProgress([{ done: days('2026-01-01') }, { done: {} }], '2026-01-01'), 0.5);
});

test('parseData cleans good data and rejects bad data', () => {
  const { habits } = parseData(JSON.stringify({ habits: [
    { id: 'a', name: 'Run', emoji: '🏃', color: 'url(x)', done: { '2026-01-01': 1, '2026-02-31': 1, junk: 1 } },
    { id: 'a', name: 'Read' },
  ] }));
  assert.deepEqual(habits[0].done, days('2026-01-01'));
  assert.match(habits[0].color, /^#/);
  assert.notEqual(habits[0].id, habits[1].id);
  assert.throws(() => parseData('{}'));
  assert.throws(() => parseData('nope'));
});
