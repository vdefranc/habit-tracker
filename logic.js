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

// An unfinished today doesn't break the streak; it just isn't counted yet.
export function currentStreak(done, today) {
  let day = done[today] ? today : addDays(today, -1);
  let n = 0;
  while (done[day]) { n++; day = addDays(day, -1); }
  return n;
}

export function bestStreak(done) {
  let best = 0, run = 0, prev = null;
  for (const day of Object.keys(done).sort()) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

// Fraction of habits done on a day.
export function dayProgress(habits, day) {
  return habits.length ? habits.filter((h) => h.done[day]).length / habits.length : 0;
}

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
        if (v && /^\d{4}-\d{2}-\d{2}$/.test(k) && dayKey(toDate(k)) === k) done[k] = 1;
      }
      return {
        id,
        name: h.name.slice(0, 40),
        emoji: typeof h.emoji === 'string' ? h.emoji.slice(0, 16) : '⭐',
        color: COLORS.includes(h.color) ? h.color : COLORS[0],
        done,
      };
    }),
  };
}
