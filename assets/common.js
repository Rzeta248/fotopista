'use strict';
const $ = (s, root = document) => root.querySelector(s);
const HOST = 'https://bizapfhhcqnsbixufoec.supabase.co';
const ROOT = new URL('..', document.currentScript.src).href; // funciona en cualquier carpeta o dominio
const link = (page, token) => `${ROOT}${page}/#${token}`;
const photo = (path, small) => `${HOST}/storage/v1/object/public/fotos/${path}${small ? '-m' : ''}.jpg`;
const linkToken = () => location.hash.slice(1) || 'sin-codigo';
function qr(text) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  return 'data:image/svg+xml,' + encodeURIComponent(code.createSvgTag({ cellSize: 8, margin: 32, scalable: true }));
}
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter((k) => k !== null && k !== undefined));
  return n;
}
const session = {
  get: () => { try { return localStorage.getItem('fotopista:sesion') || ''; } catch { return ''; } },
  set: (v) => { try { v ? localStorage.setItem('fotopista:sesion', v) : localStorage.removeItem('fotopista:sesion'); } catch { /* sin almacenamiento */ } },
};
async function api(method, url, body, headers = {}) {
  const isForm = body instanceof FormData;
  if (url.startsWith('/admin/')) headers = { ...headers, 'X-Sesion': session.get() };
  let r;
  try {
    r = await fetch(`${HOST}/functions/v1/api${url}`, {
      method,
      headers: { ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body && !isForm ? JSON.stringify(body) : body,
    });
  } catch { throw Object.assign(new Error('No hay conexión. Revisá internet y probá de nuevo.'), { status: 0 }); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Algo falló. Probá de nuevo.'), { status: r.status });
  return data;
}
function paint(color) {
  const v = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  document.documentElement.style.setProperty('--accent', color);
  document.documentElement.style.setProperty('--on-accent', lum > 0.183 ? '#14211f' : '#fff');
}
// Aspecto del evento: color solo, o el diseño con flores (que trae su propio dorado).
function dress(ev) {
  const flores = ev.theme === 'flores';
  document.body.classList.toggle('flores', flores);
  paint(flores ? '#8a5a12' : ev.color);
}
const niceDate = (d) => new Date(d + 'T12:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
// Achica la foto y la vuelve a guardar: pesa menos y pierde los datos ocultos (como la ubicación).
async function shrink(file, max = 1600, quality = 0.8) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    // onload y no decode(): decode() queda en espera si la persona cambia de app.
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('No pudimos abrir esa foto. Probá con otra o con una captura.')); img.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = el('canvas', { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) });
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality));
    if (!blob) throw new Error('No pudimos preparar esa foto.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
function photoForm(blob, extra = {}) {
  const f = new FormData();
  f.set('foto', blob, 'foto.jpg');
  for (const [k, v] of Object.entries(extra)) v instanceof Blob ? f.set(k, v, k + '.jpg') : f.set(k, v);
  return f;
}
