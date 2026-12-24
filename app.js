'use strict';
const $ = id => document.getElementById(id);
const me = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? 'phone' : 'pc';
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let view = 'map', week = null, hidden = store.get('app-2027:hide') === true, prompt = null, statusWhy = '';

// el('div.clase', {props}, hijos…): siempre texto, nunca HTML
function el(tag, props, ...kids) {
  const [n, ...cls] = tag.split('.'), e = document.createElement(n); e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) if (v != null) k in e && k !== 'list' ? e[k] = v : e.setAttribute(k, v);
  e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
}
function svg(tag, attrs, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  e.append(...kids.flat()); return e;
}
const eur = v => Math.round(v).toLocaleString('es-ES', { useGrouping: 'always' }) + ' €';
const pct = r => Math.round(r * 100) + '%';
const parse = s => { s = s.trim().replace(/\s|€/g, ''); if (!s) return null; s = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/\.(?=\d{3}(\D|$))/g, ''); const n = Number(s); return Number.isFinite(n) && n >= 0 ? n : NaN; };
const priv = (p, text) => hidden && p ? '•••' : text;
const span = w => `${fmt(add(w, -6))} – ${fmt(w)}`;
const areaOf = id => doc.config.areas.find(a => a.id === id);

setStatus = (t, bad, w) => { $('sync').textContent = t; $('sync').classList.toggle('bad', !!bad); statusWhy = w || ''; };
onRemote = () => { if (view !== 'checkin' && !$('dlg').open) render(); };

// ---- Navegación
function go(v) { view = v; render(); scrollTo(0, 0); }
function render() {
  const ready = key && doc.config;
  $('top').hidden = $('nav').hidden = !ready;
  $('hide').textContent = hidden ? 'Mostrar' : 'Ocultar'; $('hide').setAttribute('aria-pressed', hidden);
  for (const b of $('nav').children) { const on = b.dataset.v === view || (view === 'checkin' && b.dataset.v === 'week'); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
  $('view').replaceChildren(...[!key ? setup() : !doc.config ? welcome() : { map, week: weekView, year, checkin }[view]()].flat().filter(Boolean));
}
for (const b of $('nav').children) b.onclick = () => go(b.dataset.v);
$('hide').onclick = () => { hidden = !hidden; store.set('app-2027:hide', hidden); render(); };
$('sync').onclick = settings;

// ---- Conexión y primera carga
function setup() {
  const msg = el('p.note', { role: 'status' }), inp = el('input', { id: 'key', type: 'password', autocomplete: 'off', placeholder: 'github_pat_…', required: true, spellcheck: false });
  if (me === 'phone' && !installed) msg.textContent = 'Antes de conectar, añade esta página a la pantalla de inicio (Compartir › Añadir a pantalla de inicio) y ábrela desde su icono: el icono guarda la clave aparte de Safari.';
  const form = el('form', {}, el('label', { htmlFor: 'key' }, 'Clave de GitHub'), inp, el('button.btn.main', {}, 'Conectar'));
  form.onsubmit = async e => {
    e.preventDefault(); key = inp.value.trim(); msg.textContent = 'Comprobando la clave…';
    try {
      if (!/^[\w-]+$/.test(key)) throw { status: 401 };
      await gh(''); localStorage.setItem(KEY, key); render(); sync();
    } catch (err) { key = null; msg.textContent = why(err); }
  };
  return el('section.panel', {}, el('h1', {}, '2027'), el('p', {}, 'Conecta este dispositivo con tu repositorio privado. Solo se hace una vez.'),
    el('ol.steps', {},
      el('li', {}, el('a', { href: 'https://github.com/settings/personal-access-tokens/new?name=app-2027&expires_in=366&contents=write', target: '_blank', rel: 'noopener' }, 'Crea una clave en GitHub'), ', con la sesión de la cuenta que tiene el repositorio.'),
      el('li', {}, 'En «Repository access», elige «Only select repositories» y marca solo ', el('b', {}, 'app-2027-datos'), '.'),
      el('li', {}, 'En «Permissions», comprueba que «Contents» está en «Read and write».'),
      el('li', {}, 'Pulsa «Generate token», copia la clave y pégala aquí.')), form, msg);
}
function filePick(done) {
  const inp = el('input', { type: 'file', accept: '.json,application/json', id: 'file' }), msg = el('p.note', { role: 'status' });
  inp.onchange = async () => {
    try {
      const c = JSON.parse(await inp.files[0].text());
      if (!Array.isArray(c.areas) || !Array.isArray(c.metrics)) throw 0;
      put('config', null, c); done();
    } catch { msg.textContent = 'Ese archivo no es el de los objetivos. Elige mis-objetivos-2027.json.'; }
  };
  return el('div', {}, el('label.btn.main.file', {}, 'Elegir archivo', inp), msg);
}
function welcome() {
  if (!remoteSeen) return el('section.panel', {}, el('h1', {}, '2027'), el('p', {}, statusWhy || 'Buscando tus datos…'));
  return el('section.panel', {}, el('h1', {}, 'Carga tus objetivos'), el('p', {}, 'Elige el archivo mis-objetivos-2027.json. Se guarda en tu repositorio privado y el otro dispositivo lo recibe solo.'), filePick(render));
}

// ---- Mapa
const POS = [[50, 12], [83, 31], [83, 69], [50, 88], [17, 69], [17, 31]];
function map() {
  const A = doc.config.areas, box = el('div.map'), lines = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  box.append(lines);
  const n = YEAR.filter(filled).length;
  const c = el('button.core', { onclick: () => go('week') }, el('b', {}, '2027'), el('span', {}, today() < '2027-01-01' ? `Faltan ${daysTo('2027-01-01')} días` : `${n} de 52 semanas`));
  A.forEach((a, i) => {
    const p = A.length === 6 ? POS[i] : [50 + 34 * Math.sin(2 * Math.PI * i / A.length), 50 - 38 * Math.cos(2 * Math.PI * i / A.length)], s = areaScore(a);
    lines.append(svg('line', { x1: 50, y1: 50, x2: p[0], y2: p[1], class: s === null ? '' : 'on' }));
    const b = el('button.node', { onclick: () => detail(a.id) }, el('b', {}, priv(a.private, a.name)), el('span', {}, s === null ? 'Sin datos' : priv(a.private, pct(s))));
    b.style.left = p[0] + '%'; b.style.top = p[1] + '%';
    b.style.setProperty('--r', hidden && a.private ? 0 : s || 0);
    box.append(b);
  });
  box.append(c);
  return [el('h1.sr', {}, 'Mapa de objetivos'), box, el('p.note', {}, 'Toca una neurona para ver sus metas. Brilla más cuanto mejor van las últimas 4 semanas.')];
}

// ---- Detalle de una neurona
function openDlg(...kids) {
  const d = $('dlg'); d.replaceChildren(el('button.x', { onclick: () => d.close(), ariaLabel: 'Cerrar' }, '✕'), ...kids.flat().filter(Boolean)); if (!d.open) d.showModal();
}
$('dlg').onclick = e => { if (e.target === $('dlg')) $('dlg').close(); };
$('dlg').onclose = () => { if (view !== 'checkin') render(); };

const per = m => m.per === 'month' ? 'al mes' : 'por semana';
function goalText(m, w) {
  if (m.type === 'bool') return 'Cada semana';
  if (m.type === 'choice') return m.hint || '';
  const t = target(m, w);
  if (t === null) return 'Sin meta por ahora';
  const base = m.type === 'scale' ? `${t} o más` : m.dir === 'max' ? (t ? `Máximo ${t} ${per(m)}` : 'Cero') : m.type === 'days' ? `${t} días o más` : `${t} o más ${per(m)}`;
  const nx = (m.targets || []).find(x => x.from > w);
  return base + (nx ? `. Desde el ${fmt(add(nx.from, -6))}: ${nx.v === null ? 'sin meta' : nx.v}` : '');
}
function shown(m, w) {
  const v = val(m, w); if (v === null) return '–';
  return m.type === 'bool' ? (v ? 'Sí' : 'No') : m.type === 'choice' ? m.options.find(o => o.id === v)?.name : String(v);
}
function editNum(label, cur, save) {
  const inp = el('input', { type: 'text', inputMode: 'decimal', value: cur ?? '', ariaLabel: label });
  const f = el('form.edit', {}, inp, el('button.btn.main', {}, 'Guardar'));
  f.onsubmit = e => { e.preventDefault(); const n = parse(inp.value); if (Number.isNaN(n)) { inp.setCustomValidity('Escribe un número'); inp.reportValidity(); return; } save(n); };
  inp.oninput = () => inp.setCustomValidity('');
  return f;
}
function toggler(btnText, make) {
  const slot = el('div'), b = el('button.link', { onclick: () => { if (slot.firstChild) slot.replaceChildren(); else { const n = make(); slot.append(n); n.querySelector('input')?.focus(); } } }, btnText);
  return [b, slot];
}
function detail(id) {
  const a = areaOf(id), C = doc.config, w = sunday() < TRIAL ? TRIAL : sunday(), last = [...YEAR, TRIAL].filter(filled).sort().at(-1);
  const out = [el('h2', {}, priv(a.private, a.name)), a.why && el('p', {}, priv(a.private, a.why))];
  if (C.money?.area === id) out.push(money());
  for (const g of C.goals.filter(g => g.area === id)) out.push(goalRow(g, () => detail(id)));
  const ms = metrics(w).filter(m => m.area === id);
  if (ms.length) out.push(el('h3', {}, 'Cada semana'), ...ms.map(m => {
    const hist = YEAR.filter(x => x <= w).slice(-8);
    const dots = el('div.dots', { ariaHidden: 'true' }, hist.map(x => { const r = ratio(m, x), i = el('i'); i.className = r === null ? '' : r === 1 ? 'ok' : 'no'; return i; }));
    const canEdit = !['bool', 'choice'].includes(m.type);
    return el('div.goal', {}, el('div.line', {}, el('b', {}, priv(m.private, m.label)), el('span', {}, last ? priv(m.private, shown(m, last)) : '–')),
      el('small', {}, goalText(m, w)), hist.length > 1 && dots,
      canEdit && toggler('Cambiar meta', () => editNum('Nueva meta', target(m, w), v => {
        const c = structuredClone(doc.config), x = c.metrics.find(q => q.id === m.id && q.from === m.from);
        x.targets = [...(x.targets || []).filter(t => t.from !== w), { from: w, v }].sort((p, q) => p.from < q.from ? -1 : 1);
        put('config', null, c); detail(id);
      })));
  }));
  openDlg(out);
}
function goalRow(g, redraw) {
  const v = doc.goals[g.id]?.v ?? (g.type === 'choice' ? null : g.start || 0);
  if (g.type === 'choice') return el('div.goal', {}, el('b', {}, g.label), el('small', {}, g.due ? `${g.hint || ''} ${fmt(g.due, { day: 'numeric', month: 'long' })}` : g.hint || ''),
    seg(g.options.map(o => [o.id, o.name]), v, x => { put('goals', g.id, { v: x }); redraw(); }, g.label));
  const bar = el('div.bar', {}, el('i')); bar.firstChild.style.width = Math.min(100, v / g.target * 100) + '%';
  return el('div.goal', {}, el('div.line', {}, el('b', {}, g.label), el('span', {}, `${v} de ${g.target}`)), bar,
    el('div.pm', {}, el('button', { ariaLabel: 'Quitar uno: ' + g.label, disabled: v <= 0, onclick: () => { put('goals', g.id, { v: v - 1 }); redraw(); } }, '−'), el('button', { ariaLabel: 'Sumar uno: ' + g.label, onclick: () => { put('goals', g.id, { v: v + 1 }); redraw(); } }, '+')));
}
function plan() { const M = doc.config.money, c = M.switch && doc.goals[M.switch.goal]?.v; return c === M.switch?.value ? M.switch.plan : M.plan; }
function planAt(P, d) {
  if (d <= P[0].d) return P[0].v;
  for (let i = 1; i < P.length; i++) if (d <= P[i].d) { const a = P[i - 1], b = P[i]; return a.v + (b.v - a.v) * (day(d) - day(a.d)) / (day(b.d) - day(a.d)); }
  return P.at(-1).v;
}
function money() {
  const M = doc.config.money, b = balance(), P = plan(), diff = b.v - planAt(P, b.d), end = P.at(-1), left = daysTo(M.due);
  const bar = el('div.bar', {}, el('i')); bar.firstChild.style.width = Math.min(100, b.v / M.target * 100) + '%';
  return el('div.goal', {}, el('div.line', {}, el('b', {}, M.label), el('span', {}, priv(1, eur(b.v)))), bar,
    el('small', {}, priv(1, `Meta: de ${eur(M.min)} a ${eur(M.target)} el ${fmt(M.due, { day: 'numeric', month: 'long' })}. Apuntado el ${fmt(b.d)}.`)),
    left > 0 && el('p', {}, priv(1, `${Math.abs(diff) < 50 ? 'Vas según lo previsto' : `Vas ${eur(Math.abs(diff))} por ${diff > 0 ? 'encima' : 'debajo'} de lo previsto`}. A este ritmo de ahorro llegarías con unos ${eur(end.v + diff)}.`)),
    toggler('Apuntar saldo de hoy', () => editNum('Saldo total de hoy', null, v => { if (v !== null) put('money', today(), { v }); detail(M.area); })));
}

// ---- Semana
function result2(w) {
  const r = result(w); if (!r.n) return null;
  const tip = r.worst?.tip;
  return el('section.card', {}, el('h2', {}, `${r.ok} de ${r.n} metas`), el('small', {}, `Semana del ${span(w)}${w === TRIAL ? ' (ensayo, no cuenta)' : ''}`),
    r.bad ? el('p.warn', {}, 'Semana floja. No pasa nada: empieza por una sola cosa.') : r.ok === r.n ? el('p', {}, 'Todas cumplidas.') : null,
    tip && el('p', {}, el('b', {}, 'Un paso pequeño: '), priv(r.worst.private, tip)));
}
function weekView() {
  const C = doc.config, w = due(), done = Object.keys(doc.weeks).filter(filled).sort(), last = done.at(-1), L = doc.weeks[last], cd = C.countdown, left = cd ? daysTo(cd.date) : -1;
  return [
    el('section.focus', {}, el('small', {}, 'Foco de la semana'), el('h1', {}, L?.focus ? priv(1, L.focus) : 'Elígelo en tu primer check-in'), L?.step && el('p', {}, 'Fuera de tu zona: ', priv(1, L.step)), left > 0 && el('p.count', {}, el('b', {}, String(left)), ` días para ${cd.label}`)),
    el('section.card', {}, el('h2', {}, filled(w) ? 'Check-in hecho' : w === TRIAL ? 'Ensayo de check-in' : 'Te toca check-in'), el('small', {}, `Semana del ${span(w)}`),
      el('button.btn.main', { onclick: () => openWeek(w) }, filled(w) ? 'Revisar' : store.get(DRAFT + w) ? 'Continuar' : 'Empezar')),
    last && result2(last), notesCard(),
    prompt && el('button.btn', { onclick: install }, 'Instalar en este PC'),
  ];
}
function noteRow(id, n, redraw) {
  const upd = p => { const { t, ...o } = doc.notes[id]; put('notes', id, { ...o, ...p }); redraw(); };
  if (!n.kind) return el('li.triage', {}, el('span', {}, priv(1, n.text)), el('div.row', {}, el('button.btn', { onclick: () => upd({ kind: 'task' }) }, 'Es una tarea'), el('button.btn', { onclick: () => upd({ kind: 'decide', due: add(today(), 7) }) }, 'Tengo que decidir'), el('button.btn', { onclick: () => upd({ kind: 'gone', text: '' }) }, 'Lo suelto')));
  const late = n.due && n.due < today();
  return el('li', {}, el('button.tick', { ariaLabel: 'Hecho', onclick: () => upd({ done: today() }) }), el('span', {}, priv(1, n.text)),
    n.kind === 'decide' && el('label.due', {}, el('small', { className: late ? 'late' : '' }, 'Decidir antes del'), el('input', { type: 'date', value: n.due, onchange: e => { if (e.target.value) upd({ due: e.target.value }); } })));
}
function notesBox(title, help) {
  const list = el('ul.notes'), inp = el('input', { type: 'text', placeholder: 'Lo que te ronda…', ariaLabel: 'Lo que te ronda', maxLength: 300 }), f = el('form.edit', {}, inp, el('button.btn', {}, 'Añadir'));
  const draw = () => {
    const N = Object.entries(doc.notes).filter(([, n]) => !n.done && n.kind !== 'gone').sort(([, a], [, b]) => (a.kind ? 1 : 0) - (b.kind ? 1 : 0) || (a.due || '9').localeCompare(b.due || '9') || a.made - b.made);
    list.replaceChildren(...N.map(([id, n]) => noteRow(id, n, draw)));
  };
  f.onsubmit = e => { e.preventDefault(); const text = inp.value.trim(); if (!text) return; put('notes', Date.now().toString(36) + Math.random().toString(36).slice(2, 5), { text, made: Date.now() }); inp.value = ''; draw(); inp.focus(); };
  draw();
  return el('section.card', {}, el('h2', {}, title), el('small', {}, help), f, list);
}
const notesCard = () => notesBox('Vaciar la cabeza', 'Escríbelo y decide: tarea, decisión con fecha o lo sueltas.');

// ---- Check-in
function openWeek(w) { week = w; go('checkin'); }
function seg(opts, cur, pick, label) {
  const box = el('div.seg', { role: 'group', ariaLabel: label });
  for (const [v, name] of opts) box.append(el('button', { type: 'button', ariaPressed: String(v === cur), onclick: e => { for (const b of box.children) b.ariaPressed = 'false'; e.currentTarget.ariaPressed = 'true'; pick(v); } }, name));
  return box;
}
function control(m, d, save) {
  const cur = d.v[m.id] ?? null, set = v => { d.v[m.id] = v; save(); };
  if (m.type === 'bool') return seg([[true, 'Sí'], [false, 'No']], cur, set, m.label);
  if (m.type === 'choice') return seg(m.options.map(o => [o.id, o.name]), cur, set, m.label);
  if (m.type === 'days' || m.type === 'scale') { const o = []; for (let i = m.type === 'days' ? 0 : 1; i <= (m.type === 'days' ? 7 : 10); i++) o.push([i, String(i)]); const s = seg(o, cur, set, m.label); s.classList.add(m.type); return s; }
  const inp = el('input', { type: 'text', inputMode: 'numeric', value: cur ?? '', placeholder: '–', ariaLabel: m.label });
  const st = v => { inp.value = v ?? ''; set(v); };
  inp.oninput = () => { const s = inp.value.replace(/\D/g, '').slice(0, 4); inp.value = s; set(s ? Number(s) : null); };
  return el('div.num', {}, el('button', { type: 'button', ariaLabel: 'Menos: ' + m.label, onclick: () => st(Math.max(0, (d.v[m.id] ?? 1) - 1)) }, '−'), inp, el('button', { type: 'button', ariaLabel: 'Más: ' + m.label, onclick: () => st((d.v[m.id] ?? 0) + 1) }, '+'));
}
function checkin() {
  const w = week, old = doc.weeks[w], d = store.get(DRAFT + w) || { v: { ...old?.v }, focus: old?.focus || '', step: old?.step || '', money: '' };
  const C = doc.config, ms = metrics(w), left = el('p.note', { role: 'status' });
  const count = () => { const n = ms.filter(m => (d.v[m.id] ?? null) === null).length; left.textContent = n ? `Quedan ${n} sin responder. No cuentan ni a favor ni en contra.` : 'Todo respondido.'; };
  const save = () => { store.set(DRAFT + w, d); count(); };
  const prev = [...Object.keys(doc.weeks)].filter(x => x < w && doc.weeks[x].step).sort().at(-1), step = prev && doc.weeks[prev].step;
  const text = (k, label, ph) => el('div.q', {}, el('label', { htmlFor: 'f-' + k }, label), el('input', { id: 'f-' + k, type: 'text', maxLength: 140, value: d[k], placeholder: ph, oninput: e => { d[k] = e.target.value; save(); } }));
  const err = el('p.note.warn', { role: 'alert' });
  const goals = C.goals.filter(g => g.type !== 'choice'), gbox = el('section.card'), drawG = () => gbox.replaceChildren(el('h2', {}, 'Avances del año'), ...goals.map(g => goalRow(g, drawG)));
  if (goals.length) drawG();
  count();
  const nav = (n, t) => { const x = add(w, n); return el('button.btn', { disabled: x < TRIAL || x > LAST || x > sunday(), onclick: () => openWeek(x) }, t); };
  return [
    el('div.weekbar', {}, nav(-7, '‹'), el('div', {}, el('h1', {}, w === TRIAL ? 'Ensayo' : 'Check-in'), el('small', {}, span(w))), nav(7, '›')),
    ...C.areas.map(a => { const q = ms.filter(m => m.area === a.id); return q.length ? el('section.card', {}, el('h2', {}, a.name), ...q.map(m => el('div.q', {}, el('div', {}, el('b', {}, m.ask || m.label), el('small', {}, m.id === C.stepMetric && step ? `Era: ${step}` : goalText(m, w).split('. Desde')[0])), control(m, d, save)))) : null; }),
    C.money && (lastOfMonth(w) || w === TRIAL) && el('section.card', {}, el('h2', {}, 'Saldo del mes'), el('div.q', {}, el('label', { htmlFor: 'f-money' }, C.money.ask), el('input', { id: 'f-money', type: 'text', inputMode: 'decimal', placeholder: 'Por ejemplo, 4.570', value: d.money, oninput: e => { d.money = e.target.value; save(); } }))),
    goals.length && gbox,
    notesCard(),
    el('section.card', {}, el('h2', {}, 'La semana que viene'), text('focus', 'Una sola cosa en la que centrarte', 'Mi foco es…'), text('step', 'Un paso pequeño fuera de tu zona de confort', 'Voy a…')),
    left, err,
    el('button.btn.main.big', { onclick: () => {
      const m = parse(d.money || ''); if (Number.isNaN(m)) { err.textContent = 'Revisa el saldo: tiene que ser un número.'; $('f-money').focus(); return; }
      if (m !== null) put('money', w > today() ? today() : w, { v: m });
      put('weeks', w, { v: Object.fromEntries(Object.entries(d.v).filter(([, v]) => v !== null)), focus: d.focus.trim(), step: d.step.trim() });
      store.del(DRAFT + w); go('week');
    } }, 'Guardar check-in'),
  ];
}

// ---- Mi año
function chart(pts, line, fmtV, x0, x1) {
  const W = innerWidth < 700 ? 340 : 600, H = W === 340 ? 150 : 190, L = 6, R = 6, T = 14, B = 24, all = [...pts, ...line].map(p => p.v), max = Math.max(1, ...all) * 1.08;
  const X = d => L + (day(d) - day(x0)) / (day(x1) - day(x0)) * (W - L - R), Y = v => T + (1 - v / max) * (H - T - B);
  const path = (P, st) => P.map((p, i) => (i ? st ? `H${X(p.d)}V${Y(p.v)}` : `L${X(p.d)} ${Y(p.v)}` : `M${X(p.d)} ${Y(p.v)}`)).join('');
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
  s.append(svg('line', { x1: L, x2: W - R, y1: Y(0), y2: Y(0), class: 'axis' }));
  if (line.length) s.append(svg('path', { d: path(line, line.step), class: 'goal-line' }));
  if (pts.length > 1) s.append(svg('path', { d: path(pts), class: 'real' }));
  for (const p of pts) s.append(svg('circle', { cx: X(p.d), cy: Y(p.v), r: 5, class: 'pt' }, svg('title', {}, `${fmt(p.d)}: ${fmtV(p.v)}`)));
  for (const [d, a] of [[x0, 'start'], [x1, 'end']]) s.append(svg('text', { x: a === 'start' ? L : W - R, y: H - 5, 'text-anchor': a }, fmt(d, { month: 'short' })));
  return s;
}
function year() {
  const cur = sunday(), C = doc.config, done = YEAR.filter(filled);
  const grid = el('div.grid', {}, YEAR.map((w, i) => {
    const r = result(w), b = el('button', { disabled: w > cur, title: `Semana del ${span(w)}${r.n ? `: ${r.ok} de ${r.n}` : ''}`, ariaLabel: `Semana ${i + 1}, ${span(w)}${filled(w) ? `, ${r.ok} de ${r.n} metas` : ', sin rellenar'}`, onclick: () => openWeek(w) }, String(i + 1));
    if (filled(w)) { b.classList.add('on'); b.style.setProperty('--r', r.share || 0); }
    if (w === cur) b.classList.add('cur');
    return b;
  }));
  const cards = [];
  if (C.money) {
    const M = C.money, pts = [M.start, ...balances()].filter(p => p.d >= M.start.d), b = balance();
    cards.push(el('section.card', {}, el('h2', {}, M.label), hidden ? el('p', {}, '•••') : [el('small', {}, `${eur(b.v)} hoy. Línea de puntos: lo previsto`), chart(pts, plan(), eur, M.start.d, pts.at(-1).d > plan().at(-1).d ? '2027-12-31' : plan().at(-1).d)]));
  }
  for (const m of C.metrics.filter(m => m.chart)) {
    const pts = done.filter(w => val(m, w) !== null).map(w => ({ d: w, v: val(m, w) })), line = YEAR.filter(w => target(m, w) !== null).map(w => ({ d: w, v: target(m, w) })); line.step = true;
    cards.push(el('section.card', {}, el('h2', {}, priv(m.private, m.label)), hidden && m.private ? el('p', {}, '•••') : !pts.length ? el('small', {}, 'Saldrá aquí tras tu primer check-in de 2027.') : [el('small', {}, `Última semana: ${pts.at(-1).v}. Línea de puntos: tu meta`), chart(pts, line, String, FIRST, LAST)]));
  }
  return [el('h1', {}, 'Mi año'), el('section.card', {}, el('h2', {}, `${done.length} de 52 semanas`), el('small', {}, 'Más brillo, mejor semana. Toca una para verla o rellenarla.'), grid), el('div.cards', {}, cards)];
}

// ---- Ajustes
function settings() {
  const copy = () => { const u = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 1)], { type: 'application/json' })), a = el('a', { href: u, download: `copia-2027-${today()}.json` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 9999); };
  openDlg(el('h2', {}, 'Ajustes'), el('p', {}, statusWhy || `${$('sync').textContent}. Cada cambio queda en tu repositorio privado, con su historial.`),
    el('div.stack', {}, el('button.btn', { onclick: () => { sync(); $('dlg').close(); } }, 'Sincronizar ahora'), el('button.btn', { onclick: copy }, 'Descargar una copia'), prompt && el('button.btn', { onclick: install }, 'Instalar en este PC'),
      toggler('Cambiar el archivo de objetivos', () => filePick(() => { $('dlg').close(); render(); })),
      toggler('Desconectar este dispositivo', () => el('div', {}, el('p', {}, 'Se borran la clave y los datos de este dispositivo. Los del repositorio siguen ahí. Lo que no se haya subido se pierde.'), el('button.btn', { onclick: () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith('app-2027:')) localStorage.removeItem(k); } catch {} location.reload(); } }, 'Sí, desconectar')))));
}
async function install() { if (!prompt) return; prompt.prompt(); await prompt.userChoice; prompt = null; render(); }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; if (view === 'week') render(); });

document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); onRemote(); } });
addEventListener('online', sync);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
render(); sync();
