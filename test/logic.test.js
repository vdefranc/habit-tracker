import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EVERY_DAY, WEEKDAYS, addDays, consistency, dayKey, dayStreaks, parseData, tallyAll, weekResult, weekStart, weekStreaks,
} from '../logic.js';

const days = (...k) => Object.fromEntries(k.map((d) => [d, 1]));

test('day keys use local time and cross year and DST boundaries', () => {
  assert.equal(dayKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-07', 2), '2026-03-09');
  assert.equal(addDays('2026-11-02', -2), '2026-10-31');
});

const daily = (...k) => ({ days: EVERY_DAY, created: null, done: days(...k) });
const weekdays = (created, ...k) => ({ days: WEEKDAYS, created, done: days(...k) });
const MON = '2026-12-07'; // a Monday
const span = (from, n) => Array.from({ length: n }, (_, i) => addDays(from, i));

test('daily streak survives an unfinished today but not a missed yesterday', () => {
  const today = '2027-01-01';
  assert.equal(dayStreaks(daily('2026-12-30', '2026-12-31', today), today).current, 3);
  assert.equal(dayStreaks(daily('2026-12-30', '2026-12-31'), today).current, 2);
  assert.equal(dayStreaks(daily('2026-12-30'), today).current, 0);
  assert.equal(dayStreaks(daily(), today).current, 0);
  assert.deepEqual(dayStreaks(daily('2026-01-10', '2026-01-03', '2026-01-01', '2026-01-02'), today), { current: 0, best: 3 });
});

test('weeks start on Monday', () => {
  assert.equal(weekStart(MON), MON);
  assert.equal(weekStart('2026-12-13'), MON);
  assert.equal(weekStart('2026-12-14'), '2026-12-14');
});

test('a Mon-Fri habit skips weekends and hits the week with five days', () => {
  const h = weekdays(MON, ...span(MON, 5), ...span('2026-12-14', 2));
  assert.deepEqual(dayStreaks(h, '2026-12-16'), { current: 7, best: 7 });
  assert.equal(weekResult(h, MON, '2026-12-11').status, 'hit');
  assert.equal(weekResult(h, '2026-12-14', '2026-12-16').status, 'open');
  assert.equal(weekResult(h, '2026-12-14', '2026-12-17').status, 'missed');
  assert.deepEqual(weekStreaks(h, '2026-12-16'), { current: 1, best: 1, hits: 1, total: 1 });
  assert.deepEqual(weekStreaks(h, '2026-12-17'), { current: 0, best: 1, hits: 1, total: 2 });
});

test('the same five days are not a success for a daily habit', () => {
  assert.equal(weekResult(daily(...span(MON, 5)), MON, '2026-12-14').status, 'missed');
});

test('days before a habit existed are not held against it', () => {
  const h = weekdays('2026-12-10', '2026-12-10', '2026-12-11');
  assert.equal(weekResult(h, MON, '2026-12-12').status, 'hit');
  assert.equal(weekResult(h, '2026-11-30', '2026-12-12').status, 'none');
  assert.equal(consistency([h], 30, '2026-12-14'), 1);
  assert.equal(consistency([weekdays(MON)], 30, MON), null);
});

test('totals across habits only count scheduled days', () => {
  const sat = '2026-12-12';
  const habits = [weekdays(MON), { ...daily(sat), created: MON }];
  assert.deepEqual(tallyAll(habits, sat, sat, sat), { due: 1, done: 1 });
  assert.deepEqual(tallyAll(habits, MON, '2026-12-13', sat), { due: 12, done: 1 });
});

test('habits saved before schedules existed load as daily', () => {
  const at = new Date(2026, 11, 31, 12).getTime();
  const [h] = parseData(JSON.stringify({ habits: [{ id: `${at}-abc`, name: 'Old', done: {} }] })).habits;
  assert.deepEqual(h.days, EVERY_DAY);
  assert.equal(h.created, '2026-12-31');
  const [m] = parseData(JSON.stringify({ habits: [{ id: 'x', name: 'New', days: [5, 1, 9], created: MON }] })).habits;
  assert.deepEqual(m.days, [1, 5]);
  assert.equal(m.created, MON);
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
