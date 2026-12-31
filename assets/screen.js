'use strict';
addEventListener('hashchange', () => location.reload());
(() => {
  const t = linkToken(), KEEP = 60, layers = [$('#a'), $('#b')];
  const cache = new Map(); // id -> blob URL; permite seguir proyectando si se corta la conexión
  let ev = null, photos = [], known = null, fresh = [], current = null, front = 0, showing = false, code = '';

  const lastShown = new Map();
  let turn = 0;
  // Primero las que hace más que no se ven: así una lluvia de fotos nuevas no tapa a las anteriores.
  const upcoming = () => [...photos].sort((a, b) => (lastShown.get(a.path) || 0) - (lastShown.get(b.path) || 0));
  let preloading = false;
  async function preload() {
    if (preloading) return;
    preloading = true;
    try { for (const p of [...fresh, ...upcoming()].slice(0, 12)) if (!cache.has(p.path)) await load(p); } catch { /* se reintenta en la próxima vuelta */ } finally { preloading = false; }
  }
  async function load(p) {
    if (cache.has(p.path)) return cache.get(p.path);
    const r = await fetch(photo(p.path));
    if (!r.ok) throw new Error('foto no disponible');
    const url = URL.createObjectURL(await r.blob());
    cache.set(p.path, url);
    for (const [id, u] of cache) {
      if (cache.size <= KEEP) break;
      if (id !== p.path && id !== current) { URL.revokeObjectURL(u); cache.delete(id); }
    }
    return url;
  }
  async function sync() {
    try {
      const got = await api('GET', `/pantalla/${t}${ev ? `?v=${ev.v}` : ''}`);
      if (got.same) { if (!current && photos.length) next(); preload(); return; }
      ev = got;
      dress(ev);
      document.title = $('#name').textContent = ev.name;
      const flores = ev.theme === 'flores', bg = ev.background ? photo(ev.background) : '';
      document.body.style.backgroundImage = bg && !flores ? `url("${bg}")` : '';
      // Con flores, la imagen del evento va entera en la espera: detrás de las fotos taparía su texto.
      $('#invite').hidden = !(bg && flores);
      if (bg && flores && $('#invite').src !== bg) $('#invite').src = bg;
      $('#wait').classList.toggle('card', !!bg && flores);
      $('#foot').textContent = ev.name;
      layers.forEach((l) => l.classList.toggle('plain', !!ev.background));
      if (code !== ev.guest) { code = ev.guest; $('#qrBig').src = qr(link('e', code)); }
      const ids = new Set(ev.photos.map((p) => p.path));
      if (known) fresh.push(...ev.photos.filter((p) => !known.has(p.path)));
      fresh = fresh.filter((p) => ids.has(p.path));
      known = ids;
      photos = ev.photos;
      for (const [id, u] of cache) if (!ids.has(id) && id !== current) { URL.revokeObjectURL(u); cache.delete(id); }
      if (current && !ids.has(current)) next(); // ocultada o borrada: sale enseguida
      else if (!current && photos.length) next();
      preload();
    } catch (e) {
      if (e.status === 404) { photos = []; fresh = []; ev = null; blank(); $('#msg').textContent = e.message; $('#qrBig').hidden = true; $('#name').textContent = ''; }
      else if (!ev) $('#msg').textContent = 'Sin conexión. Reintentando…';
    }
    frame();
  }
  function frame() {
    const on = !!current;
    $('#wait').hidden = on;
    $('#foot').hidden = !on;
    document.body.classList.toggle('inviting', !on && $('#wait').classList.contains('card')); // la invitación ya trae sus flores
    if (ev && !on) { $('#qrBig').hidden = !ev.accepting; $('#msg').textContent = ev.accepting ? 'Escaneá el código y subí la primera foto' : 'En un rato empezamos'; }
  }
  function blank() { current = null; layers.forEach((l) => l.classList.remove('on')); }
  let timer;
  async function next() {
    if (showing) return;
    showing = true;
    clearTimeout(timer);
    try {
      let shown = false;
      for (const p of [...fresh, ...upcoming()]) {
        let url;
        try { url = await load(p); } catch { continue; }
        fresh = fresh.filter((x) => x.path !== p.path);
        if (!photos.some((x) => x.path === p.path)) continue;
        shown = true;
        lastShown.set(p.path, ++turn);
        if (p.path === current) break;
        const l = layers[front ^= 1];
        await new Promise((ok) => { const img = $('img', l); img.onload = img.onerror = ok; img.src = url; });
        const img = $('img', l);
        l.style.setProperty('--r', (img.naturalWidth / img.naturalHeight) || 1);
        $('.blur', l).style.backgroundImage = `url("${url}")`;
        $('.text span', l).textContent = p.message; l.classList.toggle('said', !!p.message);
        $('.by', l).textContent = p.author; $('.by', l).hidden = !p.author;
        l.classList.add('on'); layers[front ^ 1].classList.remove('on');
        current = p.path;
        break;
      }
      if (!shown && !photos.some((p) => p.path === current)) blank();
    } finally { showing = false; }
    frame();
    timer = setTimeout(next, (ev?.seconds || 7) * 1000);
  }
  (async function poll() { await sync(); setTimeout(poll, 4000); })();

  const wake = () => navigator.wakeLock?.request('screen').catch(() => {});
  wake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  $('#full').onclick = () => document.documentElement.requestFullscreen?.().catch(() => {});
  document.addEventListener('fullscreenchange', () => { $('#full').hidden = !!document.fullscreenElement; });
  let idle;
  const awake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 4000); };
  ['mousemove', 'keydown', 'touchstart'].forEach((n) => addEventListener(n, awake));
  awake();
})();
