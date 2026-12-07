(() => {
'use strict';
const KEY = 'seventyfive.v1';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- dates ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => ymd(new Date());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayDiff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const fmtDate = (s, o) => parse(s).toLocaleDateString(undefined, o || { weekday: 'short', month: 'short', day: 'numeric' });

/* ---------- presets ---------- */
const hardTasks = () => [
  { id: uid(), label: 'Workout #1', hint: '45 minutes', type: 'check' },
  { id: uid(), label: 'Workout #2 — outdoors', hint: '45 minutes, outside, rain or shine', type: 'check' },
  { id: uid(), label: 'Follow your diet', hint: 'No cheat meals', type: 'check' },
  { id: uid(), label: 'No alcohol', hint: '', type: 'check' },
  { id: uid(), label: 'Drink a gallon of water', hint: '1 gallon = 16 cups', type: 'counter', target: 16, unit: 'cups', step: 1, required: true },
  { id: uid(), label: 'Read 10 pages', hint: 'Nonfiction, no audiobooks', type: 'check' },
  { id: uid(), label: 'Progress photo', hint: '', type: 'check' },
];
const softTasks = () => [
  { id: uid(), label: 'Workout', hint: '45 minutes', type: 'check', restable: true },
  { id: uid(), label: 'Eat well', hint: 'Mostly whole foods, no stress', type: 'check' },
  { id: uid(), label: 'Alcohol only if social', hint: 'Skip it on regular nights', type: 'check' },
  { id: uid(), label: 'Drink 3 liters of water', hint: '3 L ≈ 12 glasses', type: 'counter', target: 12, unit: 'glasses', step: 1, required: true },
  { id: uid(), label: 'Read 10 pages', hint: '', type: 'check' },
];
const PRESETS = [
  { id: 'hard75', cls: 'hard', name: '75 Hard', length: 75, badge: '75 DAYS', strict: true, restDays: false,
    blurb: 'The original. Two workouts, no cheat meals, no excuses.',
    rules: ['Two 45-minute workouts every day, and one must be outdoors', 'Follow a diet of your choice, with no cheat meals', 'No alcohol', 'Drink 1 gallon of water (16 cups)', 'Read 10 pages of nonfiction', 'Take a progress photo'],
    note: 'Miss a single task and you restart at Day 1. That is the whole point.', tasks: hardTasks },
  { id: 'soft75', cls: 'soft', name: '75 Soft', length: 75, badge: '75 DAYS', strict: false, restDays: true,
    blurb: 'The gentler version. Steady habits with room to breathe.',
    rules: ['One 45-minute workout a day, with one rest day each week', 'Eat well and keep it balanced', 'Alcohol only on social occasions', 'Drink 3 liters of water (about 12 glasses)', 'Read 10 pages'],
    note: 'No harsh reset. Miss a day and just pick it back up. You can turn on strict mode if you want the pressure.', tasks: softTasks },
  { id: 'hard30', cls: 'thirty', name: '30 Hard', length: 30, badge: '30 DAYS', strict: true, restDays: false,
    blurb: 'All the 75 Hard rules, in a month-sized bite.',
    rules: ['Two 45-minute workouts every day, and one must be outdoors', 'Follow a diet of your choice, with no cheat meals', 'No alcohol', 'Drink 1 gallon of water (16 cups)', 'Read 10 pages of nonfiction', 'Take a progress photo'],
    note: 'Miss a single task and you restart at Day 1.', tasks: hardTasks },
];
const SUGGEST = [
  { label: 'Steps', hint: 'Optional counter', type: 'counter', target: 10000, unit: 'steps', step: 1000, required: false },
  { label: 'Meditate', hint: '10 minutes', type: 'check' },
  { label: 'Stretch', hint: '10 minutes', type: 'check' },
  { label: 'Journal', hint: '', type: 'check' },
  { label: 'Take vitamins', hint: '', type: 'check' },
  { label: 'No sugar', hint: '', type: 'check' },
  { label: 'Sleep by 10:30', hint: '', type: 'check' },
  { label: 'Cold shower', hint: '', type: 'check' },
];

/* ---------- state ---------- */
const blank = () => ({ v: 1, challenge: null, history: [] });
let S = load();
function load() {
  try { const r = localStorage.getItem(KEY); if (r) { const o = JSON.parse(r); if (o && o.v) return o; } } catch (e) {}
  return blank();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save — storage is full or blocked.'); } }
let lastKey = '';
const ui = { tab: 'today', screen: null, viewDay: null, draft: null, sheet: null, just: null, bump: null };

/* ---------- challenge logic ---------- */
const dayNum = c => dayDiff(c.startDate, todayStr()) + 1;
const emptyDay = () => ({ done: {}, counts: {}, rest: false });
const getDay = (c, n) => c.days[n] || emptyDay();
const ensureDay = (c, n) => c.days[n] || (c.days[n] = emptyDay());
const isReq = t => t.type === 'check' || !!t.required;
const skipped = (c, d, t) => c.restDays && d.rest && t.restable;
const taskDone = (t, d) => t.type === 'check' ? !!d.done[t.id] : (t.target > 0 && (d.counts[t.id] || 0) >= t.target);
function dayStat(c, n) {
  const d = getDay(c, n);
  const req = c.tasks.filter(t => isReq(t) && !skipped(c, d, t));
  const done = req.filter(t => taskDone(t, d)).length;
  const touched = done > 0 || req.some(t => t.type === 'counter' && (d.counts[t.id] || 0) > 0);
  const status = (req.length === 0 || done === req.length) ? 'complete' : touched ? 'partial' : 'empty';
  return { done, total: req.length, status, d };
}
const lastDay = c => Math.min(dayNum(c), c.length);
function streaks(c) {
  const dn = dayNum(c), last = Math.min(dn, c.length);
  let best = 0, run = 0, complete = 0;
  for (let n = 1; n <= last; n++) {
    if (dayStat(c, n).status === 'complete') { run++; complete++; best = Math.max(best, run); } else if (n < dn || n > last) run = 0; else run = 0;
  }
  let cur = 0, n = last;
  if (n === dn && dayStat(c, n).status !== 'complete') n--;
  while (n >= 1 && dayStat(c, n).status === 'complete') { cur++; n--; }
  return { cur, best, complete };
}
function firstMiss(c) {
  if (!c.strict) return null;
  const dn = dayNum(c);
  if (dn > c.length) return null;
  for (let n = 1; n < dn; n++) if (dayStat(c, n).status !== 'complete' && !(c.dismissed || []).includes(n)) return n;
  return null;
}
function archive(c, outcome) {
  const s = streaks(c);
  S.history.unshift({ name: c.name, attempt: c.attempt || 1, startDate: c.startDate, length: c.length, daysComplete: s.complete, best: s.best, outcome, endedOn: todayStr() });
  S.history = S.history.slice(0, 30);
}
function restart() {
  const c = S.challenge;
  archive(c, 'restarted');
  S.challenge = { ...c, tasks: JSON.parse(JSON.stringify(c.tasks)), days: {}, dismissed: [], startDate: todayStr(), attempt: (c.attempt || 1) + 1 };
  ui.viewDay = null; ui.tab = 'today';
  save(); render();
  toast('Fresh start. Day 1, let’s go.');
}

/* ---------- toast / sheets ---------- */
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
let sheetOpen = false;
function openSheet(s) { ui.sheet = s; renderSheet(); }
function closeSheet() { ui.sheet = null; renderSheet(); }
const ICON = {
  back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 11-11-3-3L5 16z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>',
  flame: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c1 4.2 5.2 5.6 5.2 10.2a5.2 5.2 0 0 1-10.4 0c0-2.2 1.1-3.6 2.2-4.6.1 2 .9 3 2 3.2C10.3 7.6 10.6 4.6 12 2z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
};
function renderSheet() {
  const root = $('#sheet'), s = ui.sheet;
  if (!s) { root.hidden = true; root.innerHTML = ''; sheetOpen = false; return; }
  root.hidden = false;
  root.className = 'sheet-root' + (sheetOpen ? ' still' : '');
  root.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${sheetBody(s)}</div>`;
  sheetOpen = true;
  const f = root.querySelector('[data-autofocus]'); if (f) setTimeout(() => f.focus(), 60);
}
function sheetBody(s) {
  if (s.type === 'confirm') return `<h2>${esc(s.title)}</h2><p class="sub">${esc(s.body)}</p>
    <div class="btns"><button class="btn ${s.danger ? 'danger' : ''}" data-act="sheet-ok">${esc(s.ok || 'Confirm')}</button><button class="btn ghost" data-act="sheet-close">Cancel</button></div>`;
  if (s.type === 'celebrate') return `<div class="celebrate"><div class="big">🎉</div><h2 style="margin-top:8px">${esc(s.title)}</h2><p class="sub">${esc(s.body)}</p>
    <div class="btns"><button class="btn gold" data-act="sheet-close">${esc(s.ok || 'Keep it going')}</button></div></div>`;
  if (s.type === 'count') return `<h2>${esc(s.label)}</h2><p class="sub">Set the exact amount${s.unit ? ' (' + esc(s.unit) + ')' : ''}.</p>
    <div class="field mt"><input class="input" id="countval" type="number" inputmode="numeric" min="0" value="${s.value}" data-autofocus></div>
    <div class="btns"><button class="btn" data-act="count-save">Save</button><button class="btn ghost" data-act="sheet-close">Cancel</button></div>`;
  if (s.type === 'task') {
    const t = s.t, rest = ui.draft && ui.draft.restDays;
    return `<h2>${s.idx < 0 ? 'Add a task' : 'Edit task'}</h2>
    <div class="field mt"><label for="t-label">Task</label><input class="input" id="t-label" value="${esc(t.label)}" maxlength="60" placeholder="e.g. Walk the dog" ${s.idx < 0 ? 'data-autofocus' : ''}></div>
    <div class="field"><label for="t-hint">Small note (optional)</label><input class="input" id="t-hint" value="${esc(t.hint)}" maxlength="70" placeholder="e.g. 30 minutes"></div>
    <div class="field"><span class="label">Type</span><div class="seg"><button data-act="t-type" data-v="check" class="${t.type === 'check' ? 'on' : ''}">Checkbox</button><button data-act="t-type" data-v="counter" class="${t.type === 'counter' ? 'on' : ''}">Counter</button></div></div>
    ${t.type === 'counter' ? `
      <div class="row2"><div class="field"><label for="t-target">Goal</label><input class="input" id="t-target" type="number" inputmode="numeric" min="0" value="${t.target ?? 0}"></div>
      <div class="field"><label for="t-unit">Unit</label><input class="input" id="t-unit" value="${esc(t.unit || '')}" maxlength="14" placeholder="glasses"></div></div>
      <div class="field"><label for="t-step">Each tap adds</label><input class="input" id="t-step" type="number" inputmode="numeric" min="1" value="${t.step || 1}"></div>
      <button class="toggle" data-act="t-flag" data-k="required"><span><b>Counts toward finishing the day</b><small>Turn off to just track it (like steps).</small></span><i class="switch ${t.required ? 'on' : ''}"></i></button>` : ''}
    ${rest ? `<button class="toggle" data-act="t-flag" data-k="restable"><span><b>Skip on rest days</b><small>Workouts usually go here.</small></span><i class="switch ${t.restable ? 'on' : ''}"></i></button>` : ''}
    <div class="btns"><button class="btn" data-act="task-save">${s.idx < 0 ? 'Add task' : 'Save task'}</button><button class="btn ghost" data-act="sheet-close">Cancel</button></div>`;
  }
  if (s.type === 'export') return `<h2>Your backup</h2><p class="sub">Copy this text and keep it somewhere safe (Notes, email to yourself). Use Import to restore it.</p>
    <div class="field mt"><textarea class="input" id="exptext" readonly>${esc(s.text)}</textarea></div>
    <div class="btns"><button class="btn" data-act="copy-backup">Copy text</button><button class="btn ghost" data-act="sheet-close">Done</button></div>`;
  if (s.type === 'import') return `<h2>Import a backup</h2><p class="sub">Choose a backup file, or paste the backup text. This replaces what’s on this phone.</p>
    <div class="field mt"><input class="input" id="impfile" type="file" accept=".json,application/json"></div>
    <div class="field"><textarea class="input" id="imptext" placeholder="…or paste backup text here"></textarea></div>
    <div class="btns"><button class="btn" data-act="import-go">Import</button><button class="btn ghost" data-act="sheet-close">Cancel</button></div>`;
  if (s.type === 'install') return `<h2>Add to home screen</h2>
    <div class="card" style="margin-top:12px"><b>iPhone (Safari)</b><p class="small" style="margin-top:6px">Tap the Share button, scroll down, tap “Add to Home Screen”, then “Add”.</p></div>
    <div class="card" style="margin-top:12px"><b>Android (Chrome)</b><p class="small" style="margin-top:6px">Tap the ⋮ menu, then “Install app” or “Add to Home screen”.</p></div>
    <div class="btns"><button class="btn ghost" data-act="sheet-close">Close</button></div>`;
  return '';
}

/* ---------- views ---------- */
function render() {
  const c = S.challenge;
  const app = $('#app'), tabs = $('#tabs');
  let html, showTabs = true;
  if (ui.screen === 'setup' && ui.draft) { html = viewSetup(); showTabs = false; }
  else if (!c || ui.screen === 'picker') { html = viewPicker(); showTabs = false; }
  else if (ui.tab === 'progress') html = viewProgress();
  else if (ui.tab === 'settings') html = viewSettings();
  else html = viewToday();
  const key = ui.screen === 'setup' ? 'setup' : (!c || ui.screen === 'picker') ? 'picker' : ui.tab + ':' + ui.viewDay;
  app.innerHTML = `<div class="screen ${key === lastKey ? '' : 'enter'}">${html}</div>`; lastKey = key;
  tabs.hidden = !showTabs;
  if (showTabs) tabs.innerHTML = `<div class="in">
    ${tabBtn('today', 'Today', '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>')}
    ${tabBtn('progress', 'Progress', '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>')}
    ${tabBtn('settings', 'Challenge', '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>')}</div>`;
  ui.just = null; ui.bump = null;
}
const tabBtn = (id, label, svg) => `<button data-act="tab" data-id="${id}" class="${ui.tab === id ? 'on' : ''}" aria-label="${label}"><svg viewBox="0 0 24 24">${svg}</svg>${label}</button>`;

function viewPicker() {
  const c = S.challenge;
  return `
  <div class="topbar">${c ? `<button class="back" data-act="cancel-picker">${ICON.back} Back</button>` : '<span class="eyebrow">Daily challenge tracker</span>'}<span></span></div>
  <h1 class="title">${c ? 'Start a new challenge' : 'Choose your challenge'}</h1>
  <div class="gold-rule"></div>
  <p class="sub" style="margin-bottom:20px">Pick a plan to see its rules. You can tweak every task before you begin.</p>
  <div class="stack">
    ${PRESETS.map(p => `<button class="card preset ${p.cls}" data-act="pick" data-id="${p.id}">
      <span class="badge ${p.cls === 'thirty' ? 'gold' : ''}">${p.badge}</span>
      <h3>${p.name}</h3><p>${p.blurb}</p><span class="go">See the rules →</span></button>`).join('')}
    <button class="card preset custom" data-act="pick" data-id="custom"><h3>Custom</h3><p>Name it, set the length, and build your own daily list.</p><span class="go">Build your own →</span></button>
  </div>
  <p class="about">Your progress is saved on this phone only.</p>`;
}

function draftFromPreset(id) {
  if (id === 'custom') return { mode: 'new', presetId: 'custom', name: '', length: 30, startDate: todayStr(), strict: false, restDays: false,
    tasks: [{ id: uid(), label: '', hint: '', type: 'check' }].slice(1) };
  const p = PRESETS.find(x => x.id === id);
  return { mode: 'new', presetId: id, name: p.name, length: p.length, startDate: todayStr(), strict: p.strict, restDays: p.restDays, tasks: p.tasks() };
}
const taskSummary = t => t.type === 'counter' ? `${t.target ? 'Goal ' + t.target.toLocaleString() + ' ' + (t.unit || '') : 'Tracking only'}${isReq(t) ? '' : ' · optional'}` : (t.hint || 'Checkbox');

function viewSetup() {
  const d = ui.draft, p = PRESETS.find(x => x.id === d.presetId), isNew = d.mode === 'new';
  return `
  <div class="topbar"><button class="back" data-act="back-setup">${ICON.back} Back</button><span></span></div>
  <span class="eyebrow">${isNew ? (p ? 'The rules' : 'Custom challenge') : 'Edit challenge'}</span>
  <h1 class="title">${esc(d.name || (p ? p.name : 'Your challenge'))}</h1>
  <div class="gold-rule"></div>
  ${p && isNew ? `<div class="card rules"><b>What you’re signing up for</b><ul>${p.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul><div class="note">${esc(p.note)}</div></div>` : ''}
  <div class="section-h"><h2>Details</h2></div>
  <div class="field"><label for="f-name">Name</label><input class="input" id="f-name" data-bind="name" value="${esc(d.name)}" maxlength="40" placeholder="My 30 day reset"></div>
  <div class="field"><label for="f-length">Length (days)</label>
    <input class="input" id="f-length" data-bind="length" type="number" inputmode="numeric" min="1" max="365" value="${esc(d.length)}">
    <div class="chips" style="margin-top:6px">${[14, 21, 30, 50, 75, 100].map(n => `<button class="chip ${+d.length === n ? 'on' : ''}" data-act="len" data-v="${n}">${n}</button>`).join('')}</div></div>
  ${isNew ? `<div class="field"><label for="f-start">Start date</label><input class="input" id="f-start" data-bind="startDate" type="date" min="${todayStr()}" value="${esc(d.startDate)}"></div>` : ''}
  <button class="toggle" data-act="flag" data-k="strict"><span><b>Strict mode</b><small>If you miss a day, I’ll offer to restart you at Day 1.</small></span><i class="switch ${d.strict ? 'on' : ''}"></i></button>
  <hr class="soft">
  <button class="toggle" data-act="flag" data-k="restDays"><span><b>Weekly rest day</b><small>One day each week where “skip on rest day” tasks don’t count.</small></span><i class="switch ${d.restDays ? 'on' : ''}"></i></button>
  <div class="section-h"><h2>Daily tasks</h2><span class="small">${d.tasks.length} task${d.tasks.length === 1 ? '' : 's'}</span></div>
  <div class="tlist">
    ${d.tasks.length ? d.tasks.map((t, i) => `<div class="trow"><div class="tx"><b>${esc(t.label)}</b><small>${esc(taskSummary(t))}${d.restDays && t.restable ? ' · rest-day skip' : ''}</small></div>
      <button class="ibtn" data-act="t-up" data-i="${i}" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
      <button class="ibtn" data-act="t-down" data-i="${i}" aria-label="Move down" ${i === d.tasks.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
      <button class="ibtn" data-act="t-edit" data-i="${i}" aria-label="Edit">${ICON.edit}</button>
      <button class="ibtn del" data-act="t-del" data-i="${i}" aria-label="Remove">${ICON.trash}</button></div>`).join('')
      : '<div class="empty card">No tasks yet. Add your first one below.</div>'}
  </div>
  <button class="btn ghost mt" data-act="t-add">+ Add a task</button>
  <div class="chips mt">${SUGGEST.filter(s => !d.tasks.some(t => t.label.toLowerCase() === s.label.toLowerCase())).map((s, i) => `<button class="chip add" data-act="t-sug" data-l="${esc(s.label)}">+ ${esc(s.label)}</button>`).join('')}</div>
  ${p && isNew ? `<button class="link mt" data-act="reset-tasks">Reset tasks to ${esc(p.name)} defaults</button>` : ''}
  <div class="sticky-cta"><div><button class="btn" data-act="${isNew ? 'start' : 'save-edit'}">${isNew ? 'Start challenge' : 'Save changes'}</button></div></div>`;
}

function viewToday() {
  const c = S.challenge, dn = dayNum(c), last = lastDay(c);
  if (dn < 1) return `
    <span class="eyebrow">${esc(c.name)}</span><h1 class="title">Starts ${esc(fmtDate(c.startDate, { weekday: 'long', month: 'short', day: 'numeric' }))}</h1><div class="gold-rule"></div>
    <div class="card"><p>${-dn + 1} day${dn === 0 ? '' : 's'} to go. Get your gear ready, and come back then.</p></div>
    <div class="stack mt">${c.tasks.map(t => `<div class="task"><div class="box"></div><div class="tt"><b>${esc(t.label)}</b>${t.hint ? `<small>${esc(t.hint)}</small>` : ''}</div></div>`).join('')}</div>`;
  let vd = ui.viewDay == null ? last : Math.max(1, Math.min(ui.viewDay, last));
  ui.viewDay = ui.viewDay == null ? null : vd;
  const st = dayStat(c, vd), d = st.d, pct = st.total ? Math.round(st.done / st.total * 100) : 100;
  const sk = streaks(c), miss = firstMiss(c), isToday = vd === dn, finished = dn > c.length;
  const dateStr = fmtDate(addDays(c.startDate, vd - 1));
  const complete = st.status === 'complete';
  let banners = '';
  if (miss) banners += missBanner(c, miss);
  if (finished) {
    const all = sk.complete === c.length;
    banners += all ? `<div class="banner win"><h3>Challenge complete!</h3><p class="small" style="margin:6px 0 12px">You finished all ${c.length} days. That’s huge.</p><button class="btn gold small" data-act="new-challenge">Start another</button></div>`
      : `<div class="banner info"><b>This challenge has ended.</b><p class="small" style="margin:4px 0 10px">You completed ${sk.complete} of ${c.length} days.</p><button class="btn small" data-act="new-challenge">Start a new one</button></div>`;
  }
  return `
  ${banners}
  <div class="hero">
    <div class="hero-top"><span class="eyebrow">${esc(c.name)}${(c.attempt || 1) > 1 ? ' · try #' + c.attempt : ''}</span>
      <span class="streak" title="Current streak">${ICON.flame}${sk.cur} day${sk.cur === 1 ? '' : 's'}</span></div>
    <h1 style="margin:10px 0 0;font-weight:400"><span class="daynum">Day ${vd}</span><span class="of">of ${c.length}</span></h1>
  </div>
  <div class="daynav"><button data-act="day-prev" aria-label="Previous day" ${vd <= 1 ? 'disabled' : ''}>${ICON.left}</button>
    <span>${isToday ? 'Today · ' : ''}${esc(dateStr)}</span>
    <button data-act="day-next" aria-label="Next day" ${vd >= last ? 'disabled' : ''}>${ICON.right}</button></div>
  <div class="bar ${complete ? 'done' : ''}" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
  <div class="pcount"><span>${st.done} of ${st.total} done</span><span>${complete ? 'Day complete ✦' : pct + '%'}</span></div>
  ${!isToday ? `<div class="banner info" style="margin-top:14px">You’re looking at a past day. Edits save automatically.</div>` : ''}
  <div class="tasks">${c.tasks.map(t => taskRow(c, t, d)).join('')}</div>
  ${c.restDays ? restBtn(c, vd, d) : ''}
  ${c.strict ? `<p class="foot-note">Strict mode is on: miss a day and it’s back to Day 1.</p>` : ''}`;
}
function missBanner(c, n) {
  return `<div class="banner miss"><b>Day ${n} wasn’t finished</b>
    <p>Strict mode means the challenge restarts at Day 1. Did you forget to tick something? You can fix it first.</p>
    <div class="acts"><button class="btn small danger" data-act="restart">Restart at Day 1</button>
    <button class="btn small ghost" data-act="fix-miss" data-n="${n}">Edit Day ${n}</button>
    <button class="btn small ghost" data-act="keep-going" data-n="${n}">Keep going anyway</button></div></div>`;
}
function taskRow(c, t, d) {
  const just = ui.just === t.id, skip = skipped(c, d, t);
  if (skip) return `<div class="task rest"><div class="box"></div><div class="tt"><b>${esc(t.label)}</b><small>Skipped for your rest day</small></div></div>`;
  if (t.type === 'check') {
    const on = !!d.done[t.id];
    return `<button class="task ${on ? 'done' : ''} ${just ? 'just' : ''}" data-act="toggle" data-id="${t.id}" role="checkbox" aria-checked="${on}">
      <span class="box">${ICON.check}</span><span class="tt"><b>${esc(t.label)}</b>${t.hint ? `<small>${esc(t.hint)}</small>` : ''}</span></button>`;
  }
  const v = d.counts[t.id] || 0, on = t.target > 0 && v >= t.target, pc = t.target > 0 ? Math.min(100, v / t.target * 100) : 0;
  return `<div class="task counter ${on ? 'done' : ''} ${just ? 'just' : ''}">
    <span class="box">${ICON.check}</span><span class="tt"><b>${esc(t.label)}</b><small>${esc(t.hint || '')}${isReq(t) ? '' : (t.hint ? ' · ' : '') + 'optional'}</small></span>
    <div class="ctrl"><button class="cbtn" data-act="dec" data-id="${t.id}" aria-label="Less">−</button>
      <button class="cval ${ui.bump === t.id ? 'bump' : ''}" data-act="count-edit" data-id="${t.id}" aria-label="Set exact amount">${v.toLocaleString()}<small>${t.target > 0 ? 'of ' + t.target.toLocaleString() + ' ' : ''}${esc(t.unit || '')}</small></button>
      <button class="cbtn plus" data-act="inc" data-id="${t.id}" aria-label="More">+</button></div>
    ${t.target > 0 ? `<div class="cbar"><i style="width:${pc}%"></i></div>` : ''}</div>`;
}
function restBtn(c, n, d) {
  const w = Math.floor((n - 1) / 7), usedElsewhere = Object.keys(c.days).some(k => +k !== n && Math.floor((+k - 1) / 7) === w && c.days[k].rest);
  if (d.rest) return `<button class="restbtn on" data-act="rest">Rest day taken · tap to undo</button>`;
  if (usedElsewhere) return `<button class="restbtn" disabled style="opacity:.5">Rest day already used this week</button>`;
  return `<button class="restbtn" data-act="rest">Take today as my weekly rest day</button>`;
}

function viewProgress() {
  const c = S.challenge, dn = dayNum(c), last = Math.min(dn, c.length), sk = streaks(c), miss = firstMiss(c);
  const pctDone = Math.round(sk.complete / c.length * 100);
  const cells = [];
  for (let n = 1; n <= c.length; n++) {
    let cls;
    if (n > dn) cls = 'future';
    else { const s = dayStat(c, n).status; cls = s === 'complete' ? 'complete' : n === dn ? (s === 'partial' ? 'partial' : 'todaycell') : (s === 'partial' ? 'partial' : 'missed'); }
    const rest = c.restDays && getDay(c, n).rest;
    cells.push(`<button class="cell ${cls} ${n === dn ? 'today' : ''} ${rest ? 'rest' : ''}" ${n > dn ? 'disabled' : ''} data-act="open-day" data-n="${n}" aria-label="Day ${n}, ${cls}"><span>${n}</span></button>`);
  }
  return `
  <span class="eyebrow">${esc(c.name)}</span><h1 class="title">Your progress</h1><div class="gold-rule"></div>
  ${miss ? missBanner(c, miss) : ''}
  <div class="stats">
    <div class="stat gold"><b>${sk.cur}</b><span>Current streak</span></div>
    <div class="stat"><b>${sk.best}</b><span>Best streak</span></div>
    <div class="stat"><b>${sk.complete}<small style="font-size:16px;color:var(--ink-2)">/${c.length}</small></b><span>Days complete</span></div>
    <div class="stat"><b>${pctDone}%</b><span>Of challenge</span></div>
  </div>
  <div class="section-h"><h2>All ${c.length} days</h2><span class="small">Day ${Math.min(Math.max(dn, 0), c.length)}</span></div>
  <div class="grid">${cells.join('')}</div>
  <div class="legend"><span><i class="c"></i>Complete</span><span><i class="p"></i>Partial</span><span><i class="m"></i>Missed</span>${c.restDays ? '<span><i class="r"></i>Rest day</span>' : ''}</div>
  <p class="small mt">Tap any day to look back or fix something you forgot to tick.</p>
  ${(c.attempt || 1) > 1 ? `<p class="small mt">You’re on attempt #${c.attempt}.</p>` : ''}
  ${S.history.length ? `<div class="section-h"><h2>Past attempts</h2></div><div class="hist">${S.history.map(h => `<div class="h"><b>${esc(h.name)} #${h.attempt}</b><span>${h.daysComplete}/${h.length} days · ${esc(h.outcome)}</span></div>`).join('')}</div>` : ''}`;
}
// "todaycell" is plain white (today, nothing done yet) — uses default .cell look

function viewSettings() {
  const c = S.challenge, dn = dayNum(c);
  return `
  <span class="eyebrow">Settings</span><h1 class="title">Your challenge</h1><div class="gold-rule"></div>
  <div class="card"><h3 style="font-family:var(--type);font-weight:400;font-size:24px">${esc(c.name)}</h3>
    <p class="sub" style="margin-top:4px">${c.length} days · started ${esc(fmtDate(c.startDate, { month: 'short', day: 'numeric', year: 'numeric' }))}${dn >= 1 ? ' · Day ' + Math.min(dn, c.length) : ''}</p>
    <p class="small" style="margin-top:6px">${c.tasks.length} daily tasks${c.strict ? ' · strict mode' : ''}${c.restDays ? ' · weekly rest day' : ''}</p>
    <button class="btn ghost small mt" data-act="edit-challenge">Edit tasks &amp; rules</button></div>
  <button class="toggle mt" data-act="toggle-strict"><span><b>Strict mode</b><small>Offer a restart at Day 1 when a day is missed.</small></span><i class="switch ${c.strict ? 'on' : ''}"></i></button>
  <div class="section-h"><h2>Start over</h2></div>
  <div class="stack">
    <button class="btn ghost" data-act="new-challenge">Start a new challenge</button>
    <button class="btn ghost" data-act="restart-ask">Restart this one at Day 1</button>
  </div>
  <div class="section-h"><h2>Backup</h2></div>
  <p class="small" style="margin-bottom:12px">Everything lives on this phone. Save a backup before switching phones or clearing browser data.</p>
  <div class="stack">
    <button class="btn ghost" data-act="export-file">Download backup (.json)</button>
    <button class="btn ghost" data-act="export-text">Show backup text to copy</button>
    <button class="btn ghost" data-act="import">Import a backup</button>
  </div>
  <div class="section-h"><h2>More</h2></div>
  <div class="stack">
    <button class="btn ghost" data-act="install">How to add to home screen</button>
    <button class="btn danger" data-act="reset-ask">Erase everything</button>
  </div>
  <p class="about">75 · made with care · works offline</p>`;
}

/* ---------- actions ---------- */
const curDay = () => { const c = S.challenge; return ui.viewDay == null ? lastDay(c) : ui.viewDay; };
function afterChange(before, vd) {
  const c = S.challenge, after = dayStat(c, vd).status;
  if (before !== 'complete' && after === 'complete') celebrate(vd);
}
function celebrate(vd) {
  const c = S.challenge, sk = streaks(c);
  confetti();
  try { navigator.vibrate && navigator.vibrate([20, 40, 20]); } catch (e) {}
  const finalDay = sk.complete === c.length;
  setTimeout(() => openSheet({ type: 'celebrate',
    title: finalDay ? 'You finished the whole challenge!' : `Day ${vd} done!`,
    body: finalDay ? `All ${c.length} days complete. Be really proud of yourself.` : (sk.cur > 1 ? `${sk.cur} days in a row. Look at you go.` : 'One day at a time. See you tomorrow.'),
    ok: finalDay ? 'Amazing' : 'Keep it going' }), 650);
}
function confetti() {
  if (reduced) return;
  const cv = $('#confetti'), ctx = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const colors = ['#6B7A3A', '#8A9B4B', '#C79A2E', '#E0B648', '#F3E4B3', '#4F5B28', '#FBF8F1'];
  const ps = Array.from({ length: 130 }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .55, vx: (Math.random() - .5) * 16, vy: -Math.random() * 18 - 6,
    w: 6 + Math.random() * 8, h: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: colors[Math.floor(Math.random() * colors.length)] }));
  const t0 = performance.now();
  (function frame(t) {
    const e = t - t0; ctx.clearRect(0, 0, innerWidth, innerHeight);
    ps.forEach(p => { p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - e / 2600); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); });
    if (e < 2600) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(t0);
}
function readDraftTask() {
  const s = ui.sheet; if (!s || s.type !== 'task') return;
  const g = id => { const el = document.getElementById(id); return el ? el.value : null; };
  const t = s.t;
  t.label = g('t-label') ?? t.label; t.hint = g('t-hint') ?? t.hint;
  if (t.type === 'counter') { t.target = Math.max(0, parseInt(g('t-target')) || 0); t.unit = g('t-unit') ?? t.unit; t.step = Math.max(1, parseInt(g('t-step')) || 1); }
}
function validateDraft(d) {
  if (!d.tasks.length) return 'Add at least one task.';
  if (!d.tasks.some(isReq)) return 'At least one task needs to count toward finishing the day.';
  const len = parseInt(d.length);
  if (!(len >= 1 && len <= 365)) return 'Length should be between 1 and 365 days.';
  if (d.mode === 'new' && (!d.startDate || d.startDate < todayStr())) return 'Start date can’t be in the past.';
  return null;
}
function download(name, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const backupText = () => JSON.stringify({ app: '75-hard-pwa', exportedAt: new Date().toISOString(), ...S }, null, 2);
function importData(text) {
  let o; try { o = JSON.parse(text); } catch (e) { return 'That doesn’t look like a valid backup.'; }
  if (!o || typeof o !== 'object' || !o.v) return 'That doesn’t look like a backup from this app.';
  const c = o.challenge;
  if (c) {
    if (!Array.isArray(c.tasks) || !c.startDate || !(c.length >= 1) || typeof c.days !== 'object' || !c.days) return 'The backup’s challenge data is incomplete.';
    c.dismissed = Array.isArray(c.dismissed) ? c.dismissed : [];
  }
  S = { v: 1, challenge: c || null, history: Array.isArray(o.history) ? o.history : [] };
  save(); ui.screen = null; ui.viewDay = null; ui.tab = 'today'; closeSheet(); render(); toast('Backup imported.');
  return null;
}
function openTaskSheet(idx) {
  const base = idx >= 0 ? JSON.parse(JSON.stringify(ui.draft.tasks[idx])) : { id: uid(), label: '', hint: '', type: 'check' };
  openSheet({ type: 'task', idx, t: base });
}

const actions = {
  tab(el) { if (ui.tab === el.dataset.id) ui.viewDay = null; ui.tab = el.dataset.id; ui.screen = null; if (ui.tab === 'today') ui.viewDay = ui.viewDay; render(); scrollTo(0, 0); },
  pick(el) { ui.draft = draftFromPreset(el.dataset.id); ui.screen = 'setup'; render(); scrollTo(0, 0); },
  'cancel-picker'() { ui.screen = null; render(); },
  'back-setup'() { ui.screen = S.challenge && ui.draft.mode === 'edit' ? null : 'picker'; if (!S.challenge) ui.screen = 'picker'; render(); scrollTo(0, 0); },
  len(el) { ui.draft.length = +el.dataset.v; render(); },
  flag(el) { ui.draft[el.dataset.k] = !ui.draft[el.dataset.k]; render(); },
  'reset-tasks'() { const p = PRESETS.find(x => x.id === ui.draft.presetId); ui.draft.tasks = p.tasks(); render(); },
  'tab-ignore'() {},
  't-up'(el) { const i = +el.dataset.i, a = ui.draft.tasks; if (i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; render(); } },
  't-down'(el) { const i = +el.dataset.i, a = ui.draft.tasks; if (i < a.length - 1) { [a[i + 1], a[i]] = [a[i], a[i + 1]]; render(); } },
  't-del'(el) { ui.draft.tasks.splice(+el.dataset.i, 1); render(); },
  't-edit'(el) { openTaskSheet(+el.dataset.i); },
  't-add'() { openTaskSheet(-1); },
  't-sug'(el) { const s = SUGGEST.find(x => x.label === el.dataset.l); ui.draft.tasks.push({ id: uid(), ...s }); render(); },
  't-type'(el) { readDraftTask(); const t = ui.sheet.t; t.type = el.dataset.v; if (t.type === 'counter') { t.target = t.target ?? 8; t.unit = t.unit || ''; t.step = t.step || 1; t.required = t.required ?? true; } renderSheet(); },
  't-flag'(el) { readDraftTask(); const t = ui.sheet.t; t[el.dataset.k] = !t[el.dataset.k]; renderSheet(); },
  'task-save'() {
    readDraftTask(); const s = ui.sheet, t = s.t; t.label = (t.label || '').trim();
    if (!t.label) return toast('Give the task a name.');
    t.hint = (t.hint || '').trim();
    if (t.type === 'check') { delete t.target; delete t.unit; delete t.step; delete t.required; }
    if (s.idx < 0) ui.draft.tasks.push(t); else ui.draft.tasks[s.idx] = t;
    closeSheet(); render();
  },
  start() {
    const d = ui.draft, err = validateDraft(d); if (err) return toast(err);
    if (S.challenge) archive(S.challenge, 'replaced');
    const p = PRESETS.find(x => x.id === d.presetId);
    S.challenge = { name: (d.name || '').trim() || (p ? p.name : 'My challenge'), presetId: d.presetId, length: parseInt(d.length), startDate: d.startDate,
      strict: !!d.strict, restDays: !!d.restDays, tasks: d.tasks, days: {}, dismissed: [], attempt: 1 };
    ui.screen = null; ui.tab = 'today'; ui.viewDay = null; ui.draft = null; save(); render(); scrollTo(0, 0);
    toast(dayNum(S.challenge) >= 1 ? 'Day 1 starts now. You’ve got this.' : 'All set. See you on your start date.');
  },
  'save-edit'() {
    const d = ui.draft, err = validateDraft(d); if (err) return toast(err);
    const c = S.challenge; c.name = (d.name || '').trim() || c.name; c.length = parseInt(d.length); c.strict = !!d.strict; c.restDays = !!d.restDays; c.tasks = d.tasks;
    ui.screen = null; ui.tab = 'settings'; ui.draft = null; save(); render(); toast('Saved.');
  },
  toggle(el) {
    const c = S.challenge, vd = curDay(), before = dayStat(c, vd).status, id = el.dataset.id, d = ensureDay(c, vd);
    if (d.done[id]) delete d.done[id]; else d.done[id] = true;
    ui.just = id; save(); render(); try { navigator.vibrate && navigator.vibrate(8); } catch (e) {} afterChange(before, vd);
  },
  inc(el) { bump(el.dataset.id, 1); },
  dec(el) { bump(el.dataset.id, -1); },
  'count-edit'(el) { const c = S.challenge, t = c.tasks.find(x => x.id === el.dataset.id), v = (getDay(c, curDay()).counts[t.id] || 0);
    openSheet({ type: 'count', id: t.id, label: t.label, unit: t.unit, value: v }); },
  'count-save'() { const c = S.challenge, vd = curDay(), t = c.tasks.find(x => x.id === ui.sheet.id), before = dayStat(c, vd).status;
    const v = Math.max(0, parseInt($('#countval').value) || 0), d = ensureDay(c, vd); const was = taskDone(t, d); d.counts[t.id] = v;
    if (!was && taskDone(t, d)) ui.just = t.id; closeSheet(); save(); render(); afterChange(before, vd); },
  rest() { const c = S.challenge, vd = curDay(), d = ensureDay(c, vd), before = dayStat(c, vd).status; d.rest = !d.rest; save(); render(); afterChange(before, vd); },
  'day-prev'() { ui.viewDay = Math.max(1, curDay() - 1); render(); },
  'day-next'() { const c = S.challenge, n = curDay() + 1; ui.viewDay = n >= lastDay(c) ? null : n; render(); },
  'open-day'(el) { ui.viewDay = +el.dataset.n; ui.tab = 'today'; render(); scrollTo(0, 0); },
  'fix-miss'(el) { ui.viewDay = +el.dataset.n; ui.tab = 'today'; render(); scrollTo(0, 0); },
  'keep-going'(el) { const c = S.challenge; c.dismissed = c.dismissed || []; c.dismissed.push(+el.dataset.n); save(); render(); },
  restart() { openSheet({ type: 'confirm', title: 'Restart at Day 1?', body: 'Your current run will be saved under Past attempts, and you’ll begin again today with the same tasks.', ok: 'Restart', danger: true, then: 'restart' }); },
  'restart-ask'() { actions.restart(); },
  'new-challenge'() { openSheet({ type: 'confirm', title: 'Start a new challenge?', body: 'Your current one is saved under Past attempts. You can export a backup first from the Challenge tab.', ok: 'Choose a new challenge', then: 'new' }); },
  'edit-challenge'() { const c = S.challenge; ui.draft = { mode: 'edit', presetId: c.presetId, name: c.name, length: c.length, startDate: c.startDate, strict: c.strict, restDays: c.restDays, tasks: JSON.parse(JSON.stringify(c.tasks)) }; ui.screen = 'setup'; render(); scrollTo(0, 0); },
  'toggle-strict'() { const c = S.challenge; c.strict = !c.strict; save(); render(); },
  'reset-ask'() { openSheet({ type: 'confirm', title: 'Erase everything?', body: 'This deletes your challenge, history and all progress from this phone. Export a backup first if you might want it back.', ok: 'Erase everything', danger: true, then: 'reset' }); },
  'export-file'() { download(`75-hard-backup-${todayStr()}.json`, backupText()); toast('Backup downloaded.'); },
  'export-text'() { openSheet({ type: 'export', text: backupText() }); },
  'copy-backup'() { const ta = $('#exptext'); ta.select(); ta.setSelectionRange(0, 1e9);
    (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(() => toast('Copied.')).catch(() => { try { document.execCommand('copy'); toast('Copied.'); } catch (e) { toast('Press and hold to copy.'); } }); },
  import() { openSheet({ type: 'import' }); },
  'import-go'() { const txt = $('#imptext').value.trim(); if (!txt) return toast('Choose a file or paste your backup first.'); const err = importData(txt); if (err) toast(err); },
  install() { openSheet({ type: 'install' }); },
  'sheet-close'() { closeSheet(); },
  'sheet-ok'() {
    const then = ui.sheet.then; closeSheet();
    if (then === 'restart') restart();
    else if (then === 'new') { ui.draft = null; ui.screen = 'picker'; render(); scrollTo(0, 0); }
    else if (then === 'reset') { S = blank(); save(); ui.screen = null; ui.tab = 'today'; ui.viewDay = null; render(); toast('All cleared.'); }
  },
};
function bump(id, dir) {
  const c = S.challenge, vd = curDay(), t = c.tasks.find(x => x.id === id), d = ensureDay(c, vd), before = dayStat(c, vd).status, was = taskDone(t, d);
  d.counts[id] = Math.max(0, (d.counts[id] || 0) + dir * (t.step || 1));
  if (!was && taskDone(t, d)) ui.just = id; ui.bump = id;
  save(); render(); try { navigator.vibrate && navigator.vibrate(6); } catch (e) {} afterChange(before, vd);
}

document.addEventListener('click', e => {
  if (e.target.id === 'sheet' && ui.sheet && ui.sheet.type !== 'task') return closeSheet();
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = actions[el.dataset.act]; if (fn) fn(el);
});
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.bind; if (!k || !ui.draft) return;
  ui.draft[k] = e.target.value;
  if (k === 'length') document.querySelectorAll('[data-act="len"]').forEach(b => b.classList.toggle('on', +b.dataset.v === parseInt(e.target.value)));
});
document.addEventListener('change', e => {
  if (e.target.id === 'impfile' && e.target.files[0]) { const r = new FileReader(); r.onload = () => { $('#imptext').value = r.result; }; r.readAsText(e.target.files[0]); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && !ui.sheet && ui.screen !== 'setup') render(); });

/* ---------- boot ---------- */
render();
if ('storage' in navigator && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
window.__app = { get S() { return S; }, set S(v) { S = v; }, save, render, ui };
})();
