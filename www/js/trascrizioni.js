/* Trascrizioni dal feed (Podcasting 2.0 podcast:transcript): JSON, WebVTT, SRT, HTML o testo.
   Segmenti [{t: inizio, f: fine, x: testo, s: chi parla}] salvati in IndexedDB ("tr:<eid>") dopo il primo download.
   Scheda "Testo" del lettore: la riga in corso segue l'audio, un tocco salta lì, ricerca nel testo. */
'use strict';

var VT = { cache: {}, carico: {}, q: '', manuale: 0, ora: -1 };
var ORDINE_TR = ['application/json', 'text/vtt', 'application/x-subrip', 'application/srt', 'text/srt', 'text/html', 'text/plain'];

function haTrascrizione(e) { return !!(e && e.trascr && e.trascr.length); }
function sceltaTrascrizione(e) {
  var l = e.trascr.slice().sort(function (a, b) {
    var ia = ORDINE_TR.indexOf(a.tipo), ib = ORDINE_TR.indexOf(b.tipo);
    var la = (a.lingua || '').slice(0, 2) === LINGUA ? 0 : 1, lb = (b.lingua || '').slice(0, 2) === LINGUA ? 0 : 1;
    return la - lb || (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  return l[0];
}

/* ---------- formati ---------- */
function secTr(s) { // 00:01:02.500, 01:02,5 o 62.5
  s = String(s || '').trim().replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(s)) return +s;
  var p = s.split(':').map(Number); if (p.some(isNaN)) return 0;
  return p.reduce(function (a, b) { return a * 60 + b; }, 0);
}
function pulisciTr(x) { return testoPiano(String(x || '').replace(/<v\s+([^>]*)>/g, '').replace(/<\/?[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); }
function analizzaTrascrizione(testo, tipo) {
  testo = String(testo || '').replace(/^﻿/, '');
  if (/json/.test(tipo) || /^\s*\{/.test(testo)) {
    try {
      var j = JSON.parse(testo), seg = j.segments || [], out = [], cur = null;
      // molti JSON hanno una parola per segmento: si uniscono in frasi (punteggiatura, cambio di voce o 12 s)
      seg.forEach(function (g) {
        var x = String(g.body || '').trim(); if (!x) return;
        var t = +g.startTime || 0, f = +g.endTime || t, s = g.speaker || (cur ? cur.s : ''); // senza speaker: lo stesso di prima
        if (!cur || s !== cur.s || t - cur.t > 12 || /[.!?…]$/.test(cur.x)) { cur = { t: t, f: f, x: x, s: s }; out.push(cur); }
        else { cur.x += (/^[,.;:!?]/.test(x) ? '' : ' ') + x; cur.f = f; }
      });
      return out;
    } catch (e) { return []; }
  }
  if (/vtt|srt|subrip/.test(tipo) || /-->/.test(testo)) {
    var out2 = [];
    testo.replace(/\r/g, '').split(/\n\s*\n/).forEach(function (b) {
      var r = b.split('\n'), k = r.findIndex(function (x) { return /-->/.test(x); });
      if (k < 0) return;
      var m = r[k].split('-->'), x = r.slice(k + 1).join(' '), s = (/<v\s+([^>]+)>/.exec(x) || [])[1] || '';
      x = pulisciTr(x); if (!x) return;
      out2.push({ t: secTr(m[0]), f: secTr(m[1].trim().split(/\s/)[0]), x: x, s: s.trim() });
    });
    return out2;
  }
  // HTML o testo senza tempi: paragrafi
  var parti = /html/.test(tipo) || /<p[\s>]/i.test(testo) ? testo.split(/<\/p>|<br\s*\/?>/i) : testo.split(/\n\s*\n|\n/);
  return parti.map(pulisciTr).filter(Boolean).map(function (x) { return { t: null, f: null, x: x, s: '' }; });
}

/* ---------- download e cache ---------- */
function caricaTrascrizione(e) {
  if (VT.cache[e.id]) return Promise.resolve(VT.cache[e.id]);
  if (VT.carico[e.id]) return VT.carico[e.id];
  VT.carico[e.id] = DB.leggi('tr:' + e.id).then(function (gia) {
    if (gia && gia.length) return gia;
    var s = sceltaTrascrizione(e);
    return fetch(s.url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(function (t) {
      var seg = analizzaTrascrizione(t, s.tipo);
      if (seg.length) DB.scrivi('tr:' + e.id, seg);
      return seg;
    });
  }).then(function (seg) { VT.cache[e.id] = seg; delete VT.carico[e.id]; return seg; },
    function (err) { delete VT.carico[e.id]; VT.cache[e.id] = []; VT.errore = e.id; throw err; });
  return VT.carico[e.id];
}
/* trascrizioni già scaricate (per la ricerca in tutte le puntate) */
function trascrizioniSalvate() {
  var ids = []; Object.keys(S.ep).forEach(function (pid) { S.ep[pid].forEach(function (e) { if (haTrascrizione(e)) ids.push(e.id); }); });
  return Promise.all(ids.map(function (id) {
    return VT.cache[id] ? Promise.resolve([id, VT.cache[id]]) : DB.leggi('tr:' + id).then(function (s) { return [id, s || null]; }, function () { return [id, null]; });
  })).then(function (l) { var r = {}; l.forEach(function (x) { if (x[1] && x[1].length) r[x[0]] = x[1]; }); return r; });
}

/* ---------- scheda Testo ---------- */
function corpoTesto(e) {
  var seg = VT.cache[e.id];
  if (!seg) {
    caricaTrascrizione(e).then(function () { if (lettoreAperto() && V.lt === 'testo') renderLettore(); }, function () { if (lettoreAperto() && V.lt === 'testo') renderLettore(); });
    return '<div class="vuoto"><div class="carica"></div></div>';
  }
  if (!seg.length) return '<div class="vuoto">' + I('capitoli', 40, 1.4) + '<span>' + T('Testo non disponibile') + '</span></div>';
  var q = VT.q.trim().toLowerCase(), conTempi = seg[0].t != null, k = conTempi ? indiceTesto(seg, e.pos) : -1;
  VT.ora = k;
  var trovati = q ? seg.filter(function (g) { return g.x.toLowerCase().indexOf(q) >= 0; }).length : 0;
  return '<div class="tr-cerca"><input class="campo" id="campo-tr" type="search" enterkeyhint="search" placeholder="' + T('Cerca nel testo') + '" value="' + esc(VT.q) + '">' + (q ? '<span>' + trovati + '</span>' : '') + '</div>' +
    '<div class="tr-testo">' + seg.map(function (g, i) {
      var x = esc(g.x);
      if (q) x = x.replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>');
      return '<p class="' + (i === k ? 'ora' : '') + (conTempi ? '' : ' fermo') + '" data-i="' + i + '"' + (conTempi ? ' data-a="trVai" data-t="' + g.t + '"' : '') + '>' +
        (g.s && (i === 0 || seg[i - 1].s !== g.s) ? '<small>' + esc(g.s) + '</small>' : '') + x + '</p>';
    }).join('') + '</div>';
}
function indiceTesto(seg, pos) { var k = -1; for (var i = 0; i < seg.length; i++) { if (seg[i].t <= pos + .2) k = i; else break; } return k; }
/* chiamata a ogni aggiornamento del tempo: evidenzia la riga e, se l'utente non sta scorrendo, la porta al centro */
function tempoTesto(e) {
  if (V.lt !== 'testo' || !lettoreAperto()) return;
  var seg = VT.cache[e.id]; if (!seg || !seg.length || seg[0].t == null) return;
  var k = indiceTesto(seg, e.pos); if (k === VT.ora) return;
  var box = $('.tr-testo'); if (!box) return;
  var a = box.querySelector('p.ora'); if (a) a.classList.remove('ora');
  var b = box.querySelector('p[data-i="' + k + '"]'); if (b) { b.classList.add('ora'); if (Date.now() - VT.manuale > 5000 && !VT.q) b.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  VT.ora = k;
}
function collegaTesto() {
  var c = $('#campo-tr');
  if (c) c.addEventListener('input', rimbalzo(function () { VT.q = c.value; var e = puntata(S.corrente); if (!e) return; var x = $('#lt-corpo'); if (x) { x.innerHTML = corpoTesto(e); collegaTesto(); var f = $('#campo-tr'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } var m = x.querySelector('mark'); if (m) m.scrollIntoView({ block: 'center' }); } }, 350));
  var corpo = $('#lt-corpo');
  if (corpo) ['touchstart', 'wheel'].forEach(function (n) { corpo.addEventListener(n, function () { VT.manuale = Date.now(); }, { passive: true }); });
}
AZ.trVai = function (el) { var t = +el.dataset.t; var e = puntata(S.corrente); if (!e) return; e.pos = t; Lettore.vai(t); VT.manuale = 0; tempoTesto(e); };
