'use strict';
addEventListener('hashchange', () => location.reload());
(async () => {
  $('#print').onclick = () => print();
  try {
    const ev = await api('GET', `/invitado/${linkToken()}`);
    paint(ev.color);
    document.title = $('#name').textContent = ev.name;
    $('#qr').src = qr(link('e', linkToken()));
  } catch (e) { $('#name').textContent = e.message; $('#print').hidden = true; }
})();
