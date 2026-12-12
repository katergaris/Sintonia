/* Lettore dei podcast: capitoli con preselezione, note, segnalibri e voce più forte (modello Pocket Casts). */
'use strict';

/* ---------- capitoli ----------
   e.cap = [{t, f, n}] (inizio, fine, nome); e.capVia = inizi dei capitoli da saltare */
var capProvati = {}, capSaltato = 0;
function ordinaCapitoli(l, dur) {
  l = l.filter(function (c) { return c.t >= 0 && isFinite(c.t); }).sort(function (a, b) { return a.t - b.t; });
  l = l.filter(function (c, i) { return !i || c.t - l[i - 1].t > .5; });
  l.forEach(function (c, i) { c.f = i + 1 < l.length ? l[i + 1].t : dur || c.f || 0; c.n = c.n || T('Capitolo') + ' ' + (i + 1); });
  return l.length > 1 ? l : [];
}
function capitoliDaFeed(url) { // Podcasting 2.0 (podcast:chapters)
  return fetch(url, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) {
    return (j.chapters || []).filter(function (c) { return c.toc !== false && c.startTime != null; }).map(function (c) { return { t: +c.startTime, n: String(c.title || '').trim() }; });
  });
}
function assicuraCapitoli(e) { // alla prima riproduzione: dal feed, altrimenti dal file audio
  if (!e.dur || capProvati[e.id] || e.cap && e.cap.length) return;
  capProvati[e.id] = 1;
  (e.capitoli ? capitoliDaFeed(e.capitoli).catch(function () { return []; }) : Promise.resolve([])).then(function (l) {
    return l.length > 1 ? l : Lettore.capitoli(e.id).then(function (r) { return (r && r.capitoli || []).map(function (c) { return { t: c.inizio, n: String(c.nome || '').trim() }; }); }, function () { return []; });
  }).then(function (l) {
    l = ordinaCapitoli(l, e.dur);
    if (!l.length) return;
    e.cap = l; salvaPuntata(e);
    if (S.corrente === e.id && lettoreAperto()) renderLettore();
  });
}
function capOra(e) {
  var l = e.cap || [], i = l.length - 1;
  while (i >= 0 && l[i].t > e.pos + .25) i--;
  return i;
}
function capSaltabile(e, i) { return !!(e.capVia && e.cap && e.cap[i] && e.capVia.indexOf(e.cap[i].t) >= 0); }
/* true = posizione cambiata (o puntata finita) perché il capitolo è tra quelli tolti */
function saltaCapitoli(e) {
  if (!e.capVia || !e.capVia.length || !e.cap || Date.now() - capSaltato < 1500) return false;
  var i = capOra(e);
  if (i < 0 || !capSaltabile(e, i)) return false;
  while (i < e.cap.length && capSaltabile(e, i)) i++;
  capSaltato = Date.now();
  if (i >= e.cap.length) { finita(); return true; }
  e.pos = e.cap[i].t; Lettore.vai(e.pos); salvaPuntata(e);
  return true;
}

/* ---------- schede del lettore ---------- */
function lettoreAperto() { return $('#lettore').classList.contains('aperto'); }
function segnalibriDi(eid) { return S.segnalibri.filter(function (s) { return s.eid === eid && puntata(s.eid); }).sort(function (a, b) { return a.pos - b.pos; }); }
function schedeLettore(e) {
  var l = [['ascolto', T('Ascolto')], ['note', T('Note')]];
  if (e.cap && e.cap.length) l.push(['capitoli', T('Capitoli')]);
  if (window.haTrascrizione && haTrascrizione(e)) l.push(['testo', T('Testo')]);
  l.push(['segnalibri', T('Segnalibri')]);
  if (!l.some(function (x) { return x[0] === V.lt; })) V.lt = 'ascolto';
  return '<div class="lt-schede">' + l.map(function (x) { return '<button class="' + (V.lt === x[0] ? 'on' : '') + '" data-a="ltScheda" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
}
function rigaSegnalibro(s, conPuntata) {
  var i = S.segnalibri.indexOf(s), e = puntata(s.eid), p = e && S.podcast[e.pid] || {};
  return '<div class="riga" data-a="tempo" data-id="' + s.eid + '" data-t="' + s.pos + '">' + (conPuntata ? '<div class="c">' + cop(p) + '</div>' : '') +
    '<div class="t"><b>' + esc(s.nome || durata(s.pos)) + '</b><span>' + (conPuntata ? esc(e.titolo) + ' · ' : '') + (s.nome ? durata(s.pos) + ' · ' : '') + dataBreve(s.quando) + '</span></div>' +
    '<button class="ib" data-a="segnNome" data-i="' + i + '">' + I('matita', 19) + '</button><button class="ib" data-a="segnVia" data-i="' + i + '">' + I('cestino', 19) + '</button></div>';
}
function corpoLettore(e) {
  if (V.lt === 'testo' && window.corpoTesto) return corpoTesto(e);
  if (V.lt === 'note') {
    var p = S.podcast[e.pid] || {};
    return (e.stagione ? '<div class="note-st">' + esc(nomeStagione(e)) + (e.numero ? ' · ' + T('Puntata') + ' ' + e.numero : '') + '</div>' : '') +
      htmlPersone(e.persone && e.persone.length ? e.persone : p.persone) + htmlSostieni(p.sostieni) +
      '<div class="note" data-id="' + e.id + '">' + noteSicure(e.note) + '</div>';
  }
  if (V.lt === 'segnalibri') {
    var l = segnalibriDi(e.id);
    return l.length ? l.map(function (s) { return rigaSegnalibro(s, false); }).join('') : '<div class="vuoto">' + I('segnalibro', 44, 1.4) + '<span>' + T('Nessun segnalibro') + '</span></div>';
  }
  var ora = capOra(e);
  return e.cap.map(function (c, i) {
    var via = capSaltabile(e, i);
    return '<div class="riga cap' + (i === ora ? ' ora' : '') + (via ? ' via' : '') + '"' + (via ? '' : ' data-a="capVai" data-i="' + i + '"') + '><button class="cap-c' + (via ? '' : ' on') + '" data-a="capScegli" data-i="' + i + '">' + I('spunta', 15, 3) + '</button>' +
      '<div class="t"><b>' + esc(c.n) + '</b><span>' + durata(c.t) + (c.f - c.t >= 60 ? ' · ' + durataBreve(c.f - c.t) : '') + '</span></div></div>';
  }).join('');
}
function pagSegnalibri() {
  var l = S.segnalibri.filter(function (s) { return puntata(s.eid); }).sort(function (a, b) { return b.quando - a.quando; });
  return testa(T('Segnalibri'), '', true) + (l.length ? l.map(function (s) { return rigaSegnalibro(s, true); }).join('') : '<div class="vuoto">' + I('segnalibro', 48, 1.4) + '<span>' + T('Nessun segnalibro') + '</span></div>');
}
function voceForte() { elaborazioneAudio(); return Lettore.voce(!!S.imp.voce && !S.radioOra && !S.musicaOra); }
/* voce più chiara (generale o per podcast) e volume uniforme: solo per il parlato (podcast e audiolibri) */
function chiaraPer(e) { var i = e && S.podcast[e.pid] && S.podcast[e.pid].imp; return i && i.chiara != null ? !!i.chiara : !!S.imp.chiara; }
function elaborazioneAudio() {
  var parlato = !S.radioOra && !S.musicaOra, e = S.corrente && puntata(S.corrente);
  return Lettore.elaborazione(parlato && (S.libroOra ? !!S.imp.chiara : chiaraPer(e)), parlato && !!S.imp.uniforme);
}
function righeElaborazione() {
  return '<button class="voce" data-a="chiara">' + I('silenzio', 22) + '<span class="t">' + T('Voce più chiara') + '</span><span class="int' + (S.imp.chiara ? ' on' : '') + '"></span></button>' +
    '<button class="voce" data-a="uniforme">' + I('volume', 22) + '<span class="t">' + T('Volume uniforme') + '</span><span class="int' + (S.imp.uniforme ? ' on' : '') + '"></span></button>';
}
function dopoSegnalibri() { render(); if (lettoreAperto()) renderLettore(); }

var AZC = {
  ltScheda: function (el) { V.lt = el.dataset.v; renderLettore(); var c = $('#lt-corpo'), o = c && c.querySelector('.ora'); if (o) o.scrollIntoView({ block: 'center' }); },
  capVai: function (el) {
    var e = puntata(S.corrente), c = e && e.cap && e.cap[+el.dataset.i]; if (!c) return;
    e.pos = c.t; capSaltato = 0; renderLettore();
    Lettore.stato().then(function (st) { if (st && st.id === e.id) { Lettore.vai(c.t); Lettore.play(); } else prepara(e, true, c.t); });
  },
  capScegli: function (el) {
    var e = puntata(S.corrente), c = e && e.cap && e.cap[+el.dataset.i]; if (!c) return;
    var v = (e.capVia || []).slice(), k = v.indexOf(c.t);
    if (k >= 0) v.splice(k, 1);
    else if (v.length >= e.cap.length - 1) { toast(T('Almeno un capitolo')); return; }
    else v.push(c.t);
    e.capVia = v; capSaltato = 0; salvaPuntata(e); renderLettore();
  },
  segnNome: function (el) {
    var s = S.segnalibri[+el.dataset.i]; if (!s) return;
    chiediTesto(T('Nome del segnalibro'), s.nome || '', T('Salva')).then(function (n) { s.nome = n; salvaStato(); dopoSegnalibri(); });
  },
  segnVia: function (el) {
    var i = +el.dataset.i, s = S.segnalibri[i]; if (!s) return;
    S.segnalibri.splice(i, 1); salvaStato(); dopoSegnalibri();
    toastAzione(T('Segnalibro eliminato'), T('Annulla'), function () { S.segnalibri.splice(i, 0, s); salvaStato(); dopoSegnalibri(); });
  },
  segnalibri: function () { apri({ tipo: 'segnalibri' }); },
  voce: function () { S.imp.voce = !S.imp.voce; salvaStato(); voceForte(); render(); if (foglioAperto && $('#foglio [data-a="velV"]')) foglioVel(); },
  chiara: function () { S.imp.chiara = !S.imp.chiara; salvaStato(); elaborazioneAudio(); render(); if (foglioAperto && $('#foglio [data-a="velV"]')) foglioVel(); },
  uniforme: function () { S.imp.uniforme = !S.imp.uniforme; salvaStato(); elaborazioneAudio(); render(); if (foglioAperto && $('#foglio [data-a="velV"]')) foglioVel(); },
  /* voce più chiara solo per questo podcast: segue la generale, poi sì, poi no */
  chiaraPod: function () {
    var e = puntata(S.corrente); if (!e) return;
    var p = S.podcast[e.pid]; p.imp = p.imp || {};
    p.imp.chiara = p.imp.chiara == null ? !S.imp.chiara : null;
    salvaPodcast(p.id); elaborazioneAudio(); foglioVel();
  }
};
