import {
  COLORS, EVERY_DAY, WEEKDAYS, addDays, consistency, dayKey, dayStreaks, isScheduled, parseData,
  sameDays, tallyAll, toDate, weekResult, weekStart, weekStreaks,
} from './logic.js';

const KEY = 'habits-v1';
const EMOJIS = ['💪', '🏃', '🧘', '📚', '💧', '🥗', '😴', '🦷', '✍️', '🎸', '🧹', '💊', '🌳', '💻', '🗣️', '⭐'];
const HEAT_WEEKS = 18;
const RESULT_WEEKS = 8;
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const $ = (id) => document.getElementById(id);

let data = load();
let today = dayKey(new Date());
let selected = today;
let editing = null; // habit being edited, or null when adding
let viewing = null; // habit open in the detail dialog
let draft = {};
let pickedWeek = null; // week tapped in the results chart; null means this week

function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return { version: 1, habits: [] };
  try {
    return parseData(raw);
  } catch {
    localStorage.setItem(KEY + '-corrupt', raw); // keep it rather than overwrite it
    return { version: 1, habits: [] };
  }
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(data));
  render();
}

// Small DOM builder; text always goes through textContent, never HTML.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'color') node.style.setProperty('--c', v);
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
}

const fmt = (key, opts) => toDate(key).toLocaleDateString(undefined, opts);

function ring(progress, label) {
  const len = 2 * Math.PI * 16;
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16"/>${
    progress ? `<circle class="fill" cx="18" cy="18" r="16" stroke-dasharray="${progress * len} ${len}"/>` : ''
  }<text x="18" y="18">${label}</text></svg>`;
  return t.content;
}

const pct = (x) => `${Math.round(x * 100)}%`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const weekdayName = (d, style) => new Date(2023, 0, 1 + d, 12).toLocaleDateString(undefined, { weekday: style });

function scheduleLabel(days) {
  if (sameDays(days, EVERY_DAY)) return 'Every day';
  if (sameDays(days, WEEKDAYS)) return 'Mon–Fri';
  return WEEK_ORDER.filter((d) => days.includes(d)).map((d) => weekdayName(d, 'short')).join(', ');
}

function render() {
  const results = location.hash === '#/results';
  $('today-page').hidden = results;
  $('results-page').hidden = !results || !data.habits.length;
  $('empty').hidden = data.habits.length > 0;
  for (const [id, on] of [['nav-today', !results], ['nav-results', results]]) {
    if (on) $(id).setAttribute('aria-current', 'page');
    else $(id).removeAttribute('aria-current');
  }
  if (results) renderResults();
  else renderToday();
}

function renderToday() {
  $('date').textContent = fmt(selected, { weekday: 'long', month: 'long', day: 'numeric' });
  $('title').textContent = selected === today ? 'Today'
    : selected === addDays(today, -1) ? 'Yesterday' : fmt(selected, { weekday: 'long' });

  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  $('week').replaceChildren(...week.map((day) => {
    const { due, done } = tallyAll(data.habits, day, day, today);
    const b = el('button', {
      className: 'day',
      'aria-label': `${fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${due ? `${done} of ${due} done` : 'nothing due'}`,
      onclick: () => { selected = day; render(); },
    }, fmt(day, { weekday: 'short' }), ring(due ? done / due : 0, toDate(day).getDate()));
    if (day === selected) b.setAttribute('aria-current', 'date');
    return b;
  }));

  const row = (h, due) => {
    const streak = dayStreaks(h, today).current;
    const on = !!h.done[selected];
    const li = el('li', { className: 'habit' + (due ? '' : ' rest'), color: h.color },
      el('button', { className: 'info', 'aria-label': `${h.name}, ${plural(streak, 'day')} streak. View history`, onclick: () => openDetail(h) },
        el('span', { className: 'emoji' }, h.emoji),
        el('span', { className: 'text' },
          el('span', { className: 'name' }, h.name),
          el('span', { className: 'sub' },
            ...week.map((d) => el('i', { className: 'dot' + (h.done[d] ? ' on' : isScheduled(h, d) ? '' : ' off') })),
            el('span', { className: 'streak' }, streak ? `🔥 ${streak}` : '')))));
    li.append(due
      ? el('button', { className: 'check', 'data-id': h.id, 'aria-pressed': String(on), 'aria-label': `${h.name} done`, onclick: () => toggle(h.id) },
        el('span', {}, '✓'))
      : el('span', { className: 'sched' }, scheduleLabel(h.days)));
    return li;
  };
  const due = data.habits.filter((h) => isScheduled(h, selected));
  const rest = data.habits.filter((h) => !due.includes(h));
  $('habits').replaceChildren(...due.map((h) => row(h, true)));
  $('rest').replaceChildren(...rest.map((h) => row(h, false)));
  $('rest-title').hidden = !rest.length;
}

function renderResults() {
  $('date').textContent = 'How you’re sticking to it';
  $('title').textContent = 'Results';
  const { habits } = data;
  const thisWeek = weekStart(today);
  const weeks = Array.from({ length: RESULT_WEEKS }, (_, i) => addDays(thisWeek, 7 * (i - RESULT_WEEKS + 1)));
  if (!weeks.includes(pickedWeek)) pickedWeek = null;

  const now = tallyAll(habits, thisWeek, addDays(thisWeek, 6), today);
  const month = consistency(habits, 30, today);
  $('summary').replaceChildren(
    ring(now.due ? now.done / now.due : 0, `${now.done}/${now.due}`),
    el('div', {}, el('b', {}, 'This week'), `${now.done} of ${now.due} check-ins done`),
    el('div', {}, el('b', {}, month === null ? '–' : pct(month)), 'kept, last 30 days'));

  const shown = pickedWeek || thisWeek;
  const describe = (w, t) => `${w === thisWeek ? 'This week so far' : `Week of ${fmt(w, { month: 'short', day: 'numeric' })}`}: ${
    t.due ? `${t.done} of ${t.due} (${pct(t.done / t.due)})` : 'nothing due'}`;
  const totals = weeks.map((w) => tallyAll(habits, w, addDays(w, 6), today));
  $('trend-label').textContent = describe(shown, totals[weeks.indexOf(shown)]);
  $('trend').replaceChildren(...weeks.map((w, i) => {
    const t = totals[i];
    const bar = el('i');
    bar.style.height = t.due ? pct(t.done / t.due) : '0';
    return el('button', {
      'aria-label': describe(w, t),
      'aria-pressed': String(w === shown),
      onclick: () => { pickedWeek = w; render(); $('trend').children[i].focus({ preventScroll: true }); },
    }, el('span', { className: 'track' }, bar), fmt(w, { month: 'numeric', day: 'numeric' }));
  }));

  $('results').replaceChildren(...habits.map((h) => {
    const ws = weekStreaks(h, today);
    const kept = consistency([h], 30, today);
    return el('li', { color: h.color }, el('button', { className: 'result', onclick: () => openDetail(h) },
      el('span', { className: 'result-top' },
        el('span', { className: 'emoji' }, h.emoji),
        el('span', { className: 'text' },
          el('span', { className: 'name' }, h.name),
          el('span', { className: 'sub' }, `${scheduleLabel(h.days)} · ${kept === null ? 'just started' : `${pct(kept)} kept`}`)),
        el('span', { className: 'week-streak' }, el('b', {}, `${ws.current ? '🔥 ' : ''}${ws.current}`), 'week streak')),
      el('span', { className: 'weeks' }, ...weeks.map((w) => {
        const r = weekResult(h, w, today);
        const cell = el('span', {
          className: `wk ${r.status}${w === thisWeek ? ' now' : ''}`,
          role: 'img',
          'aria-label': `Week of ${fmt(w, { month: 'short', day: 'numeric' })}: ${r.due ? `${r.done} of ${r.due}` : 'nothing due'}`,
        }, r.status === 'hit' ? '✓' : r.due ? `${r.done}/${r.due}` : '');
        cell.style.setProperty('--p', r.due ? pct(r.done / r.due) : '0%');
        return cell;
      }))));
  }));
}

function toggle(id) {
  const h = data.habits.find((x) => x.id === id);
  if (h.done[selected]) delete h.done[selected];
  else h.done[selected] = 1;
  save();
  [...document.querySelectorAll('.check')].find((b) => b.dataset.id === id)?.focus({ preventScroll: true });
}

function openEdit(habit) {
  editing = habit;
  draft = habit ? { emoji: habit.emoji, color: habit.color, days: habit.days }
    : { emoji: EMOJIS[0], color: COLORS[data.habits.length % COLORS.length], days: EVERY_DAY };
  $('edit-title').textContent = habit ? 'Edit habit' : 'New habit';
  $('name').value = habit ? habit.name : '';
  $('name').setCustomValidity('');
  picker('emojis', EMOJIS, 'emoji');
  picker('colors', COLORS, 'color');
  renderDays();
  $('edit').showModal();
}

function renderDays() {
  const set = (days, selector) => {
    draft.days = days;
    renderDays();
    $('schedule').querySelector(selector).focus();
  };
  $('schedule').replaceChildren(
    el('div', { className: 'presets' }, ...[['Every day', EVERY_DAY], ['Mon–Fri', WEEKDAYS]].map(([label, days], i) => el('button', {
      type: 'button', 'aria-pressed': String(sameDays(draft.days, days)), onclick: () => set(days, `.presets button:nth-child(${i + 1})`),
    }, label))),
    el('div', { className: 'weekdays' }, ...WEEK_ORDER.map((d, i) => el('button', {
      type: 'button',
      'aria-label': weekdayName(d, 'long'),
      'aria-pressed': String(draft.days.includes(d)),
      onclick: () => {
        const days = EVERY_DAY.filter((x) => (x === d) !== draft.days.includes(x));
        if (days.length) set(days, `.weekdays button:nth-child(${i + 1})`); // keep at least one day
      },
    }, weekdayName(d, 'narrow')))));
}

function picker(id, options, field) {
  $(id).replaceChildren(...options.map((o, i) => {
    const b = el('button', {
      type: 'button',
      'aria-pressed': String(draft[field] === o),
      onclick: () => {
        draft[field] = o;
        for (const x of $(id).children) x.setAttribute('aria-pressed', String(x === b));
      },
    });
    if (field === 'color') {
      b.style.setProperty('--c', o);
      b.setAttribute('aria-label', `Color ${i + 1}`);
    } else b.textContent = o;
    return b;
  }));
}

function openDetail(h) {
  viewing = h;
  $('detail-title').textContent = `${h.emoji} ${h.name}`;
  $('delete').textContent = 'Delete';
  $('detail-schedule').textContent = scheduleLabel(h.days);
  const days = dayStreaks(h, today);
  const wks = weekStreaks(h, today);
  $('stats').replaceChildren(...[
    [days.current, 'day streak'], [days.best, 'best day streak'],
    [wks.current, 'week streak'], [`${wks.hits}/${wks.total}`, 'weeks hit'],
  ].map(([n, label]) => el('div', {}, el('b', {}, String(n)), label)));

  // Columns are weeks starting Monday; the last column holds today.
  const start = addDays(weekStart(today), -7 * (HEAT_WEEKS - 1));
  const cells = [];
  let lastMonth = null, lastLabel = -9;
  for (let w = 0; w < HEAT_WEEKS; w++) {
    const first = addDays(start, w * 7);
    const month = first.slice(0, 7);
    const show = month !== lastMonth && w - lastLabel > 2 && w < HEAT_WEEKS - 1;
    if (show) { lastLabel = w; lastMonth = month; }
    cells.push(el('span', {}, show ? fmt(first, { month: 'short' }) : ''));
    for (let d = 0; d < 7; d++) {
      const day = addDays(first, d);
      cells.push(el('i', {
        className: [h.done[day] ? 'on' : !isScheduled(h, day) && 'off', day > today && 'future', day === today && 'today'].filter(Boolean).join(' '),
      }));
    }
  }
  $('heat').style.setProperty('--c', h.color);
  $('heat').setAttribute('aria-label', `Last ${HEAT_WEEKS} weeks of history`);
  $('heat').replaceChildren(...cells);
  $('detail').showModal();
}

$('add').onclick = () => openEdit(null);
$('menu').onclick = () => { $('backup-msg').textContent = ''; $('backup').showModal(); };
document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
document.querySelectorAll('dialog').forEach((d) => {
  d.addEventListener('click', (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) d.close();
  });
});

$('name').oninput = () => $('name').setCustomValidity('');
$('edit').querySelector('form').onsubmit = (e) => {
  const name = $('name').value.trim();
  if (!name) {
    e.preventDefault();
    $('name').setCustomValidity('Give your habit a name');
    $('name').reportValidity();
    return;
  }
  if (editing) Object.assign(editing, draft, { name });
  else data.habits.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name, ...draft, created: today, done: {} });
  save();
  navigator.storage?.persist?.(); // ask the browser not to evict our data
};

$('edit-btn').onclick = () => { $('detail').close(); openEdit(viewing); };
$('delete').onclick = () => {
  if ($('delete').textContent === 'Delete') { $('delete').textContent = 'Really delete?'; return; }
  data.habits = data.habits.filter((h) => h !== viewing);
  $('detail').close();
  save();
};

$('export').onclick = async () => {
  const file = new File([JSON.stringify(data, null, 2)], `habits-${today}.json`, { type: 'application/json' });
  // iOS home-screen apps handle downloads poorly, so prefer the share sheet on touch devices.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (err) { if (err.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  el('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const [file] = $('file').files;
  $('file').value = '';
  if (!file) return;
  try {
    const restored = parseData(await file.text());
    // Merge, so restoring an old file never loses newer check-ins.
    for (const h of restored.habits) {
      const mine = data.habits.find((x) => x.id === h.id);
      if (mine) Object.assign(mine.done, h.done);
      else data.habits.push(h);
    }
    save();
    $('backup-msg').textContent = `Restored ${restored.habits.length} habit${restored.habits.length === 1 ? '' : 's'}.`;
  } catch {
    $('backup-msg').textContent = "That file isn't a habits backup.";
  }
};

// The app can stay open for days on a phone: roll over to the new day.
function checkDay() {
  const now = dayKey(new Date());
  if (now === today) return;
  if (selected === today || selected < addDays(now, -6)) selected = now;
  today = now;
  render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
setInterval(checkDay, 30000);

window.addEventListener('hashchange', () => { pickedWeek = null; render(); scrollTo(0, 0); });

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
