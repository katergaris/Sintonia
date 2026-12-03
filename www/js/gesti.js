/* Rifiniture del tatto: lettore che si chiude trascinandolo giù, mini lettore che si apre verso l'alto,
   colore preso dalla copertina. (Tira per aggiornare e la linea sotto l'intestazione sono stati tolti il
   2026-12-03: sull'emulatore rompevano la pressione lunga dopo uno scorrimento e facevano cadere il sistema.) Caricato dopo app.js. */
'use strict';

/* ---------- colore della copertina ---------- */
function tintaDi(img) { // tinta dominante, pesata sulla saturazione; null se l'immagine non si può leggere
  try {
    var c = document.createElement('canvas'), n = 20; c.width = c.height = n;
    var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n);
    var d = x.getImageData(0, 0, n, n).data, r = 0, g = 0, b = 0, tot = 0;
    for (var i = 0; i < d.length; i += 4) {
      var mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
      if (d[i + 3] < 128 || mx < 30 || mn > 235) continue; // niente nero, bianco e trasparente
      var p = .05 + (mx - mn) / 255;
      r += d[i] * p; g += d[i + 1] * p; b += d[i + 2] * p; tot += p;
    }
    if (!tot) return null;
    return [r, g, b].map(function (v) { return Math.round(v / tot); }).join(',');
  } catch (e) { return null; }
}
/* mette --tinta su el appena la copertina è pronta; il colore si ricorda nel podcast */
/* fondo pieno e opaco: la tinta mescolata alla carta del tema (le sfumature trasparenti sullo schermo intero
   facevano cadere il sistema grafico dell'emulatore) */
function metti(el, rgb) {
  if (!rgb || /rgb/.test(rgb)) { el.style.backgroundColor = ''; return; }
  var scuro = document.documentElement.dataset.tema === 'scuro', base = scuro ? [23, 21, 18] : [244, 239, 230], q = scuro ? .28 : .3;
  var c = rgb.split(',').map(function (v, i) { return Math.round(+v * q + base[i] * (1 - q)); });
  el.style.backgroundColor = 'rgb(' + c.join(',') + ')';
}
function colora(el, img, p) {
  if (p && p.tinta && p.tintaDa === p.img && !/rgb/.test(p.tinta)) { metti(el, p.tinta); return; }
  metti(el, null);
  if (!img) return;
  function fai() {
    var t = tintaDi(img); if (!t || !document.body.contains(img)) return;
    metti(el, t);
    if (p && S.podcast[p.id]) { p.tinta = t; p.tintaDa = p.img; salvaPodcast(); }
  }
  if (img.complete && img.naturalWidth) fai(); else img.addEventListener('load', fai, { once: true });
}

/* ---------- lettore: si trascina giù per chiuderlo ---------- */
(function () {
  var el = $('#lettore'), g = null;
  el.addEventListener('touchstart', function (e) {
    g = null;
    if (e.touches.length !== 1 || e.target.closest('.lt-barra')) return;
    var corpo = e.target.closest('.lt-corpo');
    if (corpo && corpo.scrollTop > 0) return;
    g = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), dy: 0, via: false };
  }, { passive: true });
  el.addEventListener('touchmove', function (e) {
    if (!g) return;
    var dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.via) {
      if (dy < -8 || Math.abs(dx) > 12 && Math.abs(dx) > dy) { g = null; return; }
      if (dy < 10) return;
      g.via = true; g.y += 10; el.classList.add('trascina');
    }
    if (e.cancelable) e.preventDefault();
    g.dy = Math.max(0, e.touches[0].clientY - g.y);
    el.style.transform = 'translateY(' + g.dy + 'px)';
  }, { passive: false });
  function fine(e) {
    // con un colpo veloce l'ultimo tratto del dito arriva solo al rilascio
    var t = e && e.type === 'touchend' && e.changedTouches && e.changedTouches[0];
    if (g && t) {
      var dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (!g.via && dy >= 40 && Math.abs(dx) < dy) { g.via = true; g.y += 10; }
      if (g.via) g.dy = Math.max(g.dy, t.clientY - g.y);
    }
    if (!g || !g.via) { g = null; return; }
    var chiude = g.dy > 140 || g.dy > 40 && g.dy / (Date.now() - g.t) > .5;
    g = null; sopprimiFino = Date.now() + 250;
    el.classList.remove('trascina');
    if (!chiude) { el.style.transform = ''; return; }
    chiudiStrato('lettore').then(function () { el.style.transform = ''; });
  }
  el.addEventListener('touchend', fine);
  el.addEventListener('touchcancel', fine);
})();

/* ---------- mini lettore: verso l'alto apre ---------- */
(function () {
  var y0 = null;
  $('#mini').addEventListener('touchstart', function (e) { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
  $('#mini').addEventListener('touchmove', function (e) {
    if (y0 == null || e.touches[0].clientY - y0 > -28) return;
    y0 = null; sopprimiFino = Date.now() + 250;
    if (!lettoreAperto()) AZ.apriLettore();
  }, { passive: true });
})();
