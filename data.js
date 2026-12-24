'use strict';
/* Datos: fechas, puntuación, guardado local y sincronización con el repositorio privado.
   doc = { config:{t,…}, weeks:{domingo:{t,…}}, notes:{id:{t,…}}, money:{fecha:{t,v}}, goals:{id:{t,v}} }
   Cada entrada lleva su hora "t": al mezclar PC y móvil gana la más reciente. */
const KEY = 'app-2027:key', LOCAL = 'app-2027:doc', DRAFT = 'app-2027:draft:';
const REPO = `https://api.github.com/repos/${location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : 'mikellorite'}/app-2027-datos`;
const FILE = '/contents/2027.json', MAPS = ['weeks', 'notes', 'money', 'goals'];
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

// ---- Fechas (siempre locales; cada semana se nombra por su domingo)
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const sunday = (s = today()) => add(s, (7 - day(s).getDay()) % 7);
const daysTo = s => Math.round((day(s) - day(today())) / 864e5);
const fmt = (s, o = { day: 'numeric', month: 'short' }) => day(s).toLocaleDateString('es-ES', o);
const FIRST = '2027-01-03', LAST = '2027-12-26', TRIAL = '2026-12-27';
const YEAR = []; for (let w = FIRST; w <= LAST; w = add(w, 7)) YEAR.push(w);
const lastOfMonth = w => add(w, 7).slice(0, 7) !== w.slice(0, 7);

// ---- Documento
const empty = () => ({ config: null, weeks: {}, notes: {}, money: {}, goals: {} });
let doc = { ...empty(), ...store.get(LOCAL) };

function merge(remote, local) {
  const out = empty(); let up = false, down = false;
  const pick = (r, l) => {
    if (l && (!r || l.t > r.t)) { up = true; return l; }
    if (r && (!l || r.t > l.t)) down = true;
    return r || null;
  };
  out.config = pick(remote.config, local.config);
  for (const m of MAPS) for (const k of new Set([...Object.keys(remote[m] || {}), ...Object.keys(local[m] || {})]).values()) out[m][k] = pick(remote[m]?.[k], local[m]?.[k]);
  return { out, up, down };
}
function put(map, k, v) {
  const old = k === null ? doc[map] : doc[map][k];
  const e = { ...v, t: Math.max(Date.now(), (old?.t || 0) + 1) };
  if (k === null) doc[map] = e; else doc[map][k] = e;
  if (!store.set(LOCAL, doc)) setStatus('No queda espacio en este dispositivo', true);
  sync();
}

// ---- GitHub
let key = null, syncing = false, again = false, timer = 0, remoteSeen = false;
let setStatus = () => {}, onRemote = () => {};
try { key = localStorage.getItem(KEY); } catch {}
const enc = o => {
  const b = new TextEncoder().encode(JSON.stringify(o, null, 1)); let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
};
const dec = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0))));
async function gh(path, opt = {}) {
  const r = await fetch(REPO + path, { ...opt, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + key } });
  if (r.ok) return r.json();
  if (r.status === 404 && !opt.method && path) return null; // el archivo aún no existe
  throw Object.assign(new Error('GitHub ' + r.status), { status: r.status });
}
function why(e) {
  if (e.status === 401) return 'GitHub no acepta la clave: está mal copiada o ha caducado.';
  if (e.status === 404) return 'La clave no ve el repositorio app-2027-datos. Revisa que lo marcaste al crearla.';
  if (e.status === 403) return 'La clave no puede escribir. «Contents» tiene que estar en «Read and write».';
  return e.status ? `GitHub ha respondido con un error (${e.status}).` : 'Sin conexión. Lo que apuntes se guarda aquí y se subirá luego.';
}
async function sync() {
  if (!key) return;
  if (syncing) { again = true; return; }
  syncing = true; clearTimeout(timer); setStatus('Guardando…');
  try {
    for (let i = 0; ; i++) {
      const f = await gh(FILE);
      if (!f) await gh(''); // distingue "aún no hay datos" de "la clave no llega al repositorio"
      const { out, up, down } = merge(f ? dec(f.content) : empty(), doc);
      const first = !remoteSeen; remoteSeen = true;
      doc = out; store.set(LOCAL, doc);
      if (up) {
        try { await gh(FILE, { method: 'PUT', body: JSON.stringify({ message: 'Actualización', content: enc(out), sha: f?.sha }) }); }
        catch (e) { if ((e.status === 409 || e.status === 422) && i < 4) { await new Promise(r => setTimeout(r, 300 * (i + 1))); continue; } throw e; }
      }
      setStatus('Guardado');
      if (down || first) onRemote();
      break;
    }
  } catch (e) { setStatus(e.status ? 'Error al guardar' : 'Sin conexión', true, why(e)); timer = setTimeout(sync, 60000); }
  syncing = false;
  if (again) { again = false; sync(); }
}

// ---- Metas y puntuación
const metrics = w => (doc.config?.metrics || []).filter(m => (!m.from || m.from <= w) && (!m.to || w <= m.to));
const target = (m, w) => { let v = null; for (const x of m.targets || []) if (x.from <= w) v = x.v; return v; };
const filled = w => !!doc.weeks[w]?.v;
const val = (m, w) => doc.weeks[w]?.v?.[m.id] ?? null;
// 0 a 1, o null si no se ha respondido o no hay meta
function ratio(m, w, values = doc.weeks[w]?.v) {
  let v = values?.[m.id] ?? null;
  if (v === null) return null;
  if (m.type === 'bool') return v ? 1 : 0;
  if (m.type === 'choice') return m.options.find(o => o.id === v)?.ok ? 1 : 0;
  const t = target(m, w);
  if (t === null) return null;
  if (m.per === 'month') for (let x = add(w, -7); x.slice(0, 7) === w.slice(0, 7); x = add(x, -7)) v += val(m, x) || 0;
  if (m.dir === 'max') return v <= t ? 1 : t ? Math.max(0, 1 - (v - t) / t) : 0;
  return t ? Math.min(1, v / t) : 1;
}
function result(w) {
  const r = metrics(w).map(m => ({ m, r: ratio(m, w) })).filter(x => x.r !== null);
  const ok = r.filter(x => x.r === 1).length;
  return { ok, n: r.length, share: r.length ? ok / r.length : null, bad: r.length > 0 && ok / r.length < .5, worst: r.filter(x => x.r < 1).sort((a, b) => a.r - b.r)[0]?.m };
}
const balances = () => Object.entries(doc.money).filter(([, e]) => e.v != null).map(([d, e]) => ({ d, v: e.v })).sort((a, b) => a.d < b.d ? -1 : 1);
function balance() { const b = balances(), s = doc.config?.money?.start; return b.at(-1) || s || null; }
function areaScore(a) {
  const M = doc.config.money;
  if (M?.area === a.id) { const b = balance(); return b ? Math.min(1, b.v / M.target) : null; }
  const cur = sunday(), weeks = [0, -7, -14, -21, -28].map(n => add(cur, n)).filter(w => filled(w) && (w >= FIRST || cur < FIRST)).slice(0, 4), r = [];
  for (const w of weeks) for (const m of metrics(w)) if (m.area === a.id) { const x = ratio(m, w); if (x !== null) r.push(x); }
  return r.length ? r.reduce((x, y) => x + y) / r.length : null;
}
// Semana que toca rellenar: la del domingo pasado si está vacía; si no, la actual
function due() {
  const c = sunday(), p = add(c, -7);
  if (c !== today() && p >= TRIAL && !filled(p)) return p;
  return c < TRIAL ? TRIAL : c > LAST ? LAST : c;
}
