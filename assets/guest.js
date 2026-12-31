'use strict';
addEventListener('hashchange', () => location.reload());
(async () => {
  const t = linkToken(), KEY = `fotopista:${t}`;
  let ev, drafts = [], busy = false;
  const hasCamera = matchMedia('(any-pointer: coarse)').matches; // en una PC el botón de cámara abriría un archivo
  let mine = [];
  try { mine = JSON.parse(localStorage.getItem(KEY)) || []; } catch { /* sin almacenamiento */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* modo privado */ } };
  const status = (text, bad) => { $('#status').textContent = text; $('#status').className = bad ? 'error' : ''; };

  try { ev = await api('GET', `/invitado/${t}`); }
  catch (e) { $('#fail').hidden = false; $('#failText').textContent = e.message; return; }
  dress(ev);
  document.title = $('#name').textContent = ev.name;
  $('#date').textContent = niceDate(ev.date);
  if (ev.background && ev.theme !== 'flores') {
    $('.hero').classList.add('pic');
    $('.hero').style.backgroundImage = `linear-gradient(rgb(0 0 0 / .55), rgb(0 0 0 / .55)), url("${photo(ev.background)}")`;
  }
  if (ev.approve) $('#intro').textContent = 'Tu foto aparece en la pantalla cuando el organizador la aprueba.';
  if (ev.gallery) { $('#gallery').hidden = false; $('#gallery').href = link('galeria', ev.gallery); }
  if (!ev.accepting) { $('#shoot').disabled = $('#pick').disabled = true; status('Ahora no se reciben fotos. Volvé a entrar más tarde.'); }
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
  async function send(d) {
    for (let attempt = 0; ; attempt++) {
      try { return await api('POST', `/invitado/${t}/fotos`, photoForm(d.blob, { miniatura: d.small, autor: $('#author').value.trim(), dedicatoria: d.text.value.trim().replace(/\s+/g, ' ') })); }
      catch (e) {
        if (attempt === 2 || !(e.status === 0 || e.status === 400 || e.status >= 500)) throw e;
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
  }
  // Cada borrador es { blob, small, view, text }: se manda recién cuando la persona toca Enviar.
  function drawDrafts() {
    const n = drafts.length;
    $('#draftBox').hidden = !n;
    $('#shoot').textContent = n ? 'Sacar otra foto' : 'Sacar una foto';
    $('#pick').textContent = n ? 'Agregar de la galería' : 'Elegir de la galería';
    $('#shoot').className = n ? '' : `${hasCamera ? 'primary ' : ''}big`;
    $('#pick').className = n ? '' : `${hasCamera ? '' : 'primary '}big`;
    $('#shoot').disabled = $('#pick').disabled = busy || !ev.accepting;
    $('#send').disabled = busy;
    $('#send').textContent = n === 1 ? 'Enviar foto' : `Enviar ${n} fotos`;
    $('#drafts').querySelectorAll('textarea, button').forEach((x) => { x.disabled = busy; });
  }
  function addDraft(blob, small) {
    const d = { blob, small, url: URL.createObjectURL(small) };
    d.text = el('textarea', { maxLength: 140, rows: 3, placeholder: '¡Felicidades! Los queremos mucho.' });
    d.view = el('div', { className: 'draft' }, el('img', { src: d.url, alt: 'Foto por enviar' }),
      el('div', {}, el('label', { className: 'field' }, 'Dedicatoria (opcional)', d.text), el('button', { textContent: 'Quitar foto', onclick: () => { drop(d); status(''); } })));
    drafts.push(d);
    $('#drafts').append(d.view);
  }
  function drop(d) { drafts = drafts.filter((x) => x !== d); d.view.remove(); URL.revokeObjectURL(d.url); drawDrafts(); }

  async function prepare(files) {
    let bad = 0, lastError = '';
    busy = true; drawDrafts();
    for (const [i, file] of files.entries()) {
      status(files.length === 1 ? 'Preparando la foto…' : `Preparando ${i + 1} de ${files.length}…`);
      try { const blob = await shrink(file); addDraft(blob, await shrink(blob, 480, 0.7)); } catch (e) { bad++; lastError = e.message; }
    }
    busy = false; drawDrafts();
    status(bad ? lastError : '', !!bad);
    if (drafts.length) $('#draftBox').scrollIntoView({ block: 'start' });
  }
  async function run() {
    if (busy || !drafts.length) return;
    busy = true; drawDrafts();
    const all = [...drafts];
    let ok = 0, failed = 0, lastError = '';
    for (const d of all) {
      status(all.length === 1 ? 'Enviando tu foto…' : `Enviando ${ok + failed + 1} de ${all.length}…`);
      try {
        const r = await send(d);
        mine.unshift({ id: r.id, key: r.key, preview: await thumb(d.blob).catch(() => null) });
        store(); drawMine(); drop(d); ok++;
      } catch (e) { failed++; lastError = e.message; }
    }
    busy = false; drawDrafts();
    const done = ok === 1 ? 'Listo, recibimos tu foto.' : `Listo, recibimos tus ${ok} fotos.`;
    if (failed) status(`${ok ? done + ' ' : ''}No se ${failed === 1 ? 'pudo enviar 1 foto' : `pudieron enviar ${failed} fotos`}: ${lastError}`, true);
    else status(done);
  }
  // Dos botones: en muchos Android un solo selector abre la galería y no ofrece la cámara.
  $('#shoot').onclick = () => $('#camera').click();
  $('#pick').onclick = () => $('#file').click();
  $('#camera').onchange = $('#file').onchange = (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length && !busy) prepare(files); };
  $('#send').onclick = run;
  $('#shoot').hidden = !hasCamera;
  drawDrafts();
  drawMine();
})();
