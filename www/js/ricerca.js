/* Ricerca in tutte le puntate (Cerca): titoli, note e trascrizioni già scaricate, con salto al punto.
   I risultati delle proprie puntate vengono prima dei podcast nuovi del catalogo. */
'use strict';

var VR2 = { testi: {} };   // eid -> note in testo piano minuscolo (calcolate una volta)
function notePiane(e) {
  var k = e.id + '|' + (e.note || '').length;
  return VR2.testi[k] || (VR2.testi[k] = testoPiano(e.note || '').toLowerCase());
}
function frammento(testo, q, quanto) {
  var i = testo.toLowerCase().indexOf(q); if (i < 0) return '';
  var a = Math.max(0, i - (quanto || 50)), z = Math.min(testo.length, i + q.length + (quanto || 50));
  return (a ? '…' : '') + testo.slice(a, z).trim() + (z < testo.length ? '…' : '');
}
function cercaLocale(q) {
  q = q.trim().toLowerCase();
  if (q.length < 3) return Promise.resolve([]);
  var r = [];
  Object.keys(S.ep).forEach(function (pid) {
    if (!S.podcast[pid]) return;
    S.ep[pid].forEach(function (e) {
      if (e.titolo.toLowerCase().indexOf(q) >= 0) r.push({ e: e, dove: 'titolo', p: 3 });
      else if (notePiane(e).indexOf(q) >= 0) r.push({ e: e, dove: 'note', x: frammento(testoPiano(e.note || ''), q), p: 1 });
    });
  });
  return (window.trascrizioniSalvate ? trascrizioniSalvate() : Promise.resolve({})).then(function (tr) {
    Object.keys(tr).forEach(function (eid) {
      var e = puntata(eid); if (!e) return;
      var g = tr[eid].find(function (s) { return s.x.toLowerCase().indexOf(q) >= 0; }); if (!g) return;
      var gia = r.find(function (x) { return x.e.id === eid; });
      var voce = { e: e, dove: 'testo', x: frammento(g.x, q, 60), t: g.t, p: 2 };
      if (gia) { if (gia.dove !== 'titolo') Object.assign(gia, voce); else gia.t = g.t; } else r.push(voce);
    });
    r.sort(function (a, b) { return b.p - a.p || (b.e.data || 0) - (a.e.data || 0); });
    return r.slice(0, 40);
  });
}
function htmlLocale(q) {
  var l = V.cerca.loc; if (!l || !l.length) return '';
  var rx = new RegExp('(' + q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
  return '<h3 class="sez">' + T('Nelle tue puntate') + ' · ' + l.length + '</h3>' + l.slice(0, V.cerca.locTutte ? 40 : 6).map(function (x, i) {
    var p = S.podcast[x.e.pid] || {};
    return '<div class="riga" data-a="locVai" data-i="' + i + '"><div class="c">' + cop(p) + '</div><div class="t"><small>' + esc(p.titolo) + '</small><b>' + esc(x.e.titolo).replace(rx, '<mark>$1</mark>') + '</b>' +
      (x.x ? '<span class="loc-x">' + (x.dove === 'testo' && x.t != null ? '<em>' + durata(x.t) + '</em> ' : '') + esc(x.x).replace(rx, '<mark>$1</mark>') + '</span>' : '<span>' + dataBreve(x.e.data) + '</span>') + '</div></div>';
  }).join('') + (l.length > 6 && !V.cerca.locTutte ? '<button class="mostra-arch" data-a="locTutte">' + T('Mostra tutte') + '</button>' : '') +
    (V.cerca.ris && V.cerca.ris.length ? '<h3 class="sez">' + T('Nuovi podcast') + '</h3>' : '');
}
AZ.locVai = function (el) {
  var x = V.cerca.loc[+el.dataset.i]; if (!x) return;
  if (x.t != null) { ascolta(x.e.id, x.t); AZ.apriLettore(); if (window.VT) VT.q = ''; return; } // trovata nella trascrizione: si parte da lì
  foglioEp(x.e.id);
};
AZ.locTutte = function () { V.cerca.locTutte = true; $('#ris').innerHTML = risCerca(); };
