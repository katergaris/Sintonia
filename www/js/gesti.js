/* Rifiniture del tatto: lettore che si chiude trascinandolo giù, mini lettore che si apre verso l'alto,
   tira per aggiornare, colore preso dalla copertina. Caricato dopo app.js. */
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
    return 'rgb(' + [r, g, b].map(function (v) { return Math.round(v / tot); }).join(',') + ')';
  } catch (e) { return null; }
}
/* mette --tinta su el appena la copertina è pronta; il colore si ricorda nel podcast */
function colora(el, img, p) {
  if (p && p.tinta && p.tintaDa === p.img) { el.style.setProperty('--tinta', p.tinta); return; }
  el.style.removeProperty('--tinta');
  if (!img) return;
  function fai() {
    var t = tintaDi(img); if (!t || !document.body.contains(img)) return;
    el.style.setProperty('--tinta', t);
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
  function fine() {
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

/* ---------- tira per aggiornare: Libreria dei podcast, Novità, pagina del podcast ---------- */
(function () {
  var g = null, ind = $('#tira'), SOGLIA = 64;
  function dove() {
    var top = V.pila[V.pila.length - 1];
    if (V.sel || V.selEp || V.cartella || foglioAperto || lettoreAperto() || V.aggiornando) return null;
    if (top) return top.tipo === 'podcast' && S.podcast[top.id] ? top.id : null;
    return V.scheda === 'novita' || V.scheda === 'libreria' && !inRadio() && S.ordine.length ? 'tutti' : null;
  }
  function chiudi() { ind.classList.remove('gira'); ind.style.transform = ''; ind.style.opacity = ''; }
  vista.addEventListener('touchstart', function (e) {
    g = null;
    if (e.touches.length !== 1 || vista.scrollTop > 0) return;
    var d = dove(); if (d) g = { x: e.touches[0].clientX, y: e.touches[0].clientY, dove: d, via: false, tira: 0 };
  }, { passive: true });
  vista.addEventListener('touchmove', function (e) {
    if (!g) return;
    if (e.touches.length !== 1 || tocco && (tocco.armato || tocco.via) || riga && riga.via) { if (g.via) { ind.classList.remove('segue'); chiudi(); } g = null; return; }
    var dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.via) {
      if (dy < -4 || Math.abs(dx) > 10 && Math.abs(dx) > dy) { g = null; return; }
      if (dy < 14) return;
      if (vista.scrollTop > 0) { g = null; return; }
      g.via = true; ind.classList.add('segue');
      clearTimeout(tLungo); tLungo = null;
    }
    if (e.cancelable) e.preventDefault();
    var t = Math.max(0, (dy - 14) * .5), prima = g.tira >= SOGLIA;
    g.tira = t > 90 ? 90 + (t - 90) * .2 : t; // più si tira, più resiste
    ind.style.opacity = Math.min(1, g.tira / 40);
    ind.style.transform = 'translate(-50%,' + g.tira + 'px) rotate(' + Math.round(g.tira * 3.4) + 'deg)';
    if (!prima && g.tira >= SOGLIA && navigator.vibrate) navigator.vibrate(10);
    ind.classList.toggle('pronto', g.tira >= SOGLIA);
  }, { passive: false });
  function fine() {
    if (!g || !g.via) { g = null; return; }
    var parte = g.tira >= SOGLIA, d = g.dove; g = null;
    sopprimiFino = Date.now() + 250;
    ind.classList.remove('segue', 'pronto');
    if (!parte) { chiudi(); return; }
    ind.style.opacity = 1; ind.style.transform = 'translate(-50%,56px)'; ind.classList.add('gira');
    var p = d === 'tutti' ? aggiornaTuttiUI() : aggiorna(d).then(function (n) { render(); toast(n.length ? n.length + ' ' + T('nuove') : T('Nessuna puntata nuova')); }, function () { toast(T('Aggiornamento non riuscito')); });
    Promise.resolve(p).then(chiudi, chiudi);
  }
  vista.addEventListener('touchend', fine);
  vista.addEventListener('touchcancel', fine);
})();

/* intestazione fissa: la linea sotto compare solo quando si è scesi */
vista.addEventListener('scroll', function () { vista.classList.toggle('scorsa', vista.scrollTop > 6); }, { passive: true });
