// Pure date/streak/data helpers. Days are local-time 'YYYY-MM-DD' strings.
export const COLORS = ['#7c6cff', '#2f9bff', '#12b5a5', '#3fb950', '#e8a317', '#f4743b', '#ee5396', '#a970d8'];

export function dayKey(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Noon avoids daylight-saving edge cases.
export function toDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(key, n) {
  const d = toDate(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

// Weekdays use Date.getDay() numbers: 0 = Sunday ... 6 = Saturday.
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
export const WEEKDAYS = [1, 2, 3, 4, 5];

export const sameDays = (a, b) => a.length === b.length && a.every((d) => b.includes(d));
export const isScheduled = (h, day) => h.days.includes(toDate(day).getDay());

// Weeks run Monday to Sunday and are identified by their Monday.
export const weekStart = (day) => addDays(day, -((toDate(day).getDay() + 6) % 7));

// A habit counts from the day it was added, or earlier if days were filled in.
export function startOf(h, today) {
  return [h.created, ...Object.keys(h.done)].filter(Boolean).sort()[0] || today;
}

// Only scheduled days count, and an unfinished today is still open, not missed.
export function dayStreaks(h, today) {
  let current = 0, best = 0;
  for (let day = startOf(h, today); day <= today; day = addDays(day, 1)) {
    if (!isScheduled(h, day)) continue;
    if (h.done[day]) best = Math.max(best, ++current);
    else if (day !== today) current = 0;
  }
  return { current, best };
}

// Check-ins done vs. due from one day to another, both inclusive.
export function tally(h, from, to, today) {
  const start = startOf(h, today);
  let due = 0, done = 0, missed = 0;
  for (let day = from < start ? start : from; day <= to; day = addDays(day, 1)) {
    if (!isScheduled(h, day)) continue;
    due++;
    if (h.done[day]) done++;
    else if (day < today) missed++;
  }
  return { due, done, missed };
}

// status: 'hit' (every scheduled day done), 'missed', 'open' (still possible)
// or 'none' (nothing was due, e.g. before the habit existed).
export function weekResult(h, monday, today) {
  const t = tally(h, monday, addDays(monday, 6), today);
  const status = !t.due ? 'none' : t.done === t.due ? 'hit' : t.missed ? 'missed' : 'open';
  return { ...t, status };
}

export function weekStreaks(h, today) {
  let current = 0, best = 0, hits = 0, total = 0;
  for (let w = weekStart(startOf(h, today)); w <= today; w = addDays(w, 7)) {
    const { status } = weekResult(h, w, today);
    if (status === 'hit') { hits++; total++; best = Math.max(best, ++current); }
    if (status === 'missed') { total++; current = 0; }
  }
  return { current, best, hits, total };
}

// Share of past check-ins kept over the last n days; null if none were due yet.
export function consistency(habits, n, today) {
  let done = 0, missed = 0;
  for (const h of habits) {
    const t = tally(h, addDays(today, 1 - n), today, today);
    done += t.done;
    missed += t.missed;
  }
  return done + missed ? done / (done + missed) : null;
}

// Combined tally for every habit.
export function tallyAll(habits, from, to, today) {
  const sum = { due: 0, done: 0 };
  for (const h of habits) {
    const t = tally(h, from, to, today);
    sum.due += t.due;
    sum.done += t.done;
  }
  return sum;
}

function cleanDays(days) {
  const ok = Array.isArray(days) ? EVERY_DAY.filter((d) => days.includes(d)) : [];
  return ok.length ? ok : EVERY_DAY; // habits saved before schedules existed are daily
}

function cleanCreated(h) {
  if (isDayKey(h.created)) return h.created;
  const stamp = /^(\d{13})-/.exec(h.id); // older habits only have the time in their id
  return stamp ? dayKey(new Date(Number(stamp[1]))) : null;
}

const isDayKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && dayKey(toDate(k)) === k;

// Validates stored or imported data; throws if it isn't a habit list.
export function parseData(text) {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.habits)) throw new Error('Not a habits backup');
  const ids = new Set();
  return {
    version: 1,
    habits: data.habits.map((h, i) => {
      if (!h || typeof h.name !== 'string') throw new Error('Not a habits backup');
      let id = typeof h.id === 'string' && h.id ? h.id : `h${i}`;
      while (ids.has(id)) id += '-';
      ids.add(id);
      const done = {};
      for (const [k, v] of Object.entries(h.done || {})) {
        if (v && isDayKey(k)) done[k] = 1;
      }
      return {
        id,
        name: h.name.slice(0, 40),
        emoji: typeof h.emoji === 'string' ? h.emoji.slice(0, 16) : '⭐',
        color: COLORS.includes(h.color) ? h.color : COLORS[0],
        days: cleanDays(h.days),
        created: cleanCreated(h),
        done,
      };
    }),
  };
}
