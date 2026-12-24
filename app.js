'use strict';
const $ = id => document.getElementById(id);
const KEY = 'app-2027:key';
const REPO = `https://api.github.com/repos/${location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : 'mikellorite'}/app-2027-datos`;
const me = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? 'iphone' : 'pc';
const other = me === 'pc' ? 'iphone' : 'pc';
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const files = { pc: null, iphone: null }; // cada dispositivo escribe solo su archivo: nunca chocan
let key = null, busy = false;
try { key = localStorage.getItem(KEY); } catch {}

const say = (t, bad) => { $('msg').textContent = t; $('msg').className = bad ? 'bad' : ''; };
const enc = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o, null, 1))));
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
  if (e.status === 409 || e.status === 422) return 'Los datos han cambiado mientras guardabas. Pulsa otra vez.';
  return e.status ? `GitHub ha respondido con un error (${e.status}).` : 'No hay conexión con GitHub.';
}

async function load() {
  await Promise.all(['pc', 'iphone'].map(async k => {
    const f = await gh(`/contents/test/${k}.json`);
    files[k] = f && { sha: f.sha, d: dec(f.content) };
  }));
}
function render() {
  for (const k of ['pc', 'iphone']) {
    const d = files[k]?.d;
    $(k).classList.toggle('on', !!d);
    $('l' + k).classList.toggle('on', !!d);
    $(k).querySelector('span').textContent = d
      ? `${d.n} ${d.n === 1 ? 'vez' : 'veces'}\n${new Date(d.at).toLocaleTimeString('es-ES')}\n${d.installed ? 'con icono' : 'navegador'}` : 'Sin pulsar';
  }
  const pc = files.pc?.d, ph = files.iphone?.d;
  $('s1').classList.toggle('ok', !!pc);
  $('s2').classList.toggle('ok', ph?.saw > 0);
  $('s3').classList.toggle('ok', pc?.saw > 0);
  const name = other === 'pc' ? 'el PC' : 'el iPhone';
  if (pc?.saw > 0 && ph?.saw > 0) say('Funciona en los dos sentidos. Cierra la app, ábrela otra vez y comprueba que sigue así.');
  else if (files[other] && !(files[me]?.d.saw > 0)) say(`Llega lo que guardó ${name}. Ahora pulsa aquí.`);
  else if (files[me]) say(`Guardado. Ahora ve ${other === 'pc' ? 'al PC' : 'al iPhone'}.`);
  else say('Conectado. Pulsa el botón.');
}
async function refresh() {
  if (busy || !key || document.hidden) return;
  busy = true;
  try { await load(); render(); $('go').disabled = false; } catch (e) { say(why(e), true); }
  busy = false;
}
async function press() {
  if (busy) return;
  busy = true; $('go').disabled = true; say('Guardando…');
  try {
    await load();
    const d = { n: (files[me]?.d.n || 0) + 1, at: Date.now(), saw: files[other]?.d.n || 0, installed };
    const r = await gh(`/contents/test/${me}.json`, { method: 'PUT', body: JSON.stringify({ message: 'Prueba desde ' + me, content: enc(d), sha: files[me]?.sha }) });
    files[me] = { sha: r.content.sha, d };
    render();
  } catch (e) { say(why(e), true); }
  busy = false; $('go').disabled = false;
}
function show() {
  $('setup').hidden = !!key; $('test').hidden = $('steps').hidden = !key;
}
$('here').textContent = me === 'pc' ? 'desde el PC' : 'desde el iPhone';
$('go').onclick = press;
$('form').onsubmit = async e => {
  e.preventDefault();
  key = $('key').value.trim(); say('Comprobando la clave…');
  try {
    // Un carácter raro en la clave haría fallar la cabecera de la petición
    if (!/^[\w-]+$/.test(key)) throw { status: 401 };
    await gh('');
    localStorage.setItem(KEY, key); $('key').value = ''; show(); refresh();
  } catch (err) { key = null; say(why(err), true); }
};
$('out').onclick = () => { localStorage.removeItem(KEY); key = null; show(); say('Clave borrada de este dispositivo. Tus datos siguen en GitHub.'); };

let prompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; $('inst').hidden = false; });
addEventListener('appinstalled', () => { $('inst').hidden = true; });
$('inst').onclick = async () => { if (!prompt) return; prompt.prompt(); await prompt.userChoice; prompt = null; $('inst').hidden = true; };

document.addEventListener('visibilitychange', refresh);
setInterval(refresh, 15000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
if (!key && me === 'iphone' && !installed) say('Antes de conectar, añade esta página a la pantalla de inicio (Compartir › Añadir a pantalla de inicio) y ábrela desde su icono: el icono guarda la clave aparte de Safari.');
show(); refresh();
