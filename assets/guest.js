'use strict';
addEventListener('hashchange', () => location.reload());
(async () => {
  const t = linkToken(), KEY = `fotopista:${t}`;
  let ev, queue = [], busy = false;
  let mine = [];
  try { mine = JSON.parse(localStorage.getItem(KEY)) || []; } catch { /* sin almacenamiento */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* modo privado */ } };
  const status = (text, bad) => { $('#status').textContent = text; $('#status').className = bad ? 'error' : ''; };

  try { ev = await api('GET', `/invitado/${t}`); }
  catch (e) { $('#fail').hidden = false; $('#failText').textContent = e.message; return; }
  paint(ev.color);
  document.title = $('#name').textContent = ev.name;
  $('#date').textContent = niceDate(ev.date);
  if (ev.background) {
    $('.hero').classList.add('pic');
    $('.hero').style.backgroundImage = `linear-gradient(rgb(0 0 0 / .55), rgb(0 0 0 / .55)), url("${photo(ev.background)}")`;
  }
  if (ev.approve) $('#intro').textContent = 'Tu foto aparece en la pantalla cuando el organizador la aprueba.';
  if (ev.gallery) { $('#gallery').hidden = false; $('#gallery').href = link('galeria', ev.gallery); }
  if (!ev.accepting) { $('#pick').disabled = true; status('Ahora no se reciben fotos. Volvé a entrar más tarde.'); }
  $('#page').hidden = false;

  function drawMine() {
    $('#mineBox').hidden = !mine.length;
    $('#mine').replaceChildren(...mine.map((p) => el('figure', {},
      p.preview ? el('img', { src: p.preview, alt: 'Foto que subiste' }) : null,
      el('button', { className: 'danger', textContent: 'Borrar', onclick: async (e) => {
        if (!confirm('¿Borrar esta foto? No se puede deshacer.')) return;
        e.target.disabled = true;
        try {
          await api('DELETE', `/invitado/${t}/fotos/${p.id}`, null, { 'X-Clave': p.key });
          mine = mine.filter((x) => x.id !== p.id); store(); drawMine(); status('Foto borrada.');
        } catch (err) { status(err.message, true); e.target.disabled = false; }
      } }))));
  }
  // Miniatura chica: se guarda en el teléfono para poder borrar la foto después.
  async function thumb(blob) {
    const small = await shrink(blob, 160);
    return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(null); f.readAsDataURL(small); });
  }
  // Con señal floja se corta la subida: reintenta dos veces antes de avisar.
  async function send(blob, small) {
    for (let attempt = 0; ; attempt++) {
      try { return await api('POST', `/invitado/${t}/fotos`, photoForm(blob, { miniatura: small, autor: $('#author').value.trim() })); }
      catch (e) {
        if (attempt === 2 || !(e.status === 0 || e.status === 400 || e.status >= 500)) throw e;
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
  }
  async function run() {
    if (busy) return;
    busy = true; $('#pick').disabled = true; $('#retry').hidden = true;
    const total = queue.length, failed = [];
    let ok = 0, lastError = '';
    for (const file of queue) {
      status(`Subiendo ${ok + failed.length + 1} de ${total}…`);
      try {
        const blob = await shrink(file);
        const small = await shrink(blob, 480, 0.7);
        const r = await send(blob, small);
        mine.unshift({ id: r.id, key: r.key, preview: await thumb(blob).catch(() => null) });
        store(); drawMine(); ok++;
      } catch (e) { failed.push(file); lastError = e.message; }
    }
    queue = failed; busy = false; $('#pick').disabled = false; $('#retry').hidden = !failed.length;
    const done = ok === 1 ? 'Listo, recibimos tu foto.' : `Listo, recibimos tus ${ok} fotos.`;
    if (failed.length) status(`${ok ? done + ' ' : ''}No se ${failed.length === 1 ? 'pudo subir 1 foto' : `pudieron subir ${failed.length} fotos`}: ${lastError}`, true);
    else status(done);
  }
  $('#pick').onclick = () => $('#file').click();
  $('#file').onchange = (e) => { queue.push(...e.target.files); e.target.value = ''; if (queue.length) run(); };
  $('#retry').onclick = run;
  drawMine();
})();
