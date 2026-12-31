'use strict';
addEventListener('hashchange', () => location.reload());
function saveAs(blob, name) {
  const url = URL.createObjectURL(blob);
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
}
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
// ZIP sin compresión: los JPEG ya vienen comprimidos.
async function zip(urls, progress) {
  const files = new Array(urls.length);
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < urls.length) {
      const i = next++, r = await fetch(urls[i]);
      if (r.ok) files[i] = await r.arrayBuffer().then((b) => ({ crc: crc32(new Uint8Array(b)), size: b.byteLength, blob: new Blob([b]) }));
      else if (![400, 404].includes(r.status)) throw new Error('descarga incompleta'); // 400/404: la borraron mientras tanto
      progress(++done);
    }
  }));
  const parts = [], central = [];
  let offset = 0, n = 0, dirSize = 0;
  const header = (size, values) => { const b = new DataView(new ArrayBuffer(size)); for (const [at, len, v] of values) len === 4 ? b.setUint32(at, v, true) : b.setUint16(at, v, true); return b.buffer; };
  for (const f of files) {
    if (!f) continue;
    const name = new TextEncoder().encode(`foto-${String(++n).padStart(4, '0')}.jpg`);
    parts.push(header(30, [[0, 4, 0x04034b50], [4, 2, 20], [12, 2, 0x21], [14, 4, f.crc], [18, 4, f.size], [22, 4, f.size], [26, 2, name.length]]), name, f.blob);
    central.push(header(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [14, 2, 0x21], [16, 4, f.crc], [20, 4, f.size], [24, 4, f.size], [28, 2, name.length], [42, 4, offset]]), name);
    offset += 30 + name.length + f.size;
    dirSize += 46 + name.length;
  }
  return new Blob([...parts, ...central, header(22, [[0, 4, 0x06054b50], [8, 2, n], [10, 2, n], [12, 4, dirSize], [16, 4, offset]])], { type: 'application/zip' });
}
(async () => {
  const t = linkToken(), view = $('#view');
  let photos = [], at = 0;
  const show = (i) => {
    at = (i + photos.length) % photos.length;
    const p = photos[at];
    $('#big').src = photo(p.path);
    $('#big').alt = p.author ? `Foto de ${p.author}` : 'Foto del evento';
  };
  $('#prev').onclick = () => show(at - 1);
  $('#next').onclick = () => show(at + 1);
  $('#save').onclick = async () => {
    try { saveAs(await (await fetch($('#big').src)).blob(), `foto-${photos.length - at}.jpg`); } catch { window.open($('#big').src, '_blank', 'noopener'); }
  };
  $('#close').onclick = () => view.close();
  view.onkeydown = (e) => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); };
  try {
    const ev = await api('GET', `/galeria/${t}`);
    paint(ev.color);
    photos = ev.photos;
    document.title = $('#name').textContent = ev.name;
    $('#sub').textContent = `${photos.length === 1 ? '1 foto' : photos.length + ' fotos'}. Disponibles hasta el ${new Date(ev.expires).toLocaleDateString('es-AR')}.`;
    if (!photos.length) { $('#empty').hidden = false; $('#empty').textContent = 'Todavía no hay fotos.'; return; }
    $('#zip').hidden = false;
    $('#zip').onclick = async () => {
      const b = $('#zip');
      b.disabled = true;
      try { saveAs(await zip(photos.map((p) => photo(p.path)).reverse(), (n) => { b.textContent = `Preparando ${n} de ${photos.length}`; }), 'fotos.zip'); b.textContent = 'Descargar todas'; }
      catch { b.textContent = 'No se pudo descargar. Reintentar'; }
      b.disabled = false;
    };
    $('#wall').append(...photos.map((p, i) => el('button', { onclick: () => { show(i); view.showModal(); } },
      el('img', { loading: 'lazy', src: photo(p.path, true), alt: p.author ? `Foto de ${p.author}` : 'Foto del evento' }))));
  } catch (e) { $('#name').textContent = 'No pudimos abrir la galería'; $('#sub').textContent = e.message; }
})();
