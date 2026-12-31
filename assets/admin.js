'use strict';
(() => {
  const app = $('#app');
  let timer;
  const fail = (box) => (e) => { if (e.status === 401) return login(); box.textContent = e.message; box.className = 'error'; };
  const note = () => el('p', { role: 'status' });
  const field = (label, input) => el('label', { className: 'field' }, label, input);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function show(...kids) { clearInterval(timer); app.replaceChildren(...kids); scrollTo(0, 0); }

  function login() {
    $('#logout').hidden = true;
    const pass = el('input', { type: 'password', autocomplete: 'current-password', required: true }), msg = note();
    show(el('form', { className: 'card stack narrow', onsubmit: async (e) => {
      e.preventDefault();
      try { session.set((await api('POST', '/entrar', { password: pass.value })).session); route(); } catch (err) { msg.textContent = err.message; msg.className = 'error'; }
    } }, el('h1', { textContent: 'Entrar' }), field('Clave del organizador', pass),
      el('p', { className: 'small muted', textContent: 'La sesión queda abierta 7 días en este dispositivo.' }),
      el('button', { className: 'primary', textContent: 'Entrar' }), msg));
    pass.focus();
  }

  async function home() {
    paint('#d81e5b');
    const msg = note();
    let d;
    try { d = await api('GET', '/admin/inicio'); } catch (e) { show(msg); return fail(msg)(e); }
    $('#logout').hidden = false;
    const name = el('input', { required: true, maxLength: 80, placeholder: 'Los 15 de Mile' });
    const now = new Date();
    const date = el('input', { type: 'date', required: true, value: new Date(now - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) });
    const oldPass = el('input', { type: 'password', autocomplete: 'current-password', required: true });
    const newPass = el('input', { type: 'password', autocomplete: 'new-password', minLength: 12, required: true }), passMsg = note();
    show(el('div', { className: 'stack' }, el('h1', { textContent: 'Tus eventos' }),
      ...d.events.map((ev) => el('button', { className: 'card event-link', onclick: () => { location.hash = ev.id; } },
        el('span', {}, el('strong', { textContent: ev.name }), el('span', { className: 'muted', textContent: niceDate(ev.date) })),
        el('span', { className: 'muted', textContent: count(ev.visible, 'foto', 'fotos') }))),
      d.events.length ? null : el('p', { className: 'muted', textContent: 'Todavía no creaste ninguno. Empezá con el nombre y la fecha.' }),
      el('form', { className: 'card stack', onsubmit: async (e) => {
        e.preventDefault();
        try { location.hash = (await api('POST', '/admin/eventos', { name: name.value, date: date.value })).id; } catch (err) { fail(msg)(err); }
      } }, el('h2', { textContent: 'Crear evento' }), field('Nombre', name), field('Fecha', date), el('div', {}, el('button', { className: 'primary', textContent: 'Crear evento' })), msg),
      el('form', { className: 'card stack', onsubmit: async (e) => {
        e.preventDefault();
        try { await api('PUT', '/admin/clave', { password: oldPass.value, next: newPass.value }); e.target.reset(); passMsg.className = ''; passMsg.textContent = 'Clave cambiada. Se cerraron las sesiones en otros dispositivos.'; }
        catch (err) { passMsg.textContent = err.message; passMsg.className = 'error'; }
      } }, el('h2', { textContent: 'Cambiar clave' }), field('Clave actual', oldPass), field('Clave nueva (12 caracteres o más)', newPass), el('div', {}, el('button', { textContent: 'Cambiar clave' })), passMsg)));
  }

  async function event(id) {
    const msg = note(), url = `/admin/eventos/${id}`;
    let ev;
    try { ev = await api('GET', url); } catch (e) { show(msg, el('button', { textContent: 'Volver', onclick: () => { location.hash = ''; } })); return fail(msg)(e); }
    $('#logout').hidden = false;
    paint(ev.color);
    const patch = async (body) => { try { ev = { ...ev, ...(await api('PATCH', url, body)) }; paint(ev.color); msg.className = ''; msg.textContent = 'Cambios guardados.'; } catch (e) { fail(msg)(e); } };
    const check = (key, title, help) => el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: ev[key], onchange: async (e) => { await patch({ [key]: e.target.checked }); e.target.checked = ev[key]; } }),
      el('span', {}, el('strong', { textContent: title }), el('span', { className: 'small muted', style: 'display:block', textContent: help })));
    const name = el('input', { value: ev.name, maxLength: 80, required: true }), date = el('input', { type: 'date', value: ev.date, required: true });
    const theme = el('select', { onchange: () => { colorField.hidden = theme.value === 'flores'; } }, el('option', { value: '', textContent: 'Simple' }), el('option', { value: 'flores', textContent: 'Flores y dorado' }));
    theme.value = ev.theme || '';
    const color = el('input', { type: 'color', value: ev.color }), seconds = el('input', { type: 'number', min: 3, max: 60, value: ev.seconds, required: true });
    const colorField = field('Color', color);
    colorField.hidden = theme.value === 'flores';
    const title = el('h1', { textContent: ev.name });
    const file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      try { ev = { ...ev, ...(await api('PUT', url + '/fondo', photoForm(await shrink(f)))) }; noBg.hidden = false; msg.className = ''; msg.textContent = 'Imagen cambiada.'; } catch (err) { fail(msg)(err); }
    } });
    const noBg = el('button', { type: 'button', textContent: 'Quitar imagen', hidden: !ev.background, onclick: async () => { try { ev = { ...ev, ...(await api('DELETE', url + '/fondo')) }; noBg.hidden = true; msg.className = ''; msg.textContent = 'Imagen quitada.'; } catch (e) { fail(msg)(e); } } });
    const grid = el('div', { className: 'photos' }), summary = el('p', { className: 'muted' });

    let last = '';
    function photos() {
      const key = JSON.stringify(ev.photos);
      if (key === last) return;
      last = key;
      const n = (s) => ev.photos.filter((p) => p.state === s).length;
      summary.textContent = ev.photos.length ? [count(n('visible'), 'visible', 'visibles'), n('pending') && `${n('pending')} por aprobar`, n('hidden') && count(n('hidden'), 'oculta', 'ocultas')].filter(Boolean).join(', ') : 'Todavía no llegó ninguna.';
      const order = { pending: 0, visible: 1, hidden: 1 };
      const act = (fn) => async (e) => { e.target.disabled = true; try { await fn(); await refresh(); } catch (err) { fail(msg)(err); e.target.disabled = false; } };
      grid.replaceChildren(...[...ev.photos].sort((a, b) => order[a.state] - order[b.state]).map((p) => el('div', { className: `photo ${p.state === 'hidden' ? 'off' : ''}` },
        el('img', { loading: 'lazy', src: photo(p.path, true), alt: p.author ? `Foto de ${p.author}` : 'Foto sin nombre' }),
        el('div', { className: 'info' }, el('span', { className: 'small', textContent: (p.author || 'Sin nombre') + ({ pending: ' (por aprobar)', hidden: ' (oculta)' }[p.state] || '') }),
          p.message ? el('p', { className: 'small said', textContent: p.message }) : null,
          el('div', { className: 'row' },
            el('button', { className: p.state === 'pending' ? 'primary' : '', textContent: { visible: 'Ocultar', hidden: 'Mostrar', pending: 'Aprobar' }[p.state], onclick: act(() => api('PATCH', `/admin/fotos/${p.id}`, { state: p.state === 'visible' ? 'hidden' : 'visible' })) }),
            el('button', { className: 'danger', textContent: 'Borrar', onclick: (e) => confirm('¿Borrar esta foto? No se puede deshacer.') && act(() => api('DELETE', `/admin/fotos/${p.id}`))(e) }))))));
    }
    async function refresh() { const got = await api('GET', `${url}?v=${ev.v}`); if (!got.same) ev = got; if (location.hash.slice(1) === id) photos(); }

    show(el('div', { className: 'stack' },
      el('div', {}, el('button', { textContent: 'Volver a los eventos', onclick: () => { location.hash = ''; } })),
      el('div', { className: 'row between' }, title, el('a', { className: 'btn primary', href: link('pantalla', ev.screen), target: '_blank', textContent: 'Abrir pantalla' })), msg,
      el('div', { className: 'columns' },
        el('aside', { className: 'card stack' }, el('h2', { textContent: 'QR para invitados' }), el('img', { className: 'qr', src: qr(link('e', ev.guest)), alt: 'Código QR del evento' }),
          el('a', { className: 'url', href: link('e', ev.guest), target: '_blank', textContent: link('e', ev.guest) }),
          el('a', { className: 'btn', href: link('cartel', ev.guest), target: '_blank', textContent: 'Imprimir cartel' }), el('a', { className: 'btn', href: link('galeria', ev.gallery), target: '_blank', textContent: 'Abrir galería' })),
        el('div', { className: 'stack' },
          el('section', { className: 'card stack' }, el('h2', { textContent: 'Durante la fiesta' }),
            check('accepting', 'Recibir fotos', 'Si lo apagás, la pantalla sigue pero nadie puede subir más.'),
            check('approve', 'Aprobar antes de mostrar', 'Las fotos nuevas esperan tu visto bueno.'),
            check('share_gallery', 'Mostrar la galería a los invitados', 'Agrega el enlace en la página donde suben fotos.')),
          el('form', { className: 'card stack', onsubmit: async (e) => { e.preventDefault(); await patch({ name: name.value, date: date.value, color: color.value, theme: theme.value, seconds: Number(seconds.value) }); title.textContent = ev.name; } },
            el('h2', { textContent: 'Aspecto' }), field('Nombre', name), field('Fecha', date), field('Segundos por foto', seconds), field('Diseño', theme), colorField,
            el('div', { className: 'row' }, el('button', { type: 'button', textContent: 'Elegir imagen del evento', onclick: () => file.click() }), noBg, file),
            el('div', {}, el('button', { className: 'primary', textContent: 'Guardar cambios' }))))),
      el('section', { className: 'stack' }, el('div', {}, el('h2', { textContent: 'Fotos' }), summary), grid),
      el('section', { className: 'card stack' }, el('h2', { textContent: 'Borrar evento' }),
        el('p', { className: 'muted', textContent: `El evento y sus fotos se borran solos el ${new Date(ev.expires).toLocaleDateString('es-AR')}. Descargalas antes desde la galería.` }),
        el('div', {}, el('button', { className: 'danger', textContent: 'Borrar ahora', onclick: async () => {
          if (!confirm(`¿Borrar "${ev.name}" con todas sus fotos? No se puede deshacer.`)) return;
          try { await api('DELETE', url); location.hash = ''; } catch (e) { fail(msg)(e); }
        } })))));
    photos();
    timer = setInterval(() => refresh().catch((e) => { if (e.status === 401) login(); }), 4000);
  }
  function route() { clearInterval(timer); const id = location.hash.slice(1); return id ? event(id) : home(); }
  $('#logout').onclick = async () => { await api('POST', '/admin/salir').catch(() => {}); session.set(''); login(); };
  addEventListener('hashchange', route);
  if (session.get()) route(); else login();
})();
