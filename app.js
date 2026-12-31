import { COLORS, addDays, bestStreak, currentStreak, dayKey, dayProgress, parseData, toDate } from './logic.js';

const KEY = 'habits-v1';
const EMOJIS = ['💪', '🏃', '🧘', '📚', '💧', '🥗', '😴', '🦷', '✍️', '🎸', '🧹', '💊', '🌳', '💻', '🗣️', '⭐'];
const HEAT_WEEKS = 18;
const $ = (id) => document.getElementById(id);

let data = load();
let today = dayKey(new Date());
let selected = today;
let editing = null; // habit being edited, or null when adding
let viewing = null; // habit open in the detail dialog
let draft = {};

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

function render() {
  $('date').textContent = fmt(selected, { weekday: 'long', month: 'long', day: 'numeric' });
  $('title').textContent = selected === today ? 'Today'
    : selected === addDays(today, -1) ? 'Yesterday' : fmt(selected, { weekday: 'long' });

  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  $('week').replaceChildren(...week.map((day) => {
    const p = dayProgress(data.habits, day);
    const b = el('button', {
      className: 'day',
      'aria-label': `${fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${Math.round(p * 100)}% done`,
      onclick: () => { selected = day; render(); },
    }, fmt(day, { weekday: 'short' }), ring(p, toDate(day).getDate()));
    if (day === selected) b.setAttribute('aria-current', 'date');
    return b;
  }));

  $('empty').hidden = data.habits.length > 0;
  $('habits').replaceChildren(...data.habits.map((h) => {
    const streak = currentStreak(h.done, today);
    const on = !!h.done[selected];
    return el('li', { className: 'habit', color: h.color },
      el('button', { className: 'info', 'aria-label': `${h.name}, ${streak} day streak. View history`, onclick: () => openDetail(h) },
        el('span', { className: 'emoji' }, h.emoji),
        el('span', { className: 'text' },
          el('span', { className: 'name' }, h.name),
          el('span', { className: 'sub' },
            ...week.map((d) => el('i', { className: 'dot' + (h.done[d] ? ' on' : '') })),
            el('span', { className: 'streak' }, streak ? `🔥 ${streak}` : '')))),
      el('button', { className: 'check', 'aria-pressed': String(on), 'aria-label': `${h.name} done`, onclick: () => toggle(h.id) },
        el('span', {}, '✓')));
  }));
}

function toggle(id) {
  const i = data.habits.findIndex((h) => h.id === id);
  const h = data.habits[i];
  if (h.done[selected]) delete h.done[selected];
  else h.done[selected] = 1;
  save();
  document.querySelectorAll('.check')[i].focus({ preventScroll: true });
}

function openEdit(habit) {
  editing = habit;
  draft = habit ? { emoji: habit.emoji, color: habit.color }
    : { emoji: EMOJIS[0], color: COLORS[data.habits.length % COLORS.length] };
  $('edit-title').textContent = habit ? 'Edit habit' : 'New habit';
  $('name').value = habit ? habit.name : '';
  $('name').setCustomValidity('');
  picker('emojis', EMOJIS, 'emoji');
  picker('colors', COLORS, 'color');
  $('edit').showModal();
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
  const total = Object.keys(h.done).length;
  $('stats').replaceChildren(...[
    [currentStreak(h.done, today), 'current streak'], [bestStreak(h.done), 'best streak'], [total, 'total days'],
  ].map(([n, label]) => el('div', {}, el('b', {}, String(n)), label)));

  // Columns are weeks starting Sunday; the last column holds today.
  const start = addDays(today, -toDate(today).getDay() - 7 * (HEAT_WEEKS - 1));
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
        className: [h.done[day] && 'on', day > today && 'future', day === today && 'today'].filter(Boolean).join(' '),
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
  else data.habits.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name, ...draft, done: {} });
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

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
