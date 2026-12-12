/* Interfaccia di Sintonia: viste, fogli, lettore, trascinamento. */
'use strict';

var VERSIONE = '1.2.3';
var BUILD = ''; // numero della build, messo da GitHub Actions
var CANALE = 'github'; // 'play' nelle versioni per il Play Store (tag v*)
var SEZIONI_PROSSIME = false;
var V = { sel: null, scheda: 'libreria', pila: [], riordina: false, riordinaCart: false, cartella: null, filtroNov: 'tutte', filtroEp: 'tutte', quanteEp: 80, cerca: { q: '', ris: null }, top: { gen: 0, ris: {}, car: false }, anteprima: null, liberi: 0, aggiornando: false, timerFine: 0, timerEp: false };
var playing = false, inCarica = false, ultimoSalvataggio = 0, chiaveVista = '';
function $(s, r) { return (r || document).querySelector(s); }
var vista = $('#vista');

/* ---------- strati (pagine, fogli, lettore, cartella) e tasto indietro ---------- */
var STRATI = [], attesaPop = [], ignoraPop = 0;
function apriStrato(nome) { STRATI.push(nome); history.pushState({ s: STRATI.length }, ''); }
function chiudiStrato(nome) {
  return new Promise(function (ok) {
    if (STRATI[STRATI.length - 1] !== nome) { ok(); return; }
    attesaPop.push(ok); history.back();
  });
}
window.addEventListener('popstate', function () {
  if (ignoraPop) { ignoraPop--; return; }
  var n = STRATI.pop();
  if (n === 'foglio') nascondiFoglio();
  else if (n === 'menuIcona') nascondiMenuIcona();
  else if (n === 'lettore') $('#lettore').classList.remove('aperto');
  else if (n === 'cartella') {
    var ca = $('#cartella'); ca.classList.add('chiude');
    setTimeout(function () { ca.classList.remove('aperto', 'chiude'); }, 170);
    V.cartella = null; V.riordinaCart = false; if (V.sel && V.sel.dove === 'cartella') V.sel = null; render();
  }
  else if (n === 'pagina') { V.pila.pop(); V.selEp = null; V.anim = 'indietro'; render(); }
  var f = attesaPop.shift();
  if (f) setTimeout(f, 0);
});
history.replaceState({ s: 0 }, '');

Sistema.onIndietro(function () {
  if (V.selEp) { fineSelEp(); return; }
  if (STRATI.length) { history.back(); return; }
  if (V.sel) { fineSel(); return; }
  if (V.riordina) { AZ.fineRiordina(); return; }
  if (radioIndietro()) return;
  if (musicaIndietro()) return;
  if (V.scheda !== 'libreria') { vaiScheda('libreria'); return; }
  Sistema.esci();
});
function apri(p) { V.anim = 'avanti'; V.selEp = null; V.cercaEp = null; V.pila.push(p); apriStrato('pagina'); render(); vista.scrollTop = 0; }
var scorriSchede = {}; // posizione di ogni scheda di ogni sezione, ritrovata tornandoci
function chiaveScorri(s) { return (S.imp.sezione || 'podcast') + ':' + s; }
function vaiScheda(s) {
  var n = STRATI.length;
  if (s === 'cerca') { vaiCercaSez(); return; }
  if (!V.pila.length) scorriSchede[chiaveScorri(V.scheda)] = vista.scrollTop;
  if (n) { STRATI = []; ignoraPop = 1; history.go(-n); nascondiFoglio(); $('#lettore').classList.remove('aperto'); $('#cartella').classList.remove('aperto'); V.cartella = null; }
  var stessa = s === V.scheda && !V.pila.length;
  if (!stessa) V.anim = 'scheda';
  // dalla ricerca di radio o musica la Libreria torna all'elenco
  if (s === 'libreria' && filtroCercaSez()) { if (inRadio()) { VR.f = 'pref'; VR.sotto = null; } else if (inLibri()) { VL.f = ''; VL.q = ''; } else { M.f = M.fPrima || 'album'; } }
  V.pila = []; V.scheda = s; V.riordina = false; V.sel = null; V.selEp = null;
  render();
  // un secondo tocco sulla scheda già aperta riporta in cima, come nelle app di Android
  vista.scrollTop = stessa ? 0 : scorriSchede[chiaveScorri(s)] || 0;
}
function vaiCercaSez() {
  if (!V.pila.length && V.scheda === 'libreria' && filtroCercaSez()) return;
  if (!V.pila.length) scorriSchede[chiaveScorri(V.scheda)] = vista.scrollTop;
  if (STRATI.length) { var n = STRATI.length; STRATI = []; ignoraPop = 1; history.go(-n); nascondiFoglio(); $('#lettore').classList.remove('aperto'); $('#cartella').classList.remove('aperto'); V.cartella = null; }
  V.pila = []; V.scheda = 'libreria'; V.sel = null; V.anim = 'scheda';
  if (inRadio()) { VR.f = 'cerca'; VR.sotto = null; }
  else if (inMusica()) { if (M.f !== 'cerca') M.fPrima = M.f; M.f = 'cerca'; M.pila = []; M.quante = 150; }
  else if (inLibri()) VL.f = 'cerca';
  render(); vista.scrollTop = 0;
}

/* ---------- menu piccolo accanto all'icona (come il launcher Xiaomi) ---------- */
var menuIcona = null; // { k, dove }
function apriMenuIcona(el, k, dove) {
  var t = k.slice(0, 1), id = k.slice(2), voci;
  if (t === 'c') voci = [['miSeleziona', 'selezione', T('Seleziona')], ['miApri', 'cartella', T('Apri')], ['miDim', 'griglia', T('Dimensione')], ['miRinomina', 'matita', T('Rinomina')], ['miElimina', 'cestino', T('Elimina cartella'), 1]];
  else if (dove === 'cartella') voci = [['miSeleziona', 'selezione', T('Seleziona')], ['miTogli', 'esporta', T('Togli dalla cartella')], ['miSposta', 'cartella', T('Sposta in')], ['miAscoltati', 'spunta', T('Segna come ascoltati')], ['miDisiscrivi', 'cestino', T('Annulla iscrizione'), 1]];
  else voci = [['miSeleziona', 'selezione', T('Seleziona')], ['miSposta', 'cartella', T('Sposta in cartella')], ['miDim', 'griglia', T('Dimensione')], ['miAscoltati', 'spunta', T('Segna come ascoltati')], ['miDisiscrivi', 'cestino', T('Annulla iscrizione'), 1]];
  var m = $('#menu-icona');
  m.innerHTML = voci.map(function (v) { return '<button class="' + (v[3] ? 'rosso' : '') + '" data-a="' + v[0] + '">' + I(v[1], 20) + v[2] + '</button>'; }).join('');
  menuIcona = { k: k, dove: dove };
  m.classList.add('aperto'); $('#menu-velo').classList.add('aperto');
  // accanto all'icona: sotto se c'è spazio, altrimenti sopra
  var r = el.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight, W = window.innerWidth, H = window.innerHeight;
  var x = Math.max(10, Math.min(W - mw - 10, r.left + r.width / 2 - mw / 2));
  var y = r.bottom + 8 + mh < H - 80 ? r.bottom + 8 : Math.max(10, r.top - mh - 8);
  m.style.left = x + 'px'; m.style.top = y + 'px';
  el.classList.add('con-menu');
  apriStrato('menuIcona');
}
function nascondiMenuIcona() {
  $('#menu-icona').classList.remove('aperto'); $('#menu-velo').classList.remove('aperto');
  var c = $('.con-menu'); if (c) c.classList.remove('con-menu');
  menuIcona = null;
}
function chiudiMenuIcona() { return $('#menu-icona').classList.contains('aperto') ? chiudiStrato('menuIcona') : Promise.resolve(); }

/* ---------- fogli ---------- */
var foglioAperto = false, suFoglio = null;
function apriFoglio(html, dopo) {
  var f = $('#foglio');
  f.innerHTML = '<div class="maniglia-f"></div>' + html;
  suFoglio = dopo || null;
  if (!foglioAperto) { foglioAperto = true; apriStrato('foglio'); f.scrollTop = 0; }
  f.classList.add('aperto'); $('#velo').classList.add('aperto');
  if (suFoglio) suFoglio(f);
}
function nascondiFoglio() { foglioAperto = false; $('#foglio').classList.remove('aperto'); $('#velo').classList.remove('aperto'); }
function chiudiFoglio() { return foglioAperto ? chiudiStrato('foglio') : Promise.resolve(); }
$('#velo').addEventListener('click', function () { chiudiFoglio(); });
$('#menu-velo').addEventListener('click', function () { chiudiMenuIcona(); });
(function () {
  var f = $('#foglio'), y0 = 0, dy = 0, t0 = 0, attivo = false;
  f.addEventListener('touchstart', function (e) {
    // si parte solo con il foglio in cima (altrimenti è lo scorrimento del contenuto)
    if (f.scrollTop > 0 || e.touches.length !== 1) { attivo = false; return; }
    attivo = true; y0 = e.touches[0].clientY; dy = 0; t0 = Date.now();
  }, { passive: true });
  f.addEventListener('touchmove', function (e) {
    if (!attivo) return;
    dy = e.touches[0].clientY - y0;
    if (dy <= 0) { if (f.classList.contains('trascina')) { f.classList.remove('trascina'); f.style.transform = ''; } return; }
    e.preventDefault();
    f.classList.add('trascina');
    f.style.transform = 'translateY(' + dy + 'px)';
  }, { passive: false });
  function fine() {
    if (!attivo) return;
    attivo = false;
    var veloce = dy > 40 && Date.now() - t0 < 250;
    f.classList.remove('trascina');
    if (dy > 110 || veloce) { f.style.transform = 'translateY(105%)'; chiudiFoglio().then(function () { setTimeout(function () { f.style.transform = ''; }, 300); }); }
    else f.style.transform = '';
  }
  f.addEventListener('touchend', fine);
  f.addEventListener('touchcancel', fine);
})();
function conferma(titolo, testoSi, rosso) {
  return new Promise(function (ok) {
    window._conferma = ok;
    apriFoglio('<h2>' + esc(titolo) + '</h2><div class="due" style="margin-top:16px"><button class="btn l" data-a="confNo">' + T('Annulla') + '</button><button class="btn' + (rosso ? '' : ' n') + '" ' + (rosso ? 'style="background:#b3261e;color:#fff"' : '') + ' data-a="confSi">' + esc(testoSi) + '</button></div>');
  });
}
function chiediTesto(titolo, valore, testoSi) {
  return new Promise(function (ok) {
    window._testo = ok;
    apriFoglio('<h2>' + esc(titolo) + '</h2><input class="campo" id="campo-t" enterkeyhint="done"' + (/^https?:/.test(valore || '') ? ' inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false"' : '') + ' value="' + esc(valore || '') + '" style="margin:12px 0"><button class="btn" style="width:100%" data-a="testoOk">' + esc(testoSi || T('OK')) + '</button>', function (f) {
      var c = $('#campo-t', f); setTimeout(function () { c.focus(); c.select(); }, 250);
      c.addEventListener('keydown', function (e) { if (e.key === 'Enter') AZ.testoOk(); });
    });
  });
}
var tToast, azioneToast = null;
function toast(t) { azioneToast = null; var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(tToast); tToast = setTimeout(function () { el.classList.remove('on'); }, Math.max(2600, t.length * 70)); }
function toastAzione(t, etichetta, f) {
  var el = $('#toast'); azioneToast = f;
  el.innerHTML = esc(t) + ' <button data-a="azioneToast">' + esc(etichetta) + '</button>';
  el.classList.add('on'); clearTimeout(tToast); tToast = setTimeout(function () { el.classList.remove('on'); azioneToast = null; }, 4500);
}

/* ---------- pezzi comuni ---------- */
function colore(s) { return 'hsl(' + (parseInt(hash(s || '?'), 36) % 360) + ',36%,40%)'; }
function iniziali(t) {
  var p = String(t || '?').split(/\s+/).filter(function (w) { return w.length > 2; });
  return (p.length ? p.slice(0, 2).map(function (w) { return w[0]; }).join('') : String(t || '?')[0]).toUpperCase();
}
function cop(p, img) {
  var src = img || urlCop(p), locale = src && !/^https?:/i.test(src) || /_capacitor_file_/.test(src || '');
  var dp = !img && p && p.id && S.podcast[p.id] ? ' data-pid="' + p.id + '"' : '';
  return '<div class="cop" style="--c:' + colore(p && (p.titolo || p.id)) + '"><span class="ini">' + esc(iniziali(p && p.titolo)) + '</span>' +
    (src ? '<img' + dp + (locale ? '' : ' loading="lazy"') + ' decoding="async" referrerpolicy="no-referrer" src="' + esc(src) + '" onerror="this.className=\'rotta\'" alt="">' : '') + '</div>';
}
function anello(perc, r) {
  r = r || 17; var c = 2 * Math.PI * r, d = 2 * (r + 3);
  return '<svg class="anello" viewBox="0 0 ' + d + ' ' + d + '"><circle cx="' + d / 2 + '" cy="' + d / 2 + '" r="' + r + '" fill="none" style="stroke:var(--linea)" stroke-width="3"/><circle cx="' + d / 2 + '" cy="' + d / 2 + '" r="' + r + '" fill="none" stroke="#e2531f" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + (c * perc / 100) + ' ' + c + '" transform="rotate(-90 ' + d / 2 + ' ' + d / 2 + ')"/></svg>';
}
function percDl(e) { var d = S.dl[e.id]; if (!d) return 0; var t = d.totale > 0 ? d.totale : e.bytes; return t ? Math.min(99, Math.round(d.letti / t * 100)) : 0; }
function btnDl(e) {
  if (S.dl[e.id]) return '<button class="ib" data-a="dl" data-id="' + e.id + '" data-dl="' + e.id + '">' + anello(percDl(e)) + I('x', 14, 2.4) + '</button>';
  if (e.file) return '<button class="ib ok" data-a="dl" data-id="' + e.id + '">' + I('scaricata', 22) + '</button>';
  return '<button class="ib" data-a="dl" data-id="' + e.id + '">' + I('scarica', 22) + '</button>';
}
function btnPlay(e) {
  return '<button class="ib play" data-a="playEp" data-id="' + e.id + '">' + iconaPlayEp(e.id, 18) + '</button>';
}
/* tasto play di una puntata: rotellina dal tocco finché l'audio parte, poi pausa */
function iconaPlayEp(eid, misura) {
  if (suonaEp(eid) && inCarica) return '<div class="carica piccola"></div>';
  return I(suonaEp(eid) ? 'pausa' : 'play', misura);
}
function inPartenza() { playing = true; inCarica = true; aggiornaPlay(); }
function infoEp(e) {
  var s = [dataBreve(e.data)];
  if (!e.ascoltata && e.pos > 5 && e.dur > e.pos + 30) s.push('<span class="ar">−' + durataBreve(e.dur - e.pos) + '</span>');
  else if (e.dur) s.push(durataBreve(e.dur));
  if (e.ascoltata) s.push(T('ascoltata'));
  if (e.archiviata) s.push(T('archiviata'));
  return s.filter(Boolean).join(' · ');
}
function rigaEp(e, conCop) {
  var p = S.podcast[e.pid] || {}, sel = V.selEp, scelta = sel && sel.ids[e.id];
  return '<div class="riga' + (e.ascoltata ? ' ascoltata' : '') + (scelta ? ' scelta' : '') + '" data-a="ep" data-id="' + e.id + '" data-ek="' + e.id + '">' +
    (sel ? '<span class="box">' + I('spunta', 16, 3) + '</span>' : '') +
    (conCop ? '<div class="c">' + cop(p) + '</div>' : '') +
    '<div class="t">' + (conCop ? '<small>' + esc(p.titolo) + '</small>' : '') + '<b>' + esc(e.titolo) + '</b><span>' + infoEp(e) + '</span>' +
    (e.pos > 5 && e.dur && !e.ascoltata ? '<div class="prog"><i style="width:' + Math.min(100, e.pos / e.dur * 100) + '%"></i></div>' : '') +
    '</div>' + (sel ? '' : btnDl(e) + btnPlay(e)) + '</div>';
}
/* ---------- selezione delle puntate (pagina del podcast, Novità) ---------- */
function righeVisibili() { return [].map.call(document.querySelectorAll('#vista .riga[data-ek]'), function (r) { return r.dataset.ek; }); }
function testaSelEp() {
  var n = Object.keys(V.selEp.ids).length, l = righeVisibili(), tutte = l.length && l.every(function (id) { return V.selEp.ids[id]; });
  return '<div class="testa testa-sel"><button class="tb" data-a="selEpFine">' + I('x', 24, 2.2) + '</button><h1 class="contasel">' + (n ? n + (n === 1 ? ' ' + T('selezionata') : ' ' + T('selezionate')) : T('Seleziona')) + '</h1><span class="spazio"></span>' +
    '<button class="chip" data-a="selEpTutte">' + (tutte ? T('Nessuna') : T('Tutte')) + '</button></div>';
}
function azioniSelEp() {
  var dis = Object.keys(V.selEp.ids).length ? '' : ' disabled';
  return '<div class="azsel"><button data-a="selEpAscoltate"' + dis + '>' + I('spunta', 22) + T('Ascoltate') + '</button>' +
    '<button data-a="selEpArchivia"' + dis + '>' + I('archivia', 22) + T('Archivia') + '</button>' +
    '<button data-a="selEpCoda"' + dis + '>' + I('coda', 22) + T('In coda') + '</button>' +
    '<button data-a="selEpScarica"' + dis + '>' + I('scarica', 22) + T('Scarica') + '</button>' +
    '<button data-a="selEpAltro"' + dis + '>' + I('altro', 22) + T('Altro') + '</button></div>';
}
function selezionaPuntata(eid, intervallo) {
  if (!V.selEp) V.selEp = { ids: {}, ultimo: null };
  var u = V.selEp.ultimo;
  if (intervallo && u && V.selEp.ids[u] && u !== eid) {
    var l = righeVisibili(), i = l.indexOf(u), j = l.indexOf(eid);
    if (i >= 0 && j >= 0) l.slice(Math.min(i, j), Math.max(i, j) + 1).forEach(function (id) { V.selEp.ids[id] = 1; });
  } else if (V.selEp.ids[eid] && !intervallo) delete V.selEp.ids[eid];
  else V.selEp.ids[eid] = 1;
  V.selEp.ultimo = eid;
  render();
}
function fineSelEp() { V.selEp = null; render(); }
function puntateSel() { var l = righeVisibili(); return Object.keys(V.selEp.ids).map(puntata).filter(Boolean).sort(function (a, b) { return l.indexOf(a.id) - l.indexOf(b.id); }); }
function testa(titolo, destra, indietro) {
  return '<div class="testa">' + (indietro ? '<button class="indietro" data-a="indietro">' + I('indietroFreccia', 24, 2.2) + '</button>' : '') +
    '<h1>' + esc(titolo) + '</h1><span class="spazio"></span>' + (destra || '') + '</div>';
}

/* ---------- libreria ---------- */
function misure() {
  var n = S.imp.colonne || 3, W = Math.min(window.innerWidth, 640) - 32, gap = 12;
  return { n: n, W: W, gap: gap, rgap: 22, cw: (W - gap * (n - 1)) / n };
}
function testaLib() {
  if (V.sel && V.sel.multi && V.sel.dove === 'libreria') {
    return '<div class="testa testa-sel"><button class="tb" data-a="selFine">' + I('x', 24, 2.2) + '</button><h1 class="contasel">' + testoConta() + '</h1><span class="spazio"></span>' +
      '<button class="chip" data-a="selTutti">' + (tuttiScelti() ? T('Nessuno') : T('Tutti')) + '</button></div>';
  }
  if (inMusica()) return testaMusica();
  if (inRadio()) return '<div class="testa"><button class="sw" data-a="sezioni">' + I('radio', 28, 1.8) + '<h1>' + T('Radio') + '</h1></button><span class="spazio"></span>' +
    '<button class="tb" data-a="radioCerca">' + I('cerca', 22) + '</button><button class="tb" data-a="menuPiu">' + I('piu', 22) + '</button></div>';
  return '<div class="testa"><button class="sw" data-a="sezioni">' + I('mic', 28, 1.8) + '<h1>' + T('Podcast') + '</h1></button><span class="spazio"></span>' +
    '<button class="tb" data-a="cerca">' + I('cerca', 22) + '</button><button class="tb" data-a="menuPiu">' + I('piu', 22) + '</button></div>';
}
function pagLibreria() {
  var m = misure();
  if (inLibri()) return pagLibri();
  var t = testaLib();
  if (inRadio()) return t + pagRadio(m);
  if (inMusica()) return t + pagMusica(m);
  if (!S.ordine.length) {
    return t + '<div class="vuoto">' + I('mic', 48, 1.4) + '<span>' + T('Libreria vuota') + '</span></div>' +
      '<div style="display:grid;gap:10px"><button class="btn" data-a="cerca">' + I('cerca', 20, 2.2) + ' ' + T('Cerca un podcast') + '</button>' +
      '<button class="btn l" data-a="importaOPML">' + I('importa', 20) + ' ' + T('Importa da un\'altra app') + '</button></div>';
  }
  return t + (V.riordina ? '<div class="barra-riordina"><span>' + T('Riordina') + '</span><button data-a="fineRiordina">' + T('Fatto') + '</button></div>' : '') +
    '<div class="griglia' + (V.riordina ? ' riordina' : '') + '" id="griglia" data-trascina="libreria" style="grid-template-columns:repeat(' + m.n + ',1fr);grid-auto-rows:' + m.cw + 'px">' +
    S.ordine.map(function (o) { return celVoce(o, m); }).join('') +
    (V.riordina || V.sel ? '' : '<div class="cel"><button class="nuova-cel" style="width:100%" data-a="cerca">' + I('piu', 26) + '</button></div>') + '</div>';
}
/* numero sulle copertine: nuove (predefinito), da ascoltare, pallino, nessuno */
function contaBadge(pid) {
  var m = S.imp.badge || 'pallino';
  if (m === 'nessuno') return 0;
  if (m === 'daAscoltare') return (S.ep[pid] || []).filter(function (e) { return !e.ascoltata; }).length;
  var n = nuoveDi(pid);
  return m === 'pallino' ? (n ? -1 : 0) : n;
}
function contaBadgeCartella(c) {
  var tot = 0, pall = false;
  c.pids.forEach(function (pid) { var n = contaBadge(pid); if (n < 0) pall = true; else tot += n; });
  return pall && !tot ? -1 : tot;
}
function badgeHtml(n, piccolo) {
  if (!n) return '';
  if (n < 0) return '<span class="badge s"></span>';
  return '<span class="badge' + (piccolo ? ' s' : '') + '">' + (n > 999 ? '999+' : n) + '</span>';
}
function ultimaDaAscoltare(pid) { return (S.ep[pid] || []).find(function (e) { return !e.ascoltata; }); }
function celVoce(o, m) {
  var k = o.t + ':' + o.id;
  if (o.t === 'p' && S.radio[o.id]) return celRadio(o, m, k);
  if (o.t === 'p' && S.prefM[o.id]) return celPref(o, m, k);
  if (o.t === 'p') {
    var p = S.podcast[o.id], b = badgeHtml(contaBadge(o.id));
    var fs = 'font-size:' + Math.round(m.cw / 5) + 'px';
    if (o.dim === '2' && m.n > 2) {
      var u = ultimaDaAscoltare(o.id);
      return '<div class="cel pod2" style="grid-column:span 2;grid-row:span 2;' + fs + '" data-k="' + k + '" data-lp="voce" data-a="apriPod" data-id="' + o.id + '">' + cop(p) + (u ? '<div class="vel"></div>' : '') + b +
        (u ? '<div class="tx"><small>' + (eNuova(u) ? T('NUOVA') : dataBreve(u.data).toUpperCase()) + '</small><b>' + esc(u.titolo) + '</b></div><button class="play-t" data-a="playEp" data-id="' + u.id + '">' + I(suonaEp(u.id) ? 'pausa' : 'play', 22) + '</button>' : '') + '</div>';
    }
    if (o.dim === '21' && m.n > 2) {
      var u2 = ultimaDaAscoltare(o.id);
      return '<div class="cel" style="grid-column:span 2;' + fs + '" data-k="' + k + '" data-lp="voce" data-a="apriPod" data-id="' + o.id + '"><div class="pod21">' + cop(p) +
        '<div class="tx"><b>' + esc(p.titolo) + '</b><span>' + (u2 ? esc(u2.titolo) : '') + '</span></div></div>' + b + '</div>';
    }
    return '<div class="cel" style="' + fs + '" data-k="' + k + '" data-lp="voce" data-a="apriPod" data-id="' + o.id + '">' + cop(p) + b + '</div>';
  }
  var c = S.cartelle[o.id], tot = contaBadgeCartella(c);
  var bc = badgeHtml(tot);
  if (o.dim === 'piccola' || m.n < 3 && o.dim !== 'larga') {
    return '<div class="cel" data-k="' + k + '" data-lp="voce" data-a="apriCart" data-id="' + o.id + '"><div class="cart p">' +
      c.pids.slice(0, 4).map(copEl).join('') + '</div>' + bc + '<div class="nome">' + esc(c.nome) + '</div></div>';
  }
  var testaC = '<div class="cart-t" data-a="apriCart" data-id="' + o.id + '">' + I('cartella', 15, 2.2) + '<span>' + esc(c.nome) + '</span>' + (tot > 0 ? '<em>' + (tot > 999 ? '999+' : tot) + '</em>' : '') + '</div>';
  function copIn(pid, s) {
    return '<div class="cel" style="font-size:' + Math.round(s / 4.5) + 'px" data-a="' + apriEl(pid) + '"' + attrRadio(pid) + ' data-id="' + pid + '">' + copEl(pid) + badgeHtml(contaBadge(pid), s < 56) + '</div>';
  }
  function grappolo(pids) { return '<div class="grappolo" data-a="apriCart" data-id="' + o.id + '">' + pids.slice(0, 4).map(copEl).join('') + '</div>'; }
  if (o.dim === 'larga') {
    var righe = m.cw < 90 ? 2 : 1, h = righe * m.cw + (righe - 1) * m.rgap, s = Math.floor(h - 40);
    var quanti = Math.max(1, Math.floor((m.W - 20 + 10) / (s + 10)));
    var vis = c.pids.length > quanti ? c.pids.slice(0, quanti - 1) : c.pids;
    return '<div class="cel" style="grid-column:1/-1;grid-row:span ' + righe + '" data-k="' + k + '" data-lp="voce" data-a="apriCart" data-id="' + o.id + '"><div class="cart l">' + testaC +
      '<div class="in l" style="height:' + s + 'px">' + vis.map(function (pid) { return '<div style="width:' + s + 'px;height:' + s + 'px;flex:none">' + copIn(pid, s) + '</div>'; }).join('') +
      (c.pids.length > quanti ? '<div style="width:' + s + 'px;height:' + s + 'px;flex:none">' + grappolo(c.pids.slice(quanti - 1)) + '</div>' : '') + '</div></div></div>';
  }
  var w = 2 * m.cw + m.gap, hh = 2 * m.cw + m.rgap, lato = Math.min(w - 20, hh - 42);
  var d = 2, sz = (lato - 8) / 2;
  if (o.dim === 'grande' && (lato - 12) / 3 >= 44) { d = 3; sz = (lato - 12) / 3; }
  var posti = d * d, mostra = c.pids.length > posti ? c.pids.slice(0, posti - 1) : c.pids;
  return '<div class="cel" style="grid-column:span 2;grid-row:span 2" data-k="' + k + '" data-lp="voce" data-a="apriCart" data-id="' + o.id + '"><div class="cart">' + testaC +
    '<div class="in" style="grid-template-columns:repeat(' + d + ',' + sz + 'px);grid-auto-rows:' + sz + 'px;gap:' + (d === 3 ? 6 : 8) + 'px">' +
    mostra.map(function (pid) { return copIn(pid, sz); }).join('') + (c.pids.length > posti ? grappolo(c.pids.slice(posti - 1)) : '') + '</div></div></div>';
}

/* ---------- cartella aperta ---------- */
function renderCartella() {
  var cid = V.cartella, c = S.cartelle[cid], el = $('#cartella');
  if (!c) return;
  var o = voce('c', cid), nuove = c.pids.reduce(function (s, pid) { return s + nuoveDi(pid); }, 0);
  var vecchio = $('#cartella .pann'), scorri = vecchio && el.dataset.cid === cid ? vecchio.scrollTop : 0;
  el.dataset.cid = cid;
  el.innerHTML = '<div style="display:flex;justify-content:flex-end"><button class="tb" data-a="chiudiCart">' + I('x', 22) + '</button></div>' +
    '<button class="tit" data-a="rinominaCart">' + esc(c.nome) + ' ' + I('matita', 18) + '</button>' +
    '<div class="sotto">' + c.pids.length + (inRadio() ? ' ' + T('radio') : inMusica() ? ' ' + T('preferiti') : ' ' + T('podcast')) + (nuove ? ' · ' + nuove + ' ' + T('nuove') : '') + '</div>' +
    '<div class="pann' + (V.riordinaCart ? ' riordina' : '') + '" data-trascina="cartella">' + c.pids.map(function (pid) {
      return '<div class="cel" data-k="p:' + pid + '" data-a="' + apriEl(pid) + '"' + attrRadio(pid) + ' data-id="' + pid + '" data-lp="voceCart">' + copEl(pid) + badgeHtml(contaBadge(pid)) + '</div>';
    }).join('') + '</div>' +
    (V.sel && V.sel.dove === 'cartella' ? piedeSel() :
    '<div class="piede"><div class="dims" style="background:var(--bianco);padding:8px;border-radius:20px;margin:0">' + dimsCartella(o.dim, 'dimCartAperta') + '</div>' +
    '<div class="due" style="margin:0"><button class="btn l" data-a="aggiungiACart">' + I('piu', 20) + ' ' + T('Aggiungi') + '</button><button class="btn l" data-a="selInizia" data-dove="cartella">' + I('spunta', 20) + ' ' + T('Seleziona') + '</button></div></div>');
  segnaSel();
  if (scorri) $('#cartella .pann').scrollTop = scorri;
}
function testoConta() { var n = Object.keys(V.sel.ids).length; return n ? n + (n === 1 ? ' ' + T('selezionato') : ' ' + T('selezionati')) : T('Seleziona'); }
function chiaviSelezionabili() { return V.sel.dove === 'cartella' ? S.cartelle[V.cartella].pids.map(function (p) { return 'p:' + p; }) : ordineCorr().map(function (o) { return o.t + ':' + o.id; }); }
function tuttiScelti() { var l = chiaviSelezionabili(); return l.length && l.every(function (k) { return V.sel.ids[k]; }); }
function piedeSel() {
  return '<div class="piede">' + (V.sel.multi ? '<div class="testa-sel-c"><button class="tb" data-a="selFine">' + I('x', 22, 2.2) + '</button><b class="contasel">' + testoConta() + '</b><span class="spazio"></span><button class="chip" data-a="selTutti">' + (tuttiScelti() ? T('Nessuno') : T('Tutti')) + '</button></div>' : '') + azioniSel(true) + '</div>';
}
function barraSel() {
  var n = Object.keys(V.sel.ids).length;
  return '<div class="barra-riordina barra-sel"><span>' + (n ? n + (n === 1 ? ' ' + T('selezionato') : ' ' + T('selezionati')) : T('Seleziona')) + '</span><span style="display:flex;gap:6px"><button data-a="selTutti" style="background:#ffffff22">' + T('Tutti') + '</button><button data-a="selFine">' + T('Fatto') + '</button></span></div>';
}
function azioniSel(inCartella) {
  var n = Object.keys(V.sel.ids).length, dis = n ? '' : ' disabled', np = pidsSel().length ? '' : ' disabled';
  if (!V.sel.multi) { // un solo elemento: le sue azioni
    var k = Object.keys(V.sel.ids)[0]; if (!k) return '';
    var annulla = '<button data-a="selPassaMulti">' + I('selezione', 22) + T('Seleziona') + '</button>';
    if (k.indexOf('c:') === 0) return '<div class="azsel">' + annulla + '<button data-a="selDim">' + I('griglia', 22) + T('Dimensione') + '</button><button data-a="selRinomina">' + I('matita', 22) + T('Rinomina') + '</button><button data-a="selApri">' + I('cartella', 22) + T('Apri') + '</button><button class="rosso" data-a="selDisiscrivi">' + I('cestino', 22) + T('Elimina') + '</button></div>';
    return '<div class="azsel">' + annulla + (inCartella ? '<button data-a="selFuori">' + I('esporta', 22) + T('Togli') + '</button>' : '<button data-a="selDim">' + I('griglia', 22) + T('Dimensione') + '</button>') +
      '<button data-a="selSposta">' + I('cartella', 22) + T('Sposta in') + '</button>' + (S.prefM[k.slice(2)] ? '' : S.radio[k.slice(2)] ? '<button data-a="selModificaR">' + I('matita', 22) + T('Modifica') + '</button>' : '<button data-a="selAscoltati">' + I('spunta', 22) + T('Ascoltati') + '</button>') + '<button class="rosso" data-a="selDisiscrivi">' + I('cestino', 22) + T('Elimina') + '</button></div>';
  }
  return '<div class="azsel ' + (inRadio() || inMusica() ? 'tre' : 'quattro') + '">' +
    '<button data-a="selSposta"' + np + '>' + I('cartella', 22) + T('Sposta in') + '</button>' +
    (inCartella ? '<button data-a="selFuori"' + np + '>' + I('esporta', 22) + T('Togli') + '</button>' : '<button data-a="selCartellaNuova"' + np + '>' + I('piu', 22) + T('Cartella') + '</button>') +
    (inRadio() || inMusica() ? '' : '<button data-a="selAscoltati"' + np + '>' + I('spunta', 22) + T('Ascoltati') + '</button>') +
    '<button class="rosso" data-a="selDisiscrivi"' + dis + '>' + I('cestino', 22) + T('Elimina') + '</button></div>';
}
function contSel() { return V.sel ? (V.sel.dove === 'cartella' ? $('#cartella .pann') : $('#griglia')) : null; }
function segnaSel() {
  var c = contSel(); if (!c) return;
  c.classList.toggle('selezione', !!(V.sel && V.sel.multi));
  c.querySelectorAll('[data-k]').forEach(function (el) { el.classList.toggle('scelto', !!V.sel.ids[el.dataset.k]); });
}
function aggiornaSel() {
  // solo barra, pulsanti e spunte: niente ridisegno, così l'elenco resta dov'è
  if (V.sel.dove === 'cartella') {
    var pd = $('#cartella .piede'); if (pd) pd.outerHTML = piedeSel();
    segnaSel(); return;
  }
  var ts = $('#vista .testa'); if (ts && (V.sel.multi || ts.classList.contains('testa-sel'))) ts.outerHTML = testaLib();
  segnaSel(); renderAzsel();
}
function entraSel(dove, multi) {
  // non ridisegna la griglia: il dito può essere ancora su un'icona
  V.sel = { dove: dove, ids: {}, multi: !!multi }; V.riordina = false; V.riordinaCart = false;
  if (dove === 'cartella') {
    var pd = $('#cartella .piede'); if (pd) pd.outerHTML = piedeSel();
  } else {
    var ts = $('#vista .testa'); if (ts && multi) ts.outerHTML = testaLib();
    var g = $('#griglia'), piu = g && g.querySelector('.nuova-cel'); if (piu) piu.parentNode.style.display = 'none';
    renderAzsel();
  }
}
function renderAzsel() { var el = $('#azsel'); el.innerHTML = V.selEp ? azioniSelEp() : V.sel && V.sel.dove === 'libreria' ? azioniSel(false) : ''; }
function pidsSel() { return Object.keys(V.sel.ids).filter(function (k) { return k.indexOf('p:') === 0 && (S.podcast[k.slice(2)] || S.radio[k.slice(2)] || S.prefM[k.slice(2)]); }).map(function (k) { return k.slice(2); }); }
function cidsSel() { return Object.keys(V.sel.ids).filter(function (k) { return k.indexOf('c:') === 0 && S.cartelle[k.slice(2)]; }).map(function (k) { return k.slice(2); }); }
function fineSel() { var dove = V.sel && V.sel.dove; V.sel = null; renderAzsel(); if (dove === 'cartella') renderCartella(); render(); }
function dimsCartella(att, az) {
  function ic(c, n, s) { return '<i style="grid-template-columns:repeat(' + c + ',' + s + 'px)">' + ('<s style="height:' + s + 'px"></s>').repeat(n) + '</i>'; }
  return [['piccola', T('Piccola'), ic(2, 4, 8)], ['media', T('Media'), ic(2, 4, 12)], ['grande', T('Grande'), ic(3, 9, 7)], ['larga', T('Larga'), ic(4, 4, 6)]].map(function (d) {
    return '<button class="' + (att === d[0] ? 'on' : '') + '" data-a="' + az + '" data-v="' + d[0] + '">' + d[2] + d[1] + '</button>';
  }).join('');
}
function dimsPodcast(att) {
  function ic(c, r, s) { return '<i style="grid-template-columns:repeat(' + c + ',' + s + 'px)">' + ('<s style="height:' + s + 'px"></s>').repeat(c * r) + '</i>'; }
  return [['1', '1×1', ic(1, 1, 14)], ['21', '2×1', ic(2, 1, 12)], ['2', '2×2', ic(2, 2, 12)]].map(function (d) {
    return '<button class="' + (att === d[0] ? 'on' : '') + '" data-a="dimPod" data-v="' + d[0] + '">' + d[2] + d[1] + '</button>';
  }).join('');
}

/* ---------- scheda podcast ---------- */
function pagPodcast(pid) {
  var p = S.podcast[pid], an = !p && V.anteprima;
  if (!p && !an) return testa('', '', true);
  var info = p || an.pod, lista = p ? puntateOrdinate(pid) : an.ep;
  var f = V.filtroEp;
  var h = '<div class="testa"><button class="indietro" data-a="indietro">' + I('indietroFreccia', 24, 2.2) + '</button><span class="spazio"></span>' +
    (p ? '<button class="tb' + (p.imp && p.imp.avvisi ? ' on' : '') + '" data-a="campanello" data-id="' + pid + '">' + I('novita', 22) + '</button><button class="tb' + (V.cercaEp != null ? ' on' : '') + '" data-a="cercaEp">' + I('cerca', 22) + '</button><button class="tb" data-a="aggiornaPod" data-id="' + pid + '">' + I('aggiorna', 22) + '</button><button class="tb" data-a="impPod" data-id="' + pid + '">' + I('impost', 22) + '</button><button class="tb" data-a="menuPod" data-id="' + pid + '">' + I('altro', 22) + '</button>' : '') + '</div>' +
    '<div class="scheda-p"><div class="c">' + cop(info) + '</div><div><h2>' + esc(info.titolo) + '</h2><div class="aut">' + esc(info.autore) + '</div></div></div>' +
    (info.descr ? '<div class="descr" data-a="espandi">' + esc(testoPiano(info.descr)) + '</div>' : '') +
    htmlPersone(info.persone) + htmlSostieni(info.sostieni);
  if (!p) {
    return h + '<button class="btn" style="width:100%;margin-bottom:8px" data-a="iscriviAnteprima">' + I('piu', 20, 2.2) + ' ' + T('Iscriviti') + '</button>' +
      '<h3 class="sez">' + lista.length + ' ' + T('puntate') + '</h3>' + lista.slice(0, 50).map(function (e) {
        return '<div class="riga"><div class="t"><b>' + esc(e.titolo) + '</b><span>' + dataBreve(e.data) + (e.dur ? ' · ' + durataBreve(e.dur) : '') + '</span></div></div>';
      }).join('');
  }
  return h + (V.cercaEp != null ? '<input class="campo" id="campo-cerca-ep" type="search" enterkeyhint="search" placeholder="' + T('Cerca nelle puntate') + '" value="' + esc(V.cercaEp) + '" style="margin-bottom:12px">' : '') +
    '<div class="chips">' + [['tutte', T('Tutte')], ['da', T('Da ascoltare')], ['scaricate', T('Scaricate')]].map(function (c) {
    return '<button class="chip' + (f === c[0] ? ' on' : '') + '" data-a="filtroEp" data-v="' + c[0] + '">' + c[1] + '</button>';
  }).join('') + '</div><div id="elenco-ep">' + elencoEp(pid) + '</div>';
}
/* Podcasting 2.0: persone (conduttori, ospiti) e "Sostieni il podcast" dal feed */
function htmlPersone(l) {
  if (!l || !l.length) return '';
  return '<div class="persone">' + l.map(function (x) {
    var dentro = '<b class="av"><i>' + esc(x.n.charAt(0)) + '</i>' + (x.img ? '<img src="' + esc(x.img) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '</b><span>' + esc(x.n) + (x.ruolo && x.ruolo !== 'host' ? '<small>' + esc(T(x.ruolo === 'guest' ? 'Ospite' : x.ruolo === 'cohost' || x.ruolo === 'co-host' ? 'Conduce' : 'Conduce')) + '</small>' : '') + '</span>';
    return x.href ? '<a class="persona" href="' + esc(x.href) + '" target="_blank" rel="noopener">' + dentro + '</a>' : '<span class="persona">' + dentro + '</span>';
  }).join('') + '</div>';
}
function htmlSostieni(l) {
  if (!l || !l.length) return '';
  return '<div class="sostieni-pod">' + l.map(function (x) {
    return '<a class="btn l" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + I('cuore', 18) + ' ' + esc(x.testo && x.testo.length <= 28 ? x.testo : T('Sostieni il podcast')) + '</a>';
  }).join('') + '</div>';
}
function nomeStagione(e) { return T('Stagione') + ' ' + e.stagione + (e.stagioneNome ? ' · ' + e.stagioneNome : ''); }
function elencoEp(pid) {
  var f = V.filtroEp, q = (V.cercaEp || '').trim().toLowerCase(), lista = puntateOrdinate(pid), nasc = S.imp.nascondiArch !== false;
  var arch = lista.filter(function (e) { return e.archiviata; }).length;
  var vis = lista.filter(function (e) {
    if (nasc && e.archiviata && !q) return false;
    if (q && e.titolo.toLowerCase().indexOf(q) < 0) return false;
    return f === 'tutte' || f === 'da' && !e.ascoltata || f === 'scaricate' && e.file;
  });
  return '<h3 class="sez" style="margin-top:4px"><span>' + vis.length + (vis.length === 1 ? ' ' + T('puntata') : ' ' + T('puntate')) + (arch ? ' · ' + arch + (arch === 1 ? ' ' + T('archiviata') : ' ' + T('archiviate')) : '') + '</span>' +
    '<button data-a="ordine" data-id="' + pid + '" style="display:flex;align-items:center;gap:5px">' + I('ordina', 15, 2.4) + nomeOrdine(ordineDi(pid)) + '</button></h3>' +
    (arch ? '<button class="mostra-arch" data-a="mostraArch">' + (nasc ? T('Mostra archiviate') : T('Nascondi archiviate')) + '</button>' : '') +
    (vis.length ? righeConStagioni(vis.slice(0, V.quanteEp), !q) : '<div class="vuoto">' + I('mic', 40, 1.4) + '<span>' + T('Nessuna puntata') + '</span></div>') +
    (vis.length > V.quanteEp ? '<button class="btn l" style="width:100%;margin-top:12px" data-a="altreEp">' + T('Altre') + ' ' + Math.min(80, vis.length - V.quanteEp) + '</button>' : '');
}

/* divisori per stagione, solo se le puntate ne hanno più di una */
function righeConStagioni(l, conDivisori) {
  var st = {}; l.forEach(function (e) { if (e.stagione) st[e.stagione] = 1; });
  var dividi = conDivisori && Object.keys(st).length > 1, prima = null;
  return l.map(function (e) {
    var h = '';
    if (dividi && e.stagione && e.stagione !== prima) { h = '<h4 class="stagione">' + esc(nomeStagione(e)) + '</h4>'; prima = e.stagione; }
    return h + rigaEp(e, false);
  }).join('');
}

/* ---------- ricerca ---------- */
function pagCerca() {
  return testa(T('Cerca'), '', true) + '<input class="campo" id="campo-cerca" type="search" enterkeyhint="search" placeholder="' + T('Nome del podcast o indirizzo RSS') + '" value="' + esc(V.cerca.q) + '">' +
    '<div id="ris" style="margin-top:8px">' + risCerca() + '</div>';
}
function risCerca() {
  var q = V.cerca.q.trim();
  if (/^https?:\/\//i.test(q)) return '<button class="btn" style="width:100%;margin-top:6px" data-a="aggiungiUrl">' + I('link', 20) + ' ' + T('Aggiungi questo feed') + '</button>';
  if (!q) return htmlTop();
  // prima le proprie puntate (titoli, note, trascrizioni), poi i podcast nuovi del catalogo
  var loc = window.htmlLocale && V.cerca.locQ === q ? htmlLocale(q) : '';
  if (V.cerca.car) return loc + '<div class="vuoto"><div class="carica"></div></div>';
  if (!V.cerca.ris) return loc;
  if (!V.cerca.ris.length) return loc || '<div class="vuoto">' + I('cerca', 40, 1.4) + '<span>' + T('Nessun risultato') + '</span></div>';
  return loc + V.cerca.ris.map(function (r, i) { return rigaRis(r, i, ''); }).join('');
}
function rigaRis(r, i, src, n) {
  var gia = S.podcast['p' + hash(r.url)];
  return '<div class="riga" data-a="anteprima" data-i="' + i + '" data-s="' + src + '">' + (n ? '<span class="pos-top">' + n + '</span>' : '') + '<div class="c">' + cop(r) + '</div><div class="t"><b>' + esc(r.titolo) + '</b><span>' + esc(r.autore) + '</span></div>' +
    (gia ? '<span class="ib ok">' + I('scaricata', 24) + '</span>' : '<button class="ib bordo" data-a="iscriviRis" data-i="' + i + '" data-s="' + src + '">' + I('piu', 20, 2.2) + '</button>') + '</div>';
}
function risDa(el) { return el.dataset.s === 't' ? V.top.ris[V.top.gen] : V.cerca.ris; }
/* ricerca vuota: classifiche del paese, per categoria */
function htmlTop() {
  var g = V.top.gen, l = V.top.ris[g];
  if (!l && !V.top.car) caricaTop(g);
  return '<div class="chips top-gen">' + GENERI_TOP.map(function (x) { return '<button class="chip' + (x[0] === g ? ' on' : '') + '" data-a="topGen" data-v="' + x[0] + '">' + T(x[1]) + '</button>'; }).join('') + '</div>' +
    (!l ? '<div class="vuoto"><div class="carica"></div></div>' : !l.length ? '<div class="vuoto">' + I('cerca', 40, 1.4) + '<span>' + T('Classifica non disponibile') + '</span></div>' :
      l.map(function (r, i) { return rigaRis(r, i, 't', i + 1); }).join(''));
}
function caricaTop(g) {
  V.top.car = true;
  classifica(g).then(function (l) { V.top.ris[g] = l; }, function () { V.top.ris[g] = []; })
    .then(function () { V.top.car = false; if ($('#ris') && !V.cerca.q.trim() && V.top.gen === g) $('#ris').innerHTML = risCerca(); });
}
var cercaRimbalzo = rimbalzo(function () { faiRicerca(); }, 550);
function faiRicerca() {
  var q = V.cerca.q.trim();
  if (!q || /^https?:\/\//i.test(q)) { $('#ris') && ($('#ris').innerHTML = risCerca()); return; }
  V.cerca.car = true; $('#ris') && ($('#ris').innerHTML = risCerca());
  var mia = q;
  if (window.cercaLocale) cercaLocale(q).then(function (l) { if (V.cerca.q.trim() !== mia) return; V.cerca.loc = l; V.cerca.locQ = mia; V.cerca.locTutte = false; if ($('#ris')) $('#ris').innerHTML = risCerca(); });
  cercaPodcast(q).then(function (r) { if (V.cerca.q.trim() !== mia) return; V.cerca.ris = r; }, function () { V.cerca.ris = []; toast(T('Ricerca non riuscita')); })
    .then(function () { V.cerca.car = false; if ($('#ris')) $('#ris').innerHTML = risCerca(); });
}

/* ---------- novità, coda, download, altro ---------- */
function tutteNuove() {
  var l = [];
  Object.keys(S.ep).forEach(function (pid) { S.ep[pid].forEach(function (e) { if (eNuova(e)) l.push(e); }); });
  return l.sort(function (a, b) { return b.data - a.data; });
}
function inCorso() { // iniziate e non finite, dall'ultima ascoltata
  var l = [];
  Object.keys(S.ep).forEach(function (pid) { S.ep[pid].forEach(function (e) { if (e.pos > 15 && !e.ascoltata && !e.archiviata) l.push(e); }); });
  return l.sort(function (a, b) { return (b.suonata || 0) - (a.suonata || 0); });
}
function pagNovita() {
  var tutte = tutteNuove(), f = V.filtroNov;
  var cids = S.ordine.filter(function (o) { return o.t === 'c'; }).map(function (o) { return o.id; });
  var corso = inCorso();
  var vis = f === 'corso' ? corso : f === 'tutte' ? tutte : tutte.filter(function (e) { return S.cartelle[f] && S.cartelle[f].pids.indexOf(e.pid) >= 0; });
  return testa(T('Novità'), '<button class="tb" data-a="aggiornaTutti">' + (V.aggiornando ? '<div class="carica"></div>' : I('aggiorna', 22)) + '</button>' +
    (vis.length && f !== 'corso' ? '<button class="tb" data-a="archiviaTutte">' + I('archivia', 22) + '</button>' : '')) +
    (cids.length || corso.length || f === 'corso' ? '<div class="chips"><button class="chip' + (f === 'tutte' ? ' on' : '') + '" data-a="filtroNov" data-v="tutte">' + T('Tutte') + '</button><button class="chip' + (f === 'corso' ? ' on' : '') + '" data-a="filtroNov" data-v="corso">' + T('Iniziate') + (corso.length ? ' ' + corso.length : '') + '</button>' + cids.map(function (cid) {
      var n = tutte.filter(function (e) { return S.cartelle[cid].pids.indexOf(e.pid) >= 0; }).length;
      return '<button class="chip' + (f === cid ? ' on' : '') + '" data-a="filtroNov" data-v="' + cid + '">' + esc(S.cartelle[cid].nome) + (n ? ' <em>' + n + '</em>' : '') + '</button>';
    }).join('') + '</div>' : '') +
    (vis.length ? vis.map(function (e) { return rigaEp(e, true); }).join('') : '<div class="vuoto">' + I('novita', 48, 1.4) + '<span>' + T('Niente di nuovo') + '</span></div>');
}
function pagCoda() {
  var cor = S.corrente && puntata(S.corrente);
  var durCoda = S.coda.reduce(function (s, id) { var e = puntata(id); return s + (e ? Math.max(0, (e.dur || 0) - (e.pos || 0)) : 0); }, 0);
  return testa(T('Coda'), (S.coda.length > 1 ? '<button class="tb" data-a="mischia">' + I('mischia', 22) + '</button>' : '') + '<button class="tb" data-a="playlist">' + I('playlist', 22) + '</button>') +
    (cor ? '<h3 class="sez">' + T('In ascolto') + '</h3>' + rigaEp(cor, true) : '') +
    (S.coda.length ? '<h3 class="sez"><span>' + T('Prossime') + ' · ' + S.coda.length + (durCoda ? ' · ' + durataBreve(durCoda) : '') + '</span><button data-a="svuotaCoda">' + T('Svuota') + '</button></h3><div data-trascina="coda">' + S.coda.map(function (eid) {
      var e = puntata(eid), p = S.podcast[e.pid] || {};
      return '<div class="riga" data-k="e:' + eid + '" data-a="ep" data-id="' + eid + '"><span class="maniglia ib">' + I('maniglia', 22) + '</span><div class="c">' + cop(p) + '</div><div class="t"><small>' + esc(p.titolo) + '</small><b>' + esc(e.titolo) + '</b><span>' + infoEp(e) + '</span></div>' +
        '<button class="ib" data-a="togliCoda" data-id="' + eid + '">' + I('x', 18) + '</button></div>';
    }).join('') + '</div>' : (cor ? (window.htmlPoi ? htmlPoi() : '') : '<div class="vuoto">' + I('coda', 48, 1.4) + '<span>' + T('Coda vuota') + '</span></div>'));
}
var ORDINI = [['recenti', T('Più recenti')], ['vecchie', T('Dalla prima')], ['brevi', T('Più brevi')], ['lunghe', T('Più lunghe')]];
function nomeOrdine(o) { var x = ORDINI.find(function (v) { return v[0] === o; }); return x ? x[1] : o; }
function foglioOrdine(pid) {
  var p = S.podcast[pid], att = p.imp && p.imp.ordine || null, auto = p.tipo === 'serial' ? 'vecchie' : 'recenti';
  apriFoglio('<h2>' + T('Ordine delle puntate') + '</h2><div class="sotto">' + esc(p.titolo) + '</div><div class="menu-v">' +
    '<button data-a="ordineV" data-id="' + pid + '" data-v="">' + I('aggiorna', 22) + T('Automatico') + '<small style="margin-left:6px">' + nomeOrdine(auto).toLowerCase() + (p.tipo === 'serial' ? ' · ' + T('a puntate in sequenza') : '') + '</small>' + (att ? '' : '<span class="dx">' + I('spunta', 20, 2.4) + '</span>') + '</button>' +
    ORDINI.map(function (o) {
      return '<button data-a="ordineV" data-id="' + pid + '" data-v="' + o[0] + '">' + I('ordina', 22) + o[1] + (att === o[0] ? '<span class="dx">' + I('spunta', 20, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
}
function testoDopo(h) { return h < 0 ? T('mai') : h === 0 ? T('subito') : h < 24 ? h + ' ' + T('ore') : h % 168 === 0 ? (h / 168 === 1 ? T('1 settimana') : h / 168 + ' ' + T('settimane')) : (h / 24 === 1 ? T('1 giorno') : h / 24 + ' ' + T('giorni')); }
function regolaTesto(pid) {
  var i = impPod(pid);
  return (i.auto ? T('Auto') : T('Manuale')) + (i.tieni ? ' · ' + i.tieni : '') + (i.dopoAscolto >= 0 ? ' · ' + (i.dopoAscolto === 0 ? T('elimina subito') : T('elimina dopo') + ' ' + testoDopo(i.dopoAscolto)) : '');
}
var SCELTE = {
  autoDl: { titolo: T('Scarica le nuove puntate'), v: [[true, T('Sì')], [false, T('No')]] },
  soloWifi: { titolo: T('Download automatici'), v: [[true, T('Solo con Wi-Fi')], [false, T('Anche con i dati')]] },
  tieni: { titolo: T('Tieni per podcast'), v: [[0, T('Tutte')], [1, '1'], [2, '2'], [3, '3'], [5, '5'], [10, '10']] },
  dopoAscolto: { titolo: T('Elimina dopo l\'ascolto'), v: [[0, T('Subito')], [24, T('1 giorno')], [72, T('3 giorni')], [168, T('1 settimana')], [720, T('1 mese')], [-1, T('Mai')]] },
  nonAscoltate: { titolo: T('Elimina le non ascoltate dopo'), v: [[0, T('Mai')], [7, T('1 settimana')], [14, T('2 settimane')], [30, T('1 mese')], [90, T('3 mesi')]] },
  oreControllo: { titolo: T('Controlla le puntate nuove'), v: [[0.25, '15 min'], [0.5, '30 min'], [1, '1 h'], [3, '3 h'], [6, '6 h'], [12, '12 h']] },
  limiteGB: { titolo: T('Spazio massimo'), v: [[0, T('Nessun limite')], [1, '1 GB'], [2, '2 GB'], [5, '5 GB'], [10, '10 GB'], [20, '20 GB']] }
};
function testoScelta(k, v) { var o = SCELTE[k].v.find(function (x) { return x[0] === v; }); return o ? o[1] : String(v); }
function righeDownload() {
  return ['autoDl', 'soloWifi', 'tieni', 'dopoAscolto', 'nonAscoltate', 'limiteGB'].map(function (k) {
    return '<button class="voce" data-a="sceltaDl" data-k="' + k + '"><span class="t">' + SCELTE[k].titolo + '</span><span class="v">' + testoScelta(k, S.imp[k]) + '</span>' + I('giu', 16, 2.2) + '</button>';
  }).join('');
}
function foglioSceltaDl(k) {
  apriFoglio('<h2>' + SCELTE[k].titolo + '</h2><div class="menu-v">' + SCELTE[k].v.map(function (o) {
    return '<button data-a="sceltaDlV" data-k="' + k + '" data-v="' + JSON.stringify(o[0]).replace(/"/g, '&quot;') + '">' + o[1] + (S.imp[k] === o[0] ? '<span class="dx">' + I('spunta', 20, 2.4) + '</span>' : '') + '</button>';
  }).join('') + '</div>');
}
function pagDownload() {
  var sc = scaricate(), usati = sc.reduce(function (s, e) { return s + (e.fileBytes || 0); }, 0);
  var inCorso = Object.keys(S.dl).map(puntata).filter(Boolean);
  var daScaricare = S.coda.map(puntata).filter(function (e) { return e && !e.file && !S.dl[e.id]; });
  var ascoltate = sc.filter(function (e) { return e.ascoltata && e.id !== S.corrente; });
  var liberabili = ascoltate.reduce(function (s, e) { return s + (e.fileBytes || 0); }, 0);
  var perc = V.liberi ? Math.min(100, usati / (usati + V.liberi) * 100) : 0;
  var h = testa(T('Download'), '<button class="tb" data-a="regoleDl">' + I('impost', 22) + '</button>') + '<div class="spazio-c"><div class="r"><b>' + byte(usati) + '</b><small>' + sc.length + ' ' + T('puntate') + '</small></div><div class="bar"><i style="width:' + Math.max(perc, usati ? 1 : 0) + '%"></i></div><small>' + (V.liberi ? byte(V.liberi) + ' ' + T('liberi sul telefono') : '') + '</small></div>' +
    '<div class="due"><button class="btn" data-a="scaricaCoda"' + (daScaricare.length ? '' : ' disabled') + '>' + I('scarica', 18, 2.2) + ' ' + T('Scarica la coda') + (daScaricare.length ? ' (' + daScaricare.length + ')' : '') + '</button>' +
    '<button class="btn l" data-a="liberaSpazio"' + (ascoltate.length ? '' : ' disabled') + '>' + I('cestino', 18) + ' ' + T('Libera') + ' ' + byte(liberabili) + '</button></div>';
  if (inCorso.length) {
    h += '<h3 class="sez"><span>' + T('In corso') + ' · ' + inCorso.length + '</span><button data-a="annullaTutti">' + T('Annulla tutti') + '</button></h3>' + inCorso.map(function (e) {
      var p = S.podcast[e.pid] || {};
      return '<div class="riga" data-a="ep" data-id="' + e.id + '"><div class="c">' + cop(p) + '</div><div class="t"><b>' + esc(e.titolo) + '</b><span data-dlt="' + e.id + '">' + (S.dl[e.id].attesa ? T('In attesa') : percDl(e) + '%') + '</span><div class="prog"><i data-dlb="' + e.id + '" style="width:' + percDl(e) + '%"></i></div></div><button class="ib bordo" data-a="dl" data-id="' + e.id + '">' + I('x', 16) + '</button></div>';
    }).join('');
  }
  h += '<h3 class="sez">' + T('Scaricate') + '</h3>';
  if (!sc.length) return h + '<div class="vuoto">' + I('scarica', 44, 1.4) + '<span>' + T('Nessuna puntata scaricata') + '</span></div>' + regoleSenzaFile();
  var perPod = {};
  sc.forEach(function (e) { (perPod[e.pid] = perPod[e.pid] || []).push(e); });
  ordinePodcast().forEach(function (pid) {
    var l = perPod[pid]; if (!l) return;
    var p = S.podcast[pid];
    h += '<div class="gruppo"><div class="gtesta"><div class="c">' + cop(p) + '</div><div class="t"><b>' + esc(p.titolo) + '</b><small>' + regolaTesto(pid) + '</small></div><button class="ib" data-a="impPod" data-id="' + pid + '">' + I('impost', 20) + '</button></div>' +
      l.sort(function (a, b) { return b.data - a.data; }).map(function (e) {
        return '<div class="riga' + (e.ascoltata ? ' ascoltata' : '') + '" data-a="ep" data-id="' + e.id + '"><span class="ib ok" style="width:28px">' + I('scaricata', 20) + '</span><div class="t"><b>' + esc(e.titolo) + '</b><span>' + infoEp(e) + ' · ' + byte(e.fileBytes) + '</span></div><button class="ib" data-a="dl" data-id="' + e.id + '">' + I('cestino', 20) + '</button>' + btnPlay(e) + '</div>';
      }).join('') + '</div>';
  });
  return h + regoleSenzaFile(perPod);
}
function regoleSenzaFile(perPod) {
  var auto = ordinePodcast().filter(function (pid) { var p = S.podcast[pid]; return p.imp && (p.imp.auto != null || p.imp.tieni != null || p.imp.dopoAscolto != null) && !(perPod && perPod[pid]); });
  if (!auto.length) return '';
  return '<h3 class="sez">' + T('Regole proprie') + '</h3><div class="lista">' + auto.map(function (pid) {
    return '<button class="voce" data-a="impPod" data-id="' + pid + '"><span class="t">' + esc(S.podcast[pid].titolo) + '</span><span class="v">' + regolaTesto(pid) + '</span></button>';
  }).join('') + '</div>';
}
function ordineElementi() { return inRadio() ? radioPreferite() : inMusica() ? prefMusica() : ordinePodcast(); }
function ordinePodcast() {
  var l = [];
  S.ordine.forEach(function (o) { if (o.t === 'p') l.push(o.id); else if (S.cartelle[o.id]) l = l.concat(S.cartelle[o.id].pids); });
  return l.filter(function (pid) { return S.podcast[pid]; });
}
function seg(az, valori, att) {
  return '<div class="seg">' + valori.map(function (v) { return '<button class="' + (String(v[0]) === String(att) ? 'on' : '') + '" data-a="' + az + '" data-v="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div>';
}
/* ---------- Sostieni Sintonia: mance con Google Play nella versione del Play Store, Ko-fi in quella di GitHub ----------
   (nella versione del Play Store un link a un pagamento esterno non è permesso da Google) */
var KOFI = 'https://ko-fi.com/perpetux';
var MANCE = [['mancia_piccola', 'Un caffè', 'caffe'], ['mancia_grande', 'Una colazione', 'cuore']];
var PREZZI = null;
function righeSostieni() {
  if (CANALE === 'play') {
    if (!PREZZI) { PREZZI = {}; Donazioni.prodotti().then(function (l) { l.forEach(function (p) { PREZZI[p.id] = p.prezzo; }); if (V.scheda === 'altro') render(); }); }
    return '<h3 class="sez">' + T('Sostieni Sintonia') + '</h3><div class="lista">' + MANCE.map(function (m) {
      return '<button class="voce" data-a="mancia" data-id="' + m[0] + '"' + (PREZZI[m[0]] ? '' : ' disabled') + '>' + I(m[2], 22) + '<span class="t">' + T(m[1]) + '</span><span class="v">' + esc(PREZZI[m[0]] || '') + '</span></button>';
    }).join('') + (S.imp.sostenitore ? '<button class="voce" data-a="sostenitore">' + I('cuore', 22) + '<span class="t">' + T('Metti il tuo nome tra i sostenitori') + '</span>' + I('link', 16) + '</button>' : '') + '</div>';
  }
  if (!/ko-fi\.com\/[^/]+$/.test(KOFI)) return ''; // pagina non ancora indicata
  return '<h3 class="sez">' + T('Sostieni Sintonia') + '</h3><div class="lista"><a class="voce" href="' + KOFI + '" target="_blank" style="color:inherit;text-decoration:none">' + I('cuore', 22) + '<span class="t">Ko-fi</span><span class="v">' + I('link', 16) + '</span></a></div>';
}
var SOSTENITORI = 'https://perpetux.it/sintonia/sostenitori';
function apriSostenitore(ordine) {
  var u = SOSTENITORI + '?lingua=' + LINGUA + (ordine ? '&ordine=' + encodeURIComponent(ordine) : '');
  if (NATIVO) location.href = u; else window.open(u, '_blank'); // Capacitor lo apre nel browser del telefono
}
Donazioni.on(function (d) {
  if (d.esito === 'grazie') {
    S.imp.sostenitore = (S.imp.sostenitore || 0) + 1; if (d.ordine) S.imp.ultimoOrdine = d.ordine; salvaStato();
    // facoltativo: il proprio nome nell'elenco dei sostenitori su perpetux.it (con il numero d'ordine per la verifica)
    toastAzione(T('Grazie!'), T('Metti il tuo nome'), function () { apriSostenitore(d.ordine); });
    if (V.scheda === 'altro') render();
  }
  else if (d.esito === 'attesa') toast(T('Pagamento in attesa'));
  else if (d.esito === 'errore' || d.esito === 'non_disponibile') toast(T('Pagamento non disponibile'));
});

/* Altro: prima le impostazioni della sezione in cui si è, poi quelle di tutta l'app */
function pagAltro() {
  return testa(T('Altro')) + (inLibri() ? altroLibri() : inMusica() ? altroMusica() : inRadio() ? altroRadio() : altroPodcast()) + altroComune();
}
function altroPodcast() {
  var ult = S.imp.ultimoAgg ? dataBreve(S.imp.ultimoAgg) + ' ' + new Date(S.imp.ultimoAgg).toTimeString().slice(0, 5) : '';
  return '<h3 class="sez">' + T('Podcast') + '</h3><div class="lista">' +
    '<button class="voce" data-a="aggiornaTutti">' + I('aggiorna', 22) + '<span class="t">' + T('Aggiorna i podcast') + '</span><span class="v">' + (V.aggiornando ? '<div class="carica"></div>' : ult) + '</span></button>' +
    (window.rigaStatistiche ? rigaStatistiche() : '') +
    '<button class="voce" data-a="segnalibri">' + I('segnalibro', 22) + '<span class="t">' + T('Segnalibri') + '</span><span class="v">' + S.segnalibri.filter(function (s) { return puntata(s.eid); }).length + '</span></button>' +
    '<button class="voce" data-a="sceltaBadge">' + I('novita', 22) + '<span class="t">' + T('Numero sulle copertine') + '</span><span class="v">' + ({ nuove: T('Nuove'), daAscoltare: T('Da ascoltare'), pallino: T('Pallino'), nessuno: T('Nessuno') })[S.imp.badge || 'pallino'] + '</span>' + I('giu', 16, 2.2) + '</button>' +
    '<button class="voce" data-a="importaOPML">' + I('importa', 22) + '<span class="t">' + T('Importa OPML') + '</span></button>' +
    '<button class="voce" data-a="esportaOPML">' + I('esporta', 22) + '<span class="t">' + T('Esporta OPML') + '</span></button></div>' +
    '<h3 class="sez">' + T('Lettore') + '</h3><div class="lista">' +
    '<div class="voce">' + Isalto(-1, S.imp.indietro, 22) + '<span class="t">' + T('Indietro') + '</span>' + seg('saltoInd', [[10, '10'], [15, '15'], [30, '30']], S.imp.indietro) + '</div>' +
    '<div class="voce">' + Isalto(1, S.imp.avanti, 22) + '<span class="t">' + T('Avanti') + '</span>' + seg('saltoAv', [[15, '15'], [30, '30'], [45, '45'], [60, '60']], S.imp.avanti) + '</div>' +
    '<button class="voce" data-a="silenzi">' + I('silenzio', 22) + '<span class="t">' + T('Togli i silenzi') + '</span><span class="int' + (S.imp.silenzi ? ' on' : '') + '"></span></button>' +
    voceRiga() + righeElaborazione() +
    '<button class="voce" data-a="scuoti">' + I('luna', 22) + '<span class="t">' + T('Scuoti per prolungare il timer') + '</span><span class="int' + (S.imp.scuoti !== false ? ' on' : '') + '"></span></button>' +
    '<div class="voce">' + I('coda', 22) + '<span class="t">' + T('A fine coda') + '</span>' + seg('fineCoda', [['ferma', T('Fermati')], ['podcast', T('Podcast')], ['intelligente', T('Intelligente')]], S.imp.fineCoda) + '</div></div>' +
    '<h3 class="sez">' + T('Download') + '</h3><div class="lista">' + righeDownload() +
    '<button class="voce" data-a="sfondoDl"><span class="t">' + T('Download ad app chiusa') + '</span>' + I('giu', 16, 2.2) + '</button></div>' +
    '<h3 class="sez">' + T('Notifiche') + '</h3><div class="lista">' +
    '<button class="voce" data-a="sceltaDl" data-k="oreControllo">' + I('novita', 22) + '<span class="t">' + SCELTE.oreControllo.titolo + '</span><span class="v">' + testoScelta('oreControllo', S.imp.oreControllo || 1) + '</span>' + I('giu', 16, 2.2) + '</button>' +
    '<button class="voce" data-a="provaAvvisi">' + I('aggiorna', 22) + '<span class="t">' + T('Podcast con notifica') + '</span><span class="v">' + Object.keys(S.podcast).filter(function (pid) { return S.podcast[pid].imp && S.podcast[pid].imp.avvisi; }).length + '</span></button></div>';
}
function altroMusica() {
  var n = window.nProposte && M.brani ? nProposte() : 0, fix = Object.keys(S.musicaFix).length + Object.keys(S.musicaAlb).filter(function (k) { return S.musicaAlb[k].cop; }).length;
  var ver = window.VER && VER.attiva;
  return '<h3 class="sez">' + T('Musica') + '</h3><div class="lista">' +
    '<button class="voce" data-a="cartPagina">' + I('cartella', 22) + '<span class="t">' + T('Cartelle della musica') + '</span><span class="v">' + (cartScelte() ? T('Scelte') : T('Tutte')) + '</span>' + '</button>' +
    '<button class="voce" data-a="musAggiornaF">' + I('aggiorna', 22) + '<span class="t">' + T('Rileggi la musica del telefono') + '</span><span class="v">' + (M.brani ? M.brani.length + ' ' + (M.brani.length === 1 ? T('brano') : T('brani')) : '') + '</span></button>' +
    righeImpMusica() + '</div>' + righeAudioMusica() +
    '<h3 class="sez">' + T('Dati e copertine') + '</h3><div class="lista">' +
    (ver ? '<button class="voce" data-a="metaFerma">' + I('x', 22) + '<span class="t">' + T('Ferma il controllo') + '</span><span class="v"><div class="carica"></div></span></button>'
      : '<button class="voce" data-a="metaAvvia">' + I('spunta', 22) + '<span class="t">' + T('Correggi dati e copertine') + '</span></button>') +
    '<button class="voce" data-a="metaControlla"' + (n ? '' : ' disabled') + '>' + I('coda', 22) + '<span class="t">' + T('Da controllare') + '</span><span class="v">' + n + '</span>' + '</button>' +
    '<button class="voce" data-a="metaAuto">' + I('novita', 22) + '<span class="t">' + T('Controlla i nuovi album') + '</span><span class="int' + (S.imp.musAuto ? ' on' : '') + '"></span></button>' +
    (fix ? '<button class="voce rosso" data-a="metaAnnullaTutto">' + I('indietroBase', 22) + '<span class="t">' + T('Togli tutte le correzioni') + '</span></button>' : '') + '</div>';
}
function altroRadio() {
  var np = radioPreferite().length;
  return '<h3 class="sez">' + T('Radio') + '</h3><div class="lista">' +
    '<button class="voce" data-a="radioNuova">' + I('link', 22) + '<span class="t">' + T('Aggiungi da indirizzo') + '</span></button>' +
    '<div class="voce">' + I('radio', 22) + '<span class="t">' + T('Preferite') + '</span><span class="v">' + np + '</span></div></div>';
}
function altroComune() {
  return '<h3 class="sez">' + T('Aspetto') + '</h3><div class="lista">' +
    (inRadio() || inMusica() && M.f !== 'album' ? '' : '<div class="voce">' + I('griglia', 22) + '<span class="t">' + T('Colonne') + '</span>' + seg('colonne', [[3, '3'], [4, '4'], [5, '5']], S.imp.colonne) + '</div>') +
    '<div class="voce">' + I('luna', 22) + '<span class="t">' + T('Tema') + '</span>' + seg('tema', [['auto', T('Auto')], ['chiaro', T('Chiaro')], ['scuro', T('Scuro')]], temaScelto()) + '</div>' +
    '<button class="voce" data-a="sceltaLingua">' + I('lingua', 22) + '<span class="t">' + T('Lingua') + '</span><span class="v">' + LINGUE.find(function (l) { return l[0] === LINGUA; })[1] + '</span>' + I('giu', 16, 2.2) + '</button></div>' +
    '<h3 class="sez">' + T('Copia di sicurezza') + '</h3><div class="lista">' +
    '<button class="voce" data-a="esportaCopia">' + I('archivia', 22) + '<span class="t">' + T('Esporta copia completa') + '</span></button>' +
    '<button class="voce" data-a="ripristina">' + I('aggiorna', 22) + '<span class="t">' + T('Ripristina una copia') + '</span></button></div>' +
    (window.syncRighe ? syncRighe() : '') +
    righeSostieni() +
    '<h3 class="sez">Sintonia</h3><div class="lista"><div class="voce">' + I(S.imp.sostenitore ? 'cuore' : 'mic', 22) + '<span class="t">' + T('Versione') + '</span><span class="v">' + VERSIONE + (CANALE === 'play' ? '' : (BUILD ? ' · build ' + BUILD : '') + ' · GitHub') + '</span></div>' +
    '<a class="voce" href="https://github.com/perpetux/Sintonia" target="_blank" style="color:inherit;text-decoration:none">' + I('link', 22) + '<span class="t">' + T('Codice sorgente') + '</span><span class="v">MIT</span></a>' +
    '<a class="voce" href="https://perpetux.github.io/Sintonia/privacy.html#' + LINGUA + '" target="_blank" style="color:inherit;text-decoration:none">' + I('scudo', 22) + '<span class="t">' + T('Privacy') + '</span></a></div>';
}

/* ---------- render ---------- */
var tRender = null;
/* durante un gesto col dito non si ridisegna (il telefono perderebbe il dito): si aspetta la fine */
function gestoInCorso() { return !!(tLungo || tocco && (tocco.armato || tocco.via) || riga && riga.via); }
function render() {
  clearTimeout(tRender); tRender = null;
  if (gestoInCorso()) { tRender = setTimeout(render, 150); return; }
  var top = V.pila[V.pila.length - 1], chiave, html;
  if (top && top.tipo === 'podcast') { chiave = 'pod:' + top.id; html = pagPodcast(top.id); }
  else if (top && top.tipo === 'segnalibri') { chiave = 'segnalibri'; html = pagSegnalibri(); }
  else if (top && top.tipo === 'statistiche') { chiave = 'statistiche'; html = pagStatistiche(); }
  else if (top && top.tipo === 'playlist') { chiave = 'playlist'; html = pagPlaylist(); }
  else if (top && top.tipo === 'pl') { chiave = 'pl:' + top.id; html = pagUnaPlaylist(top.id); }
  else if (top && top.tipo === 'plRegole') { chiave = 'plr:' + top.id; html = pagRegolePl(top.id); }
  else if (top && top.tipo === 'plPod') { chiave = 'plp:' + top.id; html = pagPodcastPl(top.id); }
  else if (top && top.tipo === 'cerca') { chiave = 'cerca'; html = pagCerca(); }
  else { chiave = V.scheda === 'libreria' && inLibri() ? 'libri:' + VL.f : V.scheda === 'libreria' && inRadio() ? 'radio:' + VR.f : V.scheda === 'libreria' && inMusica() ? chiaveMusica() : V.scheda; html = { libreria: pagLibreria, novita: pagNovita, coda: pagCoda, download: pagDownload, altro: pagAltro }[V.scheda](); }
  var sc = vista.scrollTop;
  var foc = document.activeElement && document.activeElement.id === 'campo-cerca', focR = document.activeElement && document.activeElement.id === 'campo-radio', focM = document.activeElement && document.activeElement.id === 'campo-mus', focL = document.activeElement && document.activeElement.id === 'campo-libri';
  var anim = chiave !== chiaveVista && V.anim ? ' anim-' + V.anim : '';
  V.anim = null;
  vista.innerHTML = '<div class="pagina' + anim + '">' + html + '</div>';
  if (chiave === 'radio:cerca') collegaRadio(chiave !== chiaveVista || focR);
  if (chiave === 'musica:cerca') collegaMusica(chiave !== chiaveVista || focM);
  if (chiave === 'libri:cerca') collegaLibri(chiave !== chiaveVista || focL);
  if (chiave === chiaveVista) vista.scrollTop = sc;
  chiaveVista = chiave;
  var ce = $('#campo-cerca-ep');
  if (ce) {
    ce.addEventListener('input', function () { V.cercaEp = ce.value; V.quanteEp = 80; var top = V.pila[V.pila.length - 1]; $('#elenco-ep').innerHTML = elencoEp(top.id); });
    ce.addEventListener('keydown', function (e) { if (e.key === 'Enter') ce.blur(); });
    if (V.cercaEpFuoco) { V.cercaEpFuoco = false; setTimeout(function () { ce.focus(); }, 60); }
  }
  if (chiave === 'cerca') {
    var c = $('#campo-cerca');
    c.addEventListener('input', function () { V.cerca.q = c.value; if (/^https?:/i.test(c.value.trim())) $('#ris').innerHTML = risCerca(); else cercaRimbalzo(); });
    c.addEventListener('keydown', function (e) { if (e.key === 'Enter') { c.blur(); faiRicerca(); } });
    if (foc || !V.cerca.q) setTimeout(function () { c.focus(); }, 60);
  }
  if (V.selEp) { var tt = $('#vista .testa'); if (tt) tt.outerHTML = testaSelEp(); }
  renderSchede(); renderMini(); renderAzsel();
  if (V.sel && V.sel.dove === 'libreria') segnaSel();
  if (V.cartella) renderCartella();
  if ($('#lettore').classList.contains('aperto')) renderLettore();
  if (window.aggiornaFs) aggiornaFs();
}
/* barra in basso: ogni sezione ha le sue schede; la Libreria mostra l'icona della sezione e, tenuta premuta, apre il cambio di sezione */
function schedeSezione() {
  var icLib = inRadio() ? 'radio' : inMusica() ? 'nota' : inLibri() ? 'libro' : 'podcast';
  if (inRadio() || inMusica() || inLibri()) return [['libreria', icLib, T('Libreria')], ['cerca', 'cerca', T('Cerca')], ['altro', 'altro', T('Altro')]];
  return [['libreria', icLib, T('Libreria')], ['novita', 'novita', T('Novità')], ['coda', 'coda', T('Coda')], ['download', 'scarica', T('Download')], ['altro', 'altro', T('Altro')]];
}
function filtroCercaSez() { return inRadio() ? VR.f === 'cerca' : inMusica() ? M.f === 'cerca' && !M.pila.length : inLibri() ? VL.f === 'cerca' : false; }
function schedaAttiva() {
  if (V.pila.length) return '';
  if (V.scheda === 'libreria' && filtroCercaSez()) return 'cerca';
  return V.scheda;
}
function renderSchede() {
  var n = tutteNuove().length, on = schedaAttiva();
  $('#schede').innerHTML = schedeSezione().map(function (t) {
    var badge = t[0] === 'novita' && n ? '<em>' + (n > 99 ? '99+' : n) + '</em>' : t[0] === 'download' && Object.keys(S.dl).length ? '<em>' + Object.keys(S.dl).length + '</em>' : '';
    return '<button class="' + (on === t[0] ? 'on' : '') + '" data-a="scheda" data-v="' + t[0] + '">' + I(t[1], 22) + '<span>' + t[2] + '</span>' + badge + '</button>';
  }).join('');
}
/* pressione lunga sulla Libreria = scelta della sezione */
(function () {
  var t = null, x0 = 0, y0 = 0, scattato = false;
  function via(ev) {
    clearTimeout(t); t = null;
    // il tocco "fantasma" del rilascio non deve aprire la Libreria; i tocchi dopo, sul menu, passano subito
    if (scattato && ev && ev.type !== 'pointermove') { scattato = false; sopprimiFino = Date.now() + 300; }
  }
  $('#schede').addEventListener('pointerdown', function (ev) {
    var b = ev.target.closest('button[data-v="libreria"]'); if (!b) return;
    x0 = ev.clientX; y0 = ev.clientY; scattato = false; via();
    t = setTimeout(function () {
      t = null; scattato = true; sopprimiFino = Date.now() + 5000;
      if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
      Sistema.vibra && Sistema.vibra();
      AZ.sezioni();
    }, 420);
  });
  $('#schede').addEventListener('pointermove', function (ev) { if (t && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) > 12) via(ev); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { $('#schede').addEventListener(n, via); });
  ['pointerup', 'touchend', 'touchcancel'].forEach(function (n) { document.addEventListener(n, function (ev) { if (scattato) via(ev); }, true); });
})();
function renderMini() {
  var e = S.corrente && puntata(S.corrente), el = $('#mini');
  if (radioOra()) { miniRadio(el); return; }
  if (S.musicaOra) { miniMusica(el); return; }
  if (S.libroOra) { miniLibro(el); return; }
  if (!e) { el.innerHTML = ''; return; }
  var p = S.podcast[e.pid] || {}, nuovo = !el.firstChild;
  el.innerHTML = '<div class="mini' + (nuovo ? ' entra' : '') + '" data-a="apriLettore"><div class="c">' + cop(p) + '</div><div class="t"><b>' + esc(e.titolo) + '</b><span>' + esc(p.titolo) + '</span></div>' +
    '<button class="pp" data-a="pp" id="mini-pp">' + (inCarica && playing ? '<div class="carica" style="border-color:#ffffff55;border-top-color:#fff"></div>' : I(playing ? 'pausa' : 'play', 22)) + '</button><i class="p" id="mini-p" style="width:' + (e.dur ? e.pos / e.dur * 100 : 0) + '%"></i></div>';
}

/* ---------- lettore a tutto schermo ---------- */
function velAttuale(e) { var i = impPod(e.pid); return i.vel || S.imp.vel || 1; }
function fmtVel(v) { return decim(String(Math.round(v * 100) / 100)) + '×'; }
function renderLettore() {
  var e = S.corrente && puntata(S.corrente), el = $('#lettore');
  if (radioOra()) { lettoreRadio(el); return; }
  if (S.musicaOra) { lettoreMusica(el); return; }
  if (S.libroOra) { lettoreLibro(el); return; }
  if (!e) { el.innerHTML = ''; return; }
  var p = S.podcast[e.pid] || {}, perc = e.dur ? e.pos / e.dur * 100 : 0;
  var tm = V.timerEp ? T('Fine') : V.timerCap ? T('Capitolo') : V.timerFine ? Math.max(1, Math.ceil((V.timerFine - Date.now()) / 60000)) + '′' : '';
  var vc = $('#lt-corpo'), scC = vc && vc.dataset.v === V.lt ? vc.scrollTop : 0, schede = schedeLettore(e), capAtt = e.cap && e.cap[V.capOra = capOra(e)];
  el.innerHTML = '<button class="lt-giu" data-a="chiudiLettore">' + I('giu', 30, 2.2) + '</button>' + schede +
    (V.lt === 'ascolto' ? '<div class="lt-cop">' + cop(p, e.img) + '</div>' +
    '<div class="lt-tit">' + esc(e.titolo) + '</div><div class="lt-pod" data-a="vaiPodcast" data-id="' + e.pid + '">' + esc(p.titolo) + '</div>' +
    (capAtt ? '<button class="lt-cap" data-a="ltScheda" data-v="capitoli">' + I('capitoli', 16, 2) + '<span>' + esc(capAtt.n) + '</span></button>' : '')
    : '<div class="lt-corpo" id="lt-corpo" data-v="' + V.lt + '">' + corpoLettore(e) + '</div>') +
    '<div class="lt-barra" id="lt-barra"><div class="bg"></div><div class="fg" id="lt-fg" style="width:' + perc + '%"></div><div class="pal" id="lt-pal" style="left:' + perc + '%"></div></div>' +
    '<div class="lt-tempi"><span id="lt-pos">' + durata(e.pos) + '</span><span id="lt-rest">−' + durata(Math.max(0, (e.dur || 0) - e.pos)) + '</span></div>' +
    '<div class="lt-ctrl"><button class="s" data-a="indietroS">' + Isalto(-1, S.imp.indietro, 42) + '</button><button class="g" data-a="pp" id="lt-pp">' + tastoPP(36) + '</button><button class="s" data-a="avantiS">' + Isalto(1, S.imp.avanti, 42) + '</button></div>' +
    (V.lt !== 'ascolto' ? '' : '<div class="lt-extra"><button class="' + (velAttuale(e) !== 1 ? 'on' : '') + '" data-a="fVel"><b>' + fmtVel(velAttuale(e)) + '</b>' + T('Velocità') + '</button>' +
    '<button class="' + (tm ? 'on' : '') + '" data-a="fTimer"><b id="lt-timer">' + (tm || I('luna', 22)) + '</b>' + T('Timer') + '</button>' +
    '<button class="' + (S.imp.silenzi ? 'on' : '') + '" data-a="silenzi"><b>' + I('silenzio', 22) + '</b>' + T('Silenzi') + '</button>' +
    '<button data-a="segnalibro"><b>' + I('segnalibro', 22) + '</b>' + T('Segna') + '</button>' +
    '<button data-a="vaiCoda"><b>' + I('coda', 22) + '</b>' + T('Coda') + '</button></div>');
  if (scC && $('#lt-corpo')) $('#lt-corpo').scrollTop = scC;
  if (V.lt === 'testo' && window.collegaTesto) collegaTesto();
  el.classList.toggle('ferma', !playing);
  colora(el, $('#lettore .lt-cop img'), p);
  var barra = $('#lt-barra');
  barra.addEventListener('pointerdown', function (ev) {
    barra.setPointerCapture(ev.pointerId);
    var r = barra.getBoundingClientRect();
    function a(x) { var f = Math.max(0, Math.min(1, (x - r.left) / r.width)); $('#lt-fg').style.width = $('#lt-pal').style.left = f * 100 + '%'; $('#lt-pos').textContent = durata(f * (e.dur || 0)); return f; }
    var f = a(ev.clientX);
    function mv(ev2) { f = a(ev2.clientX); }
    function su() { barra.removeEventListener('pointermove', mv); barra.removeEventListener('pointerup', su); if (e.dur) { e.pos = f * e.dur; Lettore.vai(e.pos); } trascinaBarra = false; }
    trascinaBarra = true;
    barra.addEventListener('pointermove', mv); barra.addEventListener('pointerup', su);
  });
}
var trascinaBarra = false;
function aggiornaTempo() {
  var e = S.corrente && puntata(S.corrente);
  if (S.musicaOra) { tempoMusica(); return; }
  if (S.libroOra) { tempoLibro(); return; }
  if (S.radioOra) { if (V.timerFine && $('#lt-timer')) $('#lt-timer').textContent = Math.max(1, Math.ceil((V.timerFine - Date.now()) / 60000)) + '′'; return; }
  if (!e) return;
  var perc = e.dur ? Math.min(100, e.pos / e.dur * 100) : 0;
  var mp = $('#mini-p'); if (mp) mp.style.width = perc + '%';
  if (!trascinaBarra && $('#lt-fg')) {
    $('#lt-fg').style.width = $('#lt-pal').style.left = perc + '%';
    $('#lt-pos').textContent = durata(e.pos);
    if (e.cap && capOra(e) !== V.capOra && lettoreAperto()) { renderLettore(); return; }
    $('#lt-rest').textContent = '−' + durata(Math.max(0, (e.dur || 0) - e.pos));
  }
  if (window.tempoTesto) tempoTesto(e);
  if (V.timerFine && $('#lt-timer')) $('#lt-timer').textContent = Math.max(1, Math.ceil((V.timerFine - Date.now()) / 60000)) + '′';
}

/* ---------- riproduzione ---------- */
function prepara(e, play, pos) {
  var p = S.podcast[e.pid] || {}, imp = impPod(e.pid);
  var start = pos != null ? pos : e.pos || 0;
  if (!start && imp.inizio) start = imp.inizio;
  if (play) inPartenza(); else inCarica = false;
  return Lettore.carica({ id: e.id, url: e.file || e.url, titolo: e.titolo, autore: p.titolo || '', img: e.img || p.img || '', pos: start, vel: velAttuale(e), play: play })
    .then(function () { voceForte(); return Lettore.silenzi(!!S.imp.silenzi); })
    .catch(function (err) { playing = false; inCarica = false; aggiornaPlay(); toast(T('Riproduzione non riuscita')); console.error(err); });
}
function ascolta(eid, pos, auto) { // auto = scelta dalla riproduzione intelligente
  var e = puntata(eid);
  if (!e) return;
  var eraNelLettore = !altroOra(); // la puntata corrente era nel lettore (non sostituita prima da radio, musica o libro)
  // abitudini (intelligente.js): cosa si ascolta, quando e dopo cosa
  if (window.registraAscolto && S.corrente !== eid) {
    var prec = eraNelLettore && S.corrente && puntata(S.corrente);
    registraCambio(prec);
    if (auto) VI.auto = { eid: eid, q: Date.now() }; else registraAscolto(e, prec ? prec.pid : ultimoPodcast());
  }
  S.radioOra = null; brano = ''; S.musicaOra = null; S.libroOra = null;
  if (S.corrente && S.corrente !== eid) {
    var vec = puntata(S.corrente);
    if (vec) {
      salvaPuntata(vec);
      // interrotta a metà da un'altra puntata: torna in cima alla coda, come in Pocket Casts
      if (eraNelLettore && !vec.ascoltata && vec.pos > 10 && (!vec.dur || vec.pos < vec.dur - 30)) S.coda = [vec.id].concat(S.coda.filter(function (x) { return x !== vec.id && x !== eid; }));
    }
  }
  S.corrente = eid;
  S.coda = S.coda.filter(function (x) { return x !== eid; });
  if (e.ascoltata) { e.ascoltata = false; e.pos = 0; e.posT = Date.now(); }
  e.nuova = false; e.suonata = Date.now();
  playing = true;
  salvaPuntata(e); salvaStato();
  prepara(e, true, pos);
  render();
}
/* segnata come ascoltata a mano: se è quella nel lettore (in pausa o no) si ferma e il lettore si svuota, come in Pocket Casts */
function segnaFatta(e) {
  if (e.id === S.corrente) {
    if (!altroOra()) { Lettore.ferma(); playing = false; inCarica = false; }
    S.corrente = null;
  }
  segnaAscoltata(e, true);
}
function finita() {
  if (S.radioOra) return;
  if (S.musicaOra) { musicaFinita(); return; }
  if (S.libroOra) { libroFinito(); return; }
  var e = S.corrente && puntata(S.corrente);
  if (!e) return;
  var seguente = S.imp.fineCoda === 'podcast' ? prossimaDelPodcast(e) : null, intel = null;
  segnaAscoltata(e, true);
  if (window.registraFine) registraFine(e);
  if (S.imp.fineCoda === 'intelligente' && !S.coda.length && window.sceltaIntelligente) { intel = sceltaIntelligente(e); seguente = intel && intel.e; }
  if (impPod(e.pid).dopoAscolto === 0 && e.file) eliminaFile(e);
  pulizia();
  var dopo = S.coda.shift();
  if (!dopo && seguente && !V.timerEp) dopo = seguente.id;
  if (dopo && puntata(dopo) && !V.timerEp) { ascolta(dopo, undefined, !!(intel && intel.e.id === dopo)); if (intel && intel.e.id === dopo) toast(T('Ora') + ': ' + puntata(dopo).titolo); }
  else { playing = false; if (V.timerEp) { V.timerEp = false; Lettore.timer(0, false); } salvaStato(); render(); }
}
Lettore.on('stato', function (d) {
  if (radioStato(d)) { aggiornaTempo(); return; }
  if (musicaStato(d)) return;
  if (libroStato(d)) return;
  var e = S.corrente && puntata(S.corrente);
  if (!e || (d.id && d.id !== e.id)) return;
  // come radio e musica conta playWhenReady (vuole), non solo "suona davvero": dal tocco alla partenza c'è la rotellina
  var p = (d.vuole != null ? !!d.vuole : !!d.playing) && !d.finito && !d.inattivo, c = !!d.caricamento && p;
  var cambiato = p !== playing || c !== inCarica;
  playing = p; inCarica = c;
  if (d.pos != null && (d.playing || d.pos > 0)) { e.pos = d.pos; e.posT = Date.now(); }
  if (d.dur) { e.dur = d.dur; assicuraCapitoli(e); }
  if (d.playing && saltaCapitoli(e)) return;
  var imp = impPod(e.pid);
  if (imp.fine && e.dur && d.playing && e.pos >= e.dur - imp.fine) { finita(); return; }
  if (Date.now() - ultimoSalvataggio > 15000 || cambiato && !playing) { ultimoSalvataggio = Date.now(); salvaPuntata(e); }
  if (cambiato) aggiornaPlay(); else aggiornaTempo();
});
// "finita" conta solo per quello che è in ascolto (un evento in ritardo di un altro elemento non segna niente)
Lettore.on('fine', function (d) {
  var id = d && d.id ? String(d.id) : '', t = id.charAt(0);
  if (id) {
    if (t === 'r') return;                                                      // una radio non finisce
    if (t === 'b' && id.split(':')[0] !== S.libroOra) return;                   // libro non (più) in ascolto
    if (t === 'm' && !S.musicaOra) return;                                      // musica lasciata
    if (t === 'e' && (altroOra() || id !== S.corrente)) return;                 // puntata diversa da quella in ascolto
  }
  // una puntata è finita solo vicino alla fine: un "finito" spurio appena caricata (stato rimasto da prima) non conta
  var e = !altroOra() && S.corrente && puntata(S.corrente);
  if (e && e.dur > 120 && (e.pos || 0) < e.dur - 60) return;
  finita();
});
Lettore.on('errore', function (d) {
  if (S.radioOra) { if (d.riprova) { inCarica = true; aggiornaRadio(); } else radioErrore(); return; }
  if (S.musicaOra) { playing = false; inCarica = false; aggiornaPlay(); toast(T('Brano non riproducibile')); console.warn(d); return; }
  if (S.libroOra) { playing = false; inCarica = false; aggiornaPlay(); toast(T('File non riproducibile')); console.warn(d); return; }
  playing = false; inCarica = false; aggiornaPlay(); toast(T('Impossibile riprodurre la puntata')); console.warn(d); });
Lettore.on('timer', function () { V.timerFine = 0; V.timerCap = false; playing = false; aggiornaPlay(); if (lettoreAperto()) renderLettore(); });
/* scuotendo il telefono il timer riparte da capo (e l'audio riprende se il timer l'aveva appena fermato) */
Lettore.on('timerProlungato', function (d) {
  V.timerFine = Date.now() + (d.minuti || 0) * 60000;
  if (d.ripreso) { playing = true; aggiornaPlay(); }
  if (lettoreAperto()) renderLettore();
  toast(T('Timer prolungato') + ': ' + d.minuti + ' min');
});
function aggiornaPlay() {
  $('#lettore').classList.toggle('ferma', !playing);
  if (S.radioOra) aggiornaRadio();
  if (S.musicaOra) aggiornaMusica();
  if (S.libroOra) aggiornaLibro();
  renderMini();
  if (!altroOra() && $('#lettore').classList.contains('aperto')) { var b = $('#lt-pp'); if (b) b.innerHTML = tastoPP(36); aggiornaTempo(); }
  document.querySelectorAll('[data-a="playEp"]').forEach(function (b) {
    b.innerHTML = iconaPlayEp(b.dataset.id, b.classList.contains('play-t') ? 22 : 18);
  });
}

/* ---------- download ---------- */
function riprendiDownload() { // finiti o ancora in corso mentre l'app era chiusa
  return Scarichi.stato().then(function (r) {
    (r && r.finiti || []).forEach(function (d) {
      if (String(d.id).indexOf('#') > 0) { if (window.dlLibro) dlLibro({ id: d.id, fatto: true, file: d.file, bytes: d.bytes }); return; }
      if (puntata(d.id)) dlEvento({ id: d.id, fatto: true, file: d.file, bytes: d.bytes });
      else { Scarichi.elimina(d.file); Scarichi.registrato(d.id); } // podcast tolto nel frattempo
    });
    (r && r.inCorso || []).forEach(function (id) {
      if (String(id).indexOf('#') > 0) { if (window.VA) VA.dl[id] = VA.dl[id] || { letti: 0, totale: 0 }; return; }
      var e = puntata(id);
      if (!e) Scarichi.annulla(id);
      else if (!S.dl[id] && !e.file) S.dl[id] = { letti: 0, totale: e.bytes || 0, attesa: true };
    });
    if (Object.keys(S.dl).length) render();
  }, function () {});
}
Scarichi.on(dlEvento);
function dlEvento(d) {
  if (d.id && String(d.id).indexOf('#') > 0) { if (window.dlLibro) dlLibro(d); return; } // tracce degli audiolibri
  var e = puntata(d.id);
  if (!e) return;
  if (d.fatto) setTimeout(function () { Scarichi.registrato(d.id); }, 2000); // dopo il salvataggio
  if (d.attesa) { if (S.dl[d.id]) { S.dl[d.id].attesa = true; var ta = $('[data-dlt="' + d.id + '"]'); if (ta) ta.textContent = T('In attesa'); } return; }
  if (d.fatto) {
    delete S.dl[d.id]; e.file = d.file; e.fileBytes = d.bytes || 0; e.fileData = Date.now(); salvaPuntata(e);
    applicaTieni(e.pid); if (S.imp.limiteGB > 0) pulizia();
    render();
  } else if (d.errore || d.annullato) {
    delete S.dl[d.id];
    if (d.errore) toast(T('Download non riuscito') + ': ' + e.titolo.slice(0, 40));
    render();
  } else {
    S.dl[d.id] = { letti: d.letti, totale: d.totale };
    var p = percDl(e);
    document.querySelectorAll('[data-dl="' + d.id + '"]').forEach(function (b) { b.innerHTML = anello(p) + I('x', 14, 2.4); });
    var t = $('[data-dlt="' + d.id + '"]'); if (t) t.textContent = p + '% · ' + byte(d.letti);
    var bb = $('[data-dlb="' + d.id + '"]'); if (bb) bb.style.width = p + '%';
  }
}

/* ---------- importazione ed esportazione ---------- */
var modoFile = '';
$('#file').addEventListener('change', function () {
  var f = this.files[0]; this.value = '';
  if (!f) return;
  f.text().then(function (t) {
    if (modoFile === 'copia') ripristinaCopia(t); else importaOPML(t);
  });
});
function importaOPML(testo) {
  var feed;
  try { feed = leggiOPML(testo); } catch (e) { toast(e.message); return; }
  if (!feed.length) { toast(T('Nessun podcast nel file')); return; }
  var agg = 0, gia = 0, ko = [], fatti = 0, i = 0;
  function mostra() {
    apriFoglio('<h2>' + T('Importazione') + '</h2><div class="sotto">' + fatti + ' / ' + feed.length + '</div><div class="prog" style="height:8px"><i style="width:' + fatti / feed.length * 100 + '%"></i></div>');
  }
  mostra();
  var cartellePerNome = {};
  S.ordine.filter(function (o) { return o.t === 'c'; }).map(function (o) { return o.id; }).forEach(function (c) { cartellePerNome[S.cartelle[c].nome] = c; });
  return new Promise(function (ok) {
    function prossimo() {
      if (i >= feed.length) return;
      var f = feed[i++];
      var pid = 'p' + hash(f.url);
      var pr = S.podcast[pid] ? (gia++, Promise.resolve(null)) : iscrivi(f.url).then(function (id) { agg++; return id; }, function (e) { ko.push({ titolo: f.titolo, url: f.url, cartella: f.cartella, motivo: e && e.message || T('errore') }); return null; });
      pr.then(function (id) {
        if (id && f.cartella) {
          var cid = cartellePerNome[f.cartella] || (cartellePerNome[f.cartella] = creaCartella(f.cartella, []));
          spostaIn(id, cid);
        }
        fatti++;
        if (foglioAperto) mostra();
        if (fatti === feed.length) ok(); else prossimo();
      });
    }
    for (var k = 0; k < 4; k++) prossimo();
  }).then(function () {
    window._falliti = ko;
    apriFoglio('<h2>' + T('Importazione finita') + '</h2><div class="lista" style="margin-top:12px"><div class="voce"><span class="t">' + T('Aggiunti') + '</span><span class="v">' + agg + '</span></div>' +
      '<div class="voce"><span class="t">' + T('Già presenti') + '</span><span class="v">' + gia + '</span></div><div class="voce"><span class="t">' + T('Non riusciti') + '</span><span class="v">' + ko.length + '</span></div></div>' +
      (ko.length ? '<h3 class="sez">' + T('Non riusciti') + '</h3><div class="lista">' + ko.map(function (f, i) {
        return '<div class="voce"><span class="t">' + esc(f.titolo) + '<small style="display:block;font-weight:500;color:var(--ink2);font-size:12px">' + esc(f.motivo) + '</small></span><button class="regola" data-a="cercaFallito" data-i="' + i + '">' + I('cerca', 14, 2.2) + ' ' + T('Cerca') + '</button></div>';
      }).join('') + '</div>' : '') +
      '<div style="display:grid;gap:10px">' + (ko.length ? '<button class="btn l" data-a="riprovaFalliti">' + I('aggiorna', 20) + ' ' + T('Riprova i non riusciti') + '</button>' : '') +
      (agg ? '<button class="btn l" data-a="nuovaCartella">' + I('cartella', 20) + ' ' + T('Sistema nelle cartelle') + '</button>' : '') + '<button class="btn" data-a="chiudiFoglio">' + T('Fatto') + '</button></div>');
    salvaStato(); render();
  });
}
function esportaOPML() {
  var gruppi = [{ nome: null, podcast: [] }];
  S.ordine.forEach(function (o) {
    if (o.t === 'p') gruppi[0].podcast.push(S.podcast[o.id]);
    else gruppi.push({ nome: S.cartelle[o.id].nome, podcast: S.cartelle[o.id].pids.map(function (pid) { return S.podcast[pid]; }) });
  });
  Scarichi.salvaFile('sintonia.opml', 'text/x-opml', scriviOPML(gruppi)).then(function (r) { if (r && r.salvato) toast(T('OPML salvato') + (r.percorso ? ': ' + r.percorso : '')); }, function () { toast(T('Salvataggio non riuscito')); });
}
function esportaCopia() {
  var ep = {};
  Object.keys(S.ep).forEach(function (pid) {
    ep[pid] = S.ep[pid].map(function (e) { var c = {}; for (var k in e) if (k !== 'note' && k !== 'file' && k !== 'fileBytes') c[k] = e[k]; return c; });
  });
  var copia = { app: 'sintonia', formato: 1, data: new Date().toISOString(), podcast: S.podcast, ep: ep,
    stato: { abitudini: S.abitudini, stat: S.stat, plP: S.plP, plOrd: S.plOrd, ordine: S.ordine, cartelle: S.cartelle, coda: S.coda, corrente: S.corrente, segnalibri: S.segnalibri, imp: S.imp, radio: S.radio, ordineR: S.ordineR, recentiR: S.recentiR, brani: S.brani, playlist: S.playlist, ordineM: S.ordineM, prefM: S.prefM, musicaFix: S.musicaFix, musicaAlb: S.musicaAlb } };
  var d = new Date(), nome = 'sintonia-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.json';
  Scarichi.salvaFile(nome, 'application/json', JSON.stringify(copia)).then(function (r) { if (r && r.salvato) toast(T('Copia salvata') + (r.percorso ? ': ' + r.percorso : '')); }, function () { toast(T('Salvataggio non riuscito')); });
}
function ripristinaCopia(testo) {
  var c;
  if (!String(testo || '').trim()) { toast(T('Il file è vuoto')); return; }
  try { c = JSON.parse(testo); } catch (e) { toast(T('File non valido')); return; }
  if (!c || c.app !== 'sintonia') { toast(T('Non è una copia di Sintonia')); return; }
  conferma(T('Sostituire la libreria con la copia?'), T('Ripristina'), true).then(function (si) {
    if (!si) return;
    scaricate().forEach(function (e) { Scarichi.elimina(e.file); });
    Lettore.ferma();
    S.podcast = c.podcast || {}; S.ep = c.ep || {};
    Object.keys(S.ep).forEach(function (pid) { S.ep[pid].forEach(function (e) { e.file = ''; e.fileBytes = 0; e.note = e.note || ''; }); });
    // le copertine salvate stanno nei file dell'app che ha fatto la copia: si riscaricano
    Object.keys(S.podcast).forEach(function (pid) { var p = S.podcast[pid]; delete p.cop; delete p.copDa; delete p.copV; });
    var st = c.stato || {};
    S.ordine = st.ordine || []; S.cartelle = st.cartelle || {}; S.coda = st.coda || []; S.corrente = st.corrente || null; S.segnalibri = st.segnalibri || [];
    S.radio = st.radio || {}; S.ordineR = st.ordineR || []; S.recentiR = st.recentiR || []; S.brani = st.brani || []; S.radioOra = null; brano = ''; S.playlist = st.playlist || {}; S.ordineM = st.ordineM || []; S.prefM = st.prefM || {}; S.musicaOra = null; S.musicaFix = st.musicaFix || {}; S.musicaAlb = st.musicaAlb || {}; S.musicaVer = {}; S.musicaProp = {}; M.grezzi = null; M.brani = null;
    if (st.imp) for (var k in st.imp) S.imp[k] = st.imp[k];
    if (st.stat) S.stat = st.stat;
    if (st.abitudini) S.abitudini = st.abitudini;
    S.plP = st.plP || null; S.plOrd = st.plOrd || null;
    rifaiIndice();
    DB.scrivi('podcast', S.podcast);
    Object.keys(S.ep).forEach(function (pid) { DB.scrivi('ep:' + pid, S.ep[pid]); });
    salvaStato(); playing = false;
    if (!altroOra() && S.corrente && puntata(S.corrente)) prepara(puntata(S.corrente), false);
    vaiScheda('libreria');
    assicuraCopertine();
    toast(T('Copia ripristinata'));
    aggiornaTuttiUI();
  });
}
function aggiornaTuttiUI(silenzioso) {
  if (V.aggiornando) return;
  V.aggiornando = true; render();
  return aggiornaRete().then(function () { return aggiornaTutti(); }).then(function (r) {
    scaricaInAttesa(); pulizia();
    V.aggiornando = false; S.imp.ultimoAgg = Date.now(); salvaStato(); render();
    if (!silenzioso) toast(r.nuove ? r.nuove + (r.nuove === 1 ? ' ' + T('puntata nuova') : ' ' + T('puntate nuove')) : T('Nessuna puntata nuova'));
  });
}

/* ---------- fogli specifici ---------- */
function foglioEp(eid) {
  var e = puntata(eid); if (!e) return;
  var p = S.podcast[e.pid] || {}, ora = suonaEp(e.id);
  var sb = S.segnalibri.filter(function (s) { return s.eid === eid; });
  apriFoglio('<h2>' + esc(e.titolo) + '</h2><div class="sotto">' + esc(p.titolo) + ' · ' + infoEp(e) + '</div>' +
    '<div class="azioni">' +
    '<button data-a="playEp" data-id="' + eid + '" data-chiudi="1">' + I(ora ? 'pausa' : 'play', 24) + (ora ? T('Pausa') : T('Ascolta')) + '</button>' +
    '<button data-a="codaDopo" data-id="' + eid + '">' + I('coda', 24) + T('Dopo questa') + '</button>' +
    '<button data-a="codaFondo" data-id="' + eid + '">' + I('coda', 24) + T('In fondo') + '</button>' +
    '<button data-a="dl" data-id="' + eid + '" data-chiudi="1">' + I(e.file ? 'cestino' : 'scarica', 24) + (e.file ? T('Elimina file') : S.dl[eid] ? T('Annulla') : T('Scarica')) + '</button>' +
    '<button data-a="ascoltata" data-id="' + eid + '">' + I(e.ascoltata ? 'aggiorna' : 'spunta', 24) + (e.ascoltata ? T('Da ascoltare') : T('Ascoltata')) + '</button>' +
    '<button data-a="archivia" data-id="' + eid + '">' + I('archivia', 24) + (e.archiviata ? T('Togli dall\'archivio') : T('Archivia')) + '</button>' +
    '<button class="largo" data-a="plDaEp" data-id="' + eid + '">' + I('playlist', 24) + T('Aggiungi a playlist') + '</button>' +
    '</div>' +
    (sb.length ? '<h3 class="sez">' + T('Segnalibri') + '</h3><div class="lista">' + sb.map(function (s) {
      return '<button class="voce" data-a="tempo" data-id="' + eid + '" data-t="' + s.pos + '">' + I('segnalibro', 20) + '<span class="t">' + durata(s.pos) + '</span><span class="v">' + dataBreve(s.quando) + '</span></button>';
    }).join('') + '</div>' : '') +
    '<div class="note" data-id="' + eid + '">' + noteSicure(e.note) + '</div>');
}
function foglioImpPod(pid) {
  var i = impPod(pid), p = S.podcast[pid];
  function sc(chiave, valori) {
    return '<div class="griglia-scelte">' + valori.map(function (v) { return '<button class="' + (i[chiave] === v[0] ? 'on' : '') + '" data-a="impPodV" data-id="' + pid + '" data-k="' + chiave + '" data-v="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div>';
  }
  var pi = p.imp || {};
  function tre(chiave, gen, valori) { // "Generale" + valori propri
    return '<div class="griglia-scelte"><button class="' + (pi[chiave] == null ? 'on' : '') + '" data-a="impPodV" data-id="' + pid + '" data-k="' + chiave + '" data-v="null">' + T('Generale') + ' (' + testoScelta(gen, S.imp[gen]) + ')</button>' +
      valori.map(function (v) { return '<button class="' + (pi[chiave] === v[0] ? 'on' : '') + '" data-a="impPodV" data-id="' + pid + '" data-k="' + chiave + '" data-v="' + JSON.stringify(v[0]) + '">' + v[1] + '</button>'; }).join('') + '</div>';
  }
  apriFoglio('<h2>' + esc(p.titolo) + '</h2>' +
    '<h3 class="sez">' + T('Scarica le nuove puntate') + '</h3>' + tre('auto', 'autoDl', [[true, T('Sì')], [false, T('No')]]) +
    '<h3 class="sez">' + T('Tieni scaricate') + '</h3>' + tre('tieni', 'tieni', [[0, T('Tutte')], [1, '1'], [3, '3'], [5, '5'], [10, '10']]) +
    '<h3 class="sez">' + T('Elimina dopo l\'ascolto') + '</h3>' + tre('dopoAscolto', 'dopoAscolto', SCELTE.dopoAscolto.v) +
    '<h3 class="sez">' + T('Ordine delle puntate') + '</h3><div class="griglia-scelte"><button class="' + (pi.ordine ? '' : 'on') + '" data-a="impPodV" data-id="' + pid + '" data-k="ordine" data-v="null">' + T('Automatico') + '</button>' +
      ORDINI.map(function (o) { return '<button class="' + (pi.ordine === o[0] ? 'on' : '') + '" data-a="impPodV" data-id="' + pid + '" data-k="ordine" data-v="&quot;' + o[0] + '&quot;">' + o[1] + '</button>'; }).join('') + '</div>' +
    '<h3 class="sez">' + T('Velocità') + '</h3>' + sc('vel', [[0, T('Generale')], [1, '1×'], [1.2, '1,2×'], [1.4, '1,4×'], [1.6, '1,6×'], [2, '2×']]) +
    '<h3 class="sez">' + T('Salta l\'inizio') + '</h3>' + sc('inizio', [[0, T('No')], [10, '10 s'], [20, '20 s'], [30, '30 s'], [60, '1 min'], [90, T('1,5 min')]]) +
    '<h3 class="sez">' + T('Salta la fine') + '</h3>' + sc('fine', [[0, T('No')], [10, '10 s'], [20, '20 s'], [30, '30 s'], [60, '1 min']]));
}
function voceRiga() { return '<button class="voce" data-a="voce">' + I('volume', 22) + '<span class="t">' + T('Voce più forte') + '</span><span class="int' + (S.imp.voce ? ' on' : '') + '"></span></button>'; }
function foglioVel() {
  var e = puntata(S.corrente); if (!e) return;
  var v = velAttuale(e), pp = impPod(e.pid).vel > 0;
  apriFoglio('<h2>' + T('Velocità') + '</h2><div class="griglia-scelte">' + [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 2, 2.5, 3].map(function (x) {
    return '<button class="' + (Math.abs(x - v) < .01 ? 'on' : '') + '" data-a="velV" data-v="' + x + '">' + fmtVel(x) + '</button>';
  }).join('') + '</div><div class="lista"><button class="voce" data-a="velSoloPod">' + I('mic', 22) + '<span class="t">' + T('Solo per questo podcast') + '</span><span class="int' + (pp ? ' on' : '') + '"></span></button>' + voceRiga() +
    '<button class="voce" data-a="chiaraPod">' + I('silenzio', 22) + '<span class="t">' + T('Voce più chiara') + '<small>' + (S.podcast[e.pid].imp && S.podcast[e.pid].imp.chiara != null ? T('solo questo podcast') : T('come per tutti')) + '</small></span><span class="int' + (chiaraPer(e) ? ' on' : '') + '"></span></button></div>');
}
function foglioTimer() {
  var att = V.timerEp ? 'ep' : V.timerCap ? 'cap' : V.timerFine ? 'min' : '';
  var e = !altroOra() && S.corrente && puntata(S.corrente), conCap = e && e.cap && e.cap.length > 1;
  apriFoglio('<h2>' + T('Timer') + '</h2><div class="griglia-scelte">' + [5, 10, 15, 30, 45, 60, 90].map(function (m) {
    return '<button data-a="timerV" data-v="' + m + '">' + m + ' min</button>';
  }).join('') + (S.radioOra || S.musicaOra ? '' : '<button class="' + (att === 'ep' ? 'on' : '') + '" data-a="timerV" data-v="ep">' + (S.libroOra ? T('Fine capitolo') : T('Fine puntata')) + '</button>') +
    (conCap ? '<button class="' + (att === 'cap' ? 'on' : '') + '" data-a="timerV" data-v="cap">' + T('Fine capitolo') + '</button>' : '') + '</div>' +
    (att ? '<button class="btn l" style="width:100%" data-a="timerV" data-v="0">' + T('Spegni il timer') + '</button>' : ''));
}
function foglioSposta(pid) {
  var da = cartellaDi(pid);
  apriFoglio('<h2>' + T('Sposta in') + '</h2><div class="menu-v">' +
    ordineCorr().filter(function (o) { return o.t === 'c'; }).map(function (o) {
      return '<button data-a="spostaV" data-id="' + pid + '" data-v="' + o.id + '">' + I('cartella', 22) + esc(S.cartelle[o.id].nome) + (da === o.id ? '<span class="dx">' + I('spunta', 20, 2.4) + '</span>' : '') + '</button>';
    }).join('') +
    '<button data-a="spostaNuova" data-id="' + pid + '">' + I('piu', 22) + T('Nuova cartella') + '</button>' +
    (da ? '<button data-a="spostaV" data-id="' + pid + '" data-v="">' + I('podcast', 22) + T('Fuori dalle cartelle') + '</button>' : '') + '</div>');
}
var selezione = {};
function foglioSeleziona(titolo, pre, fatto) {
  selezione = {}; (pre || []).forEach(function (p) { selezione[p] = 1; });
  window._selFatto = fatto;
  apriFoglio('<h2>' + esc(titolo) + '</h2><div id="sel-lista">' + ordineElementi().map(function (pid) {
    return '<button class="sel' + (selezione[pid] ? ' on' : '') + '" data-a="selToggle" data-id="' + pid + '"><div class="c">' + copEl(pid) + '</div><b>' + esc(titoloEl(pid)) + '</b><span class="box">' + I('spunta', 16, 3) + '</span></button>';
  }).join('') + '</div><button class="btn" style="width:100%;margin-top:14px;position:sticky;bottom:0" data-a="selFatto">' + T('Conferma') + '</button>');
}

/* ---------- azioni ---------- */
var AZ = {
  scheda: function (el) { vaiScheda(el.dataset.v); },
  indietro: function () { chiudiStrato('pagina'); },
  chiudiFoglio: function () { chiudiFoglio(); },
  confSi: function () { chiudiFoglio().then(function () { if (window._conferma) window._conferma(true); }); },
  confNo: function () { chiudiFoglio().then(function () { if (window._conferma) window._conferma(false); }); },
  testoOk: function () { var v = $('#campo-t').value.trim(); chiudiFoglio().then(function () { if (window._testo) window._testo(v); }); },
  sezioni: function () {
    // Audiolibri nascosti finché non sono pronti
    function r(id, ic, nome, col, sotto) {
      return '<button data-a="vaiSezione" data-v="' + id + '"><span class="q sottile">' + I(ic, 26, 1.8) + '</span><span>' + nome + '<small>' + sotto + '</small></span>' + (S.imp.sezione === id ? '<span class="dx">' + I('spunta', 22, 2.4) + '</span>' : '') + '</button>';
    }
    function presto(ic, nome, col) { return '<button class="spento" data-a="presto"><span class="q sottile" style="opacity:.45">' + I(ic, 26, 1.8) + '</span><span>' + nome + '<small>' + T('Presto') + '</small></span></button>'; }
    var np = radioPreferite().length;
    var nl = libriVisibili().length;
    apriFoglio('<h2>' + T('Sezioni') + '</h2><div class="menu-v">' + r('podcast', 'mic', T('Podcast'), '#e2531f', Object.keys(S.podcast).length + ' ' + T('podcast')) + r('libri', 'libro', T('Audiolibri'), '#3d5a80', nl + ' ' + (nl === 1 ? T('libro') : T('libri'))) +
      r('radio', 'radio', T('Radio'), '#8a5a44', np + (np === 1 ? ' ' + T('preferita') : ' ' + T('preferite'))) + r('musica', 'nota', T('Musica'), '#6d597a', M.brani ? M.brani.length + ' ' + (M.brani.length === 1 ? T('brano') : T('brani')) : '') + '</div>');
  },
  selInizia: function (el) {
    var dove = el.dataset.dove || 'libreria';
    var go = function () {
      if (dove === 'libreria' && (V.pila.length || V.scheda !== 'libreria')) vaiScheda('libreria');
      V.riordina = false; V.riordinaCart = false;
      V.sel = { dove: dove, ids: {}, multi: true };
      if (el.dataset.k) V.sel.ids[el.dataset.k] = 1;
      if (dove === 'cartella') renderCartella(); else render();
    };
    if (foglioAperto) chiudiFoglio().then(go); else go();
  },
  selTutti: function () {
    var l = chiaviSelezionabili(), tutti = tuttiScelti();
    V.sel.ids = {}; if (!tutti) l.forEach(function (k) { V.sel.ids[k] = 1; });
    aggiornaSel();
  },
  selFine: function () { fineSel(); },
  selEpFine: function () { fineSelEp(); },
  selEpArchivia: function () {
    var l = puntateSel(); l = l.filter(function (e) { return e.id !== S.corrente; }); var rimetti = archiviaLista(l);
    fineSelEp();
    if (l.length) toastAzione(l.length + (l.length === 1 ? ' ' + T('puntata archiviata') : ' ' + T('puntate archiviate')), T('Annulla'), function () { rimetti(); render(); });
  },
  selEpAltro: function () {
    apriFoglio('<div class="menu-v"><button data-a="selEpDaAscoltare">' + I('aggiorna', 22) + T('Segna da ascoltare') + '</button>' +
      '<button data-a="selEpDisarchivia">' + I('archivia', 22) + T('Togli dall\'archivio') + '</button>' +
      '<button class="rosso" data-a="selEpElimina">' + I('cestino', 22) + T('Elimina file scaricati') + '</button></div>');
  },
  selEpDisarchivia: function () { var l = puntateSel(); l.forEach(function (e) { archivia(e, false); }); chiudiFoglio().then(function () { toast(l.length + ' ' + T('tolte dall\'archivio')); fineSelEp(); }); },
  cercaEp: function () { if (V.cercaEp != null) { V.cercaEp = null; } else { V.cercaEp = ''; V.cercaEpFuoco = true; } render(); },
  mostraArch: function () { S.imp.nascondiArch = S.imp.nascondiArch === false; salvaStato(); var top = V.pila[V.pila.length - 1]; $('#elenco-ep').innerHTML = elencoEp(top.id); },
  selEpTutte: function () {
    var l = righeVisibili(), tutte = l.every(function (id) { return V.selEp.ids[id]; });
    V.selEp.ids = {}; if (!tutte) l.forEach(function (id) { V.selEp.ids[id] = 1; });
    render();
  },
  selEpAscoltate: function () {
    var l = puntateSel(); l.forEach(segnaFatta);
    toast(l.length + (l.length === 1 ? ' ' + T('puntata segnata come ascoltata') : ' ' + T('puntate segnate come ascoltate'))); fineSelEp();
  },
  selEpDaAscoltare: function () { var l = puntateSel(); l.forEach(function (e) { segnaAscoltata(e, false); }); chiudiFoglio().then(function () { toast(l.length + ' da ascoltare'); fineSelEp(); }); },
  selEpCoda: function () { var l = puntateSel(); l.forEach(function (e) { inCoda(e.id, 'fondo'); }); toast(l.length + ' ' + T('in coda')); fineSelEp(); },
  selEpScarica: function () { var l = puntateSel().filter(function (e) { return !e.file; }); l.forEach(scarica); toast(l.length + ' ' + T('download avviati')); fineSelEp(); },
  selEpElimina: function () {
    var l = puntateSel().filter(function (e) { return e.file || S.dl[e.id]; });
    if (!l.length) { chiudiFoglio(); toast(T('Nessun file scaricato')); return; }
    conferma(T('Eliminare') + ' ' + l.length + (l.length === 1 ? ' ' + T('file scaricato?') : ' ' + T('file scaricati?')), T('Elimina'), true).then(function (si) { if (si) { l.forEach(eliminaFile); fineSelEp(); } });
  },
  miSeleziona: function () {
    var m = menuIcona; chiudiMenuIcona().then(function () {
      if (!m) return;
      if (!V.sel || V.sel.dove !== m.dove || !V.sel.multi) entraSel(m.dove, true);
      V.sel.ids[m.k] = 1; aggiornaSel();
    });
  },
  miApri: function () { var m = menuIcona; chiudiMenuIcona().then(function () { if (m) AZ.apriCart({ dataset: { id: m.k.slice(2) } }); }); },
  miDim: function () {
    var m = menuIcona; chiudiMenuIcona().then(function () {
      if (!m) return;
      var t = m.k.slice(0, 1), id = m.k.slice(2), o = voce(t, id); window._dimId = id;
      if (t === 'p') apriFoglio('<h2>' + esc(titoloEl(id)) + '</h2><div class="dims" style="grid-template-columns:repeat(3,1fr)">' + dimsPodcast(o ? o.dim : '1') + '</div>');
      else apriFoglio('<h2>' + esc(S.cartelle[id].nome) + '</h2><div class="dims">' + dimsCartella(o.dim, 'dimCart') + '</div>');
    });
  },
  miRinomina: function () { var m = menuIcona; chiudiMenuIcona().then(function () { if (m) AZ.rinominaCartId({ dataset: { id: m.k.slice(2) } }); }); },
  miElimina: function () { var m = menuIcona; chiudiMenuIcona().then(function () { if (m) AZ.eliminaCart({ dataset: { id: m.k.slice(2) } }); }); },
  miSposta: function () { var m = menuIcona; chiudiMenuIcona().then(function () { if (m) foglioSposta(m.k.slice(2)); }); },
  miTogli: function () { var m = menuIcona; chiudiMenuIcona().then(function () { if (m) { spostaIn(m.k.slice(2), null); render(); } }); },
  miAscoltati: function () {
    var m = menuIcona; chiudiMenuIcona().then(function () {
      if (!m) return;
      var pid = m.k.slice(2), p = S.podcast[pid];
      conferma(T('Segnare come ascoltate tutte le puntate di') + ' ' + p.titolo + '?', T('Segna')).then(function (si) {
        if (!si) return;
        (S.ep[pid] || []).forEach(function (e) { if (e.id === S.corrente) segnaFatta(e); else { e.ascoltata = true; e.nuova = false; e.pos = 0; } });
        S.coda = S.coda.filter(function (x) { return !idx[x] || !idx[x].ascoltata; }); salvaPodcast(pid); salvaStato(); render();
      });
    });
  },
  miDisiscrivi: function () { var m = menuIcona; chiudiMenuIcona().then(function () { if (m) AZ.disiscrivi({ dataset: { id: m.k.slice(2) } }); }); },
  selPassaMulti: function () {
    if (!V.sel) return;
    V.sel.multi = true;
    if (V.sel.dove === 'cartella') aggiornaSel();
    else { var ts = $('#vista .testa'); if (ts) ts.outerHTML = testaLib(); aggiornaSel(); }
  },
  selMulti: function () { AZ.selInizia({ dataset: {} }); },
  selDim: function () {
    var k = Object.keys(V.sel.ids)[0]; if (!k) return;
    var t = k.slice(0, 1), id = k.slice(2), o = voce(t, id); window._dimId = id;
    if (t === 'p') apriFoglio('<h2>' + esc(titoloEl(id)) + '</h2><div class="dims" style="grid-template-columns:repeat(3,1fr)">' + dimsPodcast(o ? o.dim : '1') + '</div>');
    else apriFoglio('<h2>' + esc(S.cartelle[id].nome) + '</h2><div class="dims">' + dimsCartella(o.dim, 'dimCart') + '</div>');
  },
  selRinomina: function () { var k = Object.keys(V.sel.ids)[0]; if (k) AZ.rinominaCartId({ dataset: { id: k.slice(2) } }); },
  selApri: function () { var k = Object.keys(V.sel.ids)[0]; if (!k) return; fineSel(); AZ.apriCart({ dataset: { id: k.slice(2) } }); },
  selOpzioni: function () {
    var k = Object.keys(V.sel.ids)[0]; if (!k) return;
    if (V.sel.dove === 'cartella') AZ.voceCart(k); else AZ.menuVoce(k);
  },
  selSposta: function () {
    var pids = pidsSel(); if (!pids.length) return;
    apriFoglio('<h2>' + T('Sposta') + ' ' + pids.length + ' ' + T('in') + '</h2><div class="menu-v">' +
      ordineCorr().filter(function (o) { return o.t === 'c'; }).map(function (o) {
        return '<button data-a="selSpostaV" data-v="' + o.id + '">' + I('cartella', 22) + esc(S.cartelle[o.id].nome) + '</button>';
      }).join('') +
      '<button data-a="selCartellaNuova">' + I('piu', 22) + T('Nuova cartella') + '</button>' +
      '<button data-a="selSpostaV" data-v="">' + I('podcast', 22) + T('Fuori dalle cartelle') + '</button></div>');
  },
  selSpostaV: function (el) {
    var pids = pidsSel(), cid = el.dataset.v || null;
    pids.forEach(function (p) { spostaIn(p, cid); });
    chiudiFoglio().then(function () { toast(pids.length + ' ' + T('spostati')); fineSel(); });
  },
  selFuori: function () { var pids = pidsSel(); pids.forEach(function (p) { spostaIn(p, null); }); toast(pids.length + ' ' + T('tolti dalla cartella')); fineSel(); },
  selCartellaNuova: function () {
    var pids = pidsSel(); if (!pids.length) return;
    chiediTesto(T('Nuova cartella'), '', T('Crea')).then(function (n) { if (!n) return; creaCartella(n, pids); toast(T('Cartella') + ' ' + n + ' ' + T('creata')); fineSel(); });
  },
  selAscoltati: function () {
    var pids = pidsSel();
    conferma(T('Segnare come ascoltate tutte le puntate di') + ' ' + pids.length + ' ' + T('podcast?'), T('Segna')).then(function (si) {
      if (!si) return;
      pids.forEach(function (p) { (S.ep[p] || []).forEach(function (e) { if (e.id === S.corrente) segnaFatta(e); else { e.ascoltata = true; e.nuova = false; e.pos = 0; } }); salvaPodcast(p); });
      S.coda = S.coda.filter(function (x) { return !idx[x] || !idx[x].ascoltata; }); salvaStato(); fineSel();
    });
  },
  selDisiscrivi: function () {
    var pids = pidsSel(), cids = cidsSel();
    var frasi = [];
    if (cids.length) frasi.push(T('eliminare') + ' ' + (cids.length === 1 ? T('la cartella') + ' (' + (inRadio() ? T('le radio') : inMusica() ? T('i preferiti') : T('i podcast')) + ' ' + T('restano') + ')' : cids.length + ' ' + T('cartelle') + ' (' + (inRadio() ? T('le radio') : inMusica() ? T('i preferiti') : T('i podcast')) + ' ' + T('restano') + ')'));
    if (pids.length) frasi.push(inMusica() ? T('togliere') + ' ' + pids.length + ' ' + T('elementi dai Preferiti') : inRadio() ? T('togliere') + ' ' + pids.length + ' ' + T('radio dalle preferite') : T('annullare l\'iscrizione a') + ' ' + pids.length + ' ' + T('podcast'));
    var t = frasi.join(' ' + T('e') + ' ') + '?';
    conferma(t.charAt(0).toUpperCase() + t.slice(1), T('Elimina'), true).then(function (si) {
      if (!si) return;
      cids.forEach(eliminaCartella);
      pids.forEach(function (p) {
        if (S.prefM[p]) { togliPref(p); return; }
        if (S.radio[p]) { togliPreferita(p); return; }
        if (!S.radioOra && S.corrente && puntata(S.corrente) && puntata(S.corrente).pid === p) { Lettore.ferma(); playing = false; }
        disiscrivi(p);
      });
      fineSel();
    });
  },
  cercaFallito: function (el) {
    var f = (window._falliti || [])[+el.dataset.i]; if (!f) return;
    V.cerca = { q: f.titolo, ris: null };
    chiudiFoglio().then(function () { if (V.pila.length || V.scheda !== 'libreria') vaiScheda('libreria'); apri({ tipo: 'cerca' }); faiRicerca(); });
  },
  ordine: function (el) { foglioOrdine(el.dataset.id); },
  ordineV: function (el) {
    var p = S.podcast[el.dataset.id]; p.imp = p.imp || {};
    p.imp.ordine = el.dataset.v || null; salvaPodcast(p.id);
    chiudiFoglio().then(function () { render(); vista.scrollTop = 0; });
  },
  fineCoda: function (el) { S.imp.fineCoda = el.dataset.v; salvaStato(); render(); },
  tema: function (el) { cambiaTema(el.dataset.v); render(); },
  sceltaLingua: function () {
    apriFoglio('<h2>' + T('Lingua') + '</h2><div class="menu-v">' + LINGUE.map(function (l) {
      return '<button data-a="sceltaLinguaV" data-v="' + l[0] + '">' + l[1] + (l[0] === LINGUA ? '<span class="dx">' + I('spunta', 20, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
  },
  sceltaLinguaV: function (el) { var l = el.dataset.v; if (l === LINGUA) { chiudiFoglio(); return; } chiudiFoglio().then(function () { cambiaLingua(l); }); },
  sceltaBadge: function () {
    var att = S.imp.badge || 'pallino';
    apriFoglio('<h2>' + T('Numero sulle copertine') + '</h2><div class="menu-v">' + [['nuove', T('Puntate nuove')], ['daAscoltare', T('Puntate da ascoltare')], ['pallino', T('Pallino se c\'è una novità')], ['nessuno', T('Nessuno')]].map(function (o) {
      return '<button data-a="sceltaBadgeV" data-v="' + o[0] + '">' + o[1] + (att === o[0] ? '<span class="dx">' + I('spunta', 20, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
  },
  sceltaBadgeV: function (el) { S.imp.badge = el.dataset.v; salvaStato(); chiudiFoglio().then(render); },
  azioneToast: function () { var f = azioneToast; azioneToast = null; $('#toast').classList.remove('on'); if (f) f(); },
  campanello: function (el) {
    var p = S.podcast[el.dataset.id]; p.imp = p.imp || {};
    if (p.imp.avvisi) { p.imp.avvisi = false; salvaPodcast(p.id); sincronizzaAvvisi(); render(); toast(T('Notifiche disattivate per') + ' ' + p.titolo); return; }
    Sistema.permessoNotifiche().then(function (ok) {
      if (!ok) { toast(T('Notifiche non permesse: attivale nelle impostazioni di Android')); return; }
      p.imp.avvisi = true; salvaPodcast(p.id); sincronizzaAvvisi(); render();
      toast(T('Ti avviso quando esce una puntata di') + ' ' + p.titolo);
    });
  },
  provaAvvisi: function () { Sistema.controllaOra(); toast(T('Controllo avviato')); },
  regoleDl: function () { apriFoglio('<h2>' + T('Regole dei download') + '</h2><div class="lista" style="margin-top:12px">' + righeDownload() + '</div>'); },
  sceltaDl: function (el) { foglioSceltaDl(el.dataset.k); },
  /* HyperOS/MIUI chiudono tutto togliendo l'app dai recenti: servono avvio automatico e batteria senza restrizioni */
  sfondoDl: function () {
    Sistema.sfondo().then(function (r) {
      apriFoglio('<h2>' + T('Download ad app chiusa') + '</h2><div class="menu-v">' +
        (r.xiaomi ? '<button data-a="sfondoApri" data-v="autoavvio">' + I('aggiorna', 22) + T('Avvio automatico') + '</button>' : '') +
        '<button data-a="sfondoApri" data-v="batteria">' + I('batteria', 22) + T('Batteria senza restrizioni') +
        (r.batteriaLibera ? '<span class="dx">' + I('spunta', 20, 2.4) + '</span>' : '') + '</button></div>');
    });
  },
  sfondoApri: function (el) { var t = el.dataset.v; chiudiFoglio().then(function () { Sistema.apriSfondo(t); }); },
  sceltaDlV: function (el) {
    var k = el.dataset.k; S.imp[k] = JSON.parse(el.dataset.v); salvaStato();
    if (k === 'oreControllo') sincronizzaAvvisi();
    var tolte = pulizia(); if (k === 'soloWifi' || k === 'autoDl') aggiornaRete().then(scaricaInAttesa);
    chiudiFoglio().then(function () { render(); if (tolte) toast(tolte + (tolte === 1 ? ' ' + T('puntata eliminata') : ' ' + T('puntate eliminate'))); });
  },
  presto: function () { toast(T('In arrivo nelle prossime versioni')); },
  sostenitore: function () { apriSostenitore(S.imp.ultimoOrdine); },
  mancia: function (el) { Donazioni.compra(el.dataset.id).catch(function () { toast(T('Pagamento non disponibile')); }); },
  cerca: function () { chiudiFoglio().then(function () { apri({ tipo: 'cerca' }); }); },
  menuPiu: function () {
    if (inRadio()) {
      apriFoglio('<div class="menu-v">' +
        '<button data-a="radioCerca">' + I('cerca', 22) + T('Cerca una radio') + '</button>' +
        '<button data-a="radioNuova">' + I('link', 22) + T('Aggiungi da indirizzo') + '</button>' +
        '<button data-a="nuovaCartella">' + I('cartella', 22) + T('Nuova cartella') + '</button>' +
        (VR.f === 'pref' ? '<button data-a="selInizia">' + I('selezione', 22) + T('Seleziona') + '</button>' : '') + '</div>');
      return;
    }
    apriFoglio('<div class="menu-v">' +
      '<button data-a="cerca">' + I('cerca', 22) + T('Cerca un podcast') + '</button>' +
      '<button data-a="aggiungiRss">' + I('link', 22) + T('Aggiungi da indirizzo RSS') + '</button>' +
      '<button data-a="importaOPML">' + I('importa', 22) + T('Importa OPML') + '</button>' +
      '<button data-a="nuovaCartella">' + I('cartella', 22) + T('Nuova cartella') + '</button>' +
      '<button data-a="selInizia">' + I('selezione', 22) + T('Seleziona') + '</button>' +
      '<button data-a="aggiornaTutti" data-chiudi="1">' + I('aggiorna', 22) + T('Aggiorna i podcast') + '</button></div>');
  },
  aggiungiRss: function () {
    chiediTesto(T('Indirizzo RSS'), 'https://', T('Aggiungi')).then(function (u) {
      if (!u || !/^https?:\/\/.+/.test(u)) return;
      toast(T('Aggiunta in corso…'));
      iscrivi(u).then(function (pid) { render(); apri({ tipo: 'podcast', id: pid }); }, function (e) { toast(T('Feed non valido') + ': ' + e.message); });
    });
  },
  aggiungiUrl: function () {
    var u = V.cerca.q.trim(); toast(T('Aggiunta in corso…'));
    iscrivi(u).then(function (pid) { V.pila.pop(); V.pila.push({ tipo: 'podcast', id: pid }); render(); }, function (e) { toast(T('Feed non valido') + ': ' + e.message); });
  },
  importaOPML: function () { chiudiFoglio().then(function () { modoFile = 'opml'; $('#file').click(); }); },
  esportaOPML: esportaOPML,
  esportaCopia: esportaCopia,
  ripristina: function () { modoFile = 'copia'; $('#file').click(); },
  riprovaFalliti: function () {
    var ko = window._falliti || [];
    importaOPML(scriviOPML([{ nome: null, podcast: ko.map(function (f) { return { titolo: f.titolo, url: f.url }; }) }]));
  },
  nuovaCartella: function () {
    chiediTesto(T('Nuova cartella'), '', T('Avanti')).then(function (nome) {
      if (!nome) return;
      setTimeout(function () {
        foglioSeleziona(nome, [], function (pids) { creaCartella(nome, pids); render(); });
      }, 50);
    });
  },
  avviaRiordina: function (el) { AZ.selInizia(el || { dataset: {} }); },
  fineRiordina: function () { V.riordina = false; salvaStato(); render(); },
  aggiornaTutti: function (el) { if (el && el.dataset.chiudi) chiudiFoglio(); aggiornaTuttiUI(); },
  apriPod: function (el) { V.filtroEp = 'tutte'; V.quanteEp = 80; var go = function () { apri({ tipo: 'podcast', id: el.dataset.id }); }; if (V.cartella) chiudiStrato('cartella').then(go); else go(); },
  apriCart: function (el) {
    V.cartella = el.dataset.id; V.riordinaCart = false;
    renderCartella(); $('#cartella').classList.add('aperto'); apriStrato('cartella');
  },
  chiudiCart: function () { chiudiStrato('cartella'); },
  rinominaCart: function () {
    var c = S.cartelle[V.cartella];
    chiediTesto(T('Nome della cartella'), c.nome, T('Salva')).then(function (n) { if (n) { c.nome = n; salvaStato(); render(); } });
  },
  dimCartAperta: function (el) { voce('c', V.cartella).dim = el.dataset.v; salvaStato(); render(); },
  riordinaCart: function () { V.riordinaCart = !V.riordinaCart; salvaStato(); renderCartella(); },
  aggiungiACart: function () {
    var cid = V.cartella;
    foglioSeleziona(T('Aggiungi a') + ' ' + S.cartelle[cid].nome, S.cartelle[cid].pids, function (pids) {
      S.cartelle[cid].pids.slice().forEach(function (pid) { if (pids.indexOf(pid) < 0) spostaIn(pid, null); });
      pids.forEach(function (pid) { if (S.cartelle[cid].pids.indexOf(pid) < 0) spostaIn(pid, cid); });
      render();
    });
  },
  selToggle: function (el) { var id = el.dataset.id; if (selezione[id]) delete selezione[id]; else selezione[id] = 1; el.classList.toggle('on', !!selezione[id]); },
  selFatto: function () {
    var pids = ordineElementi().filter(function (p) { return selezione[p]; });
    chiudiFoglio().then(function () { if (window._selFatto) window._selFatto(pids); });
  },
  menuVoce: function (k) {
    var t = k.split(':')[0], id = k.split(':')[1], o = voce(t, id);
    if (t === 'p') {
      var p = S.podcast[id];
      apriFoglio('<h2>' + esc(p.titolo) + '</h2><div class="dims" style="grid-template-columns:repeat(3,1fr)" data-id="' + id + '">' + dimsPodcast(o ? o.dim : '1') + '</div><div class="menu-v">' +
        '<button data-a="apriPod" data-id="' + id + '" data-chiudi="1">' + I('podcast', 22) + T('Apri') + '</button>' +
        '<button data-a="sposta" data-id="' + id + '">' + I('cartella', 22) + T('Sposta in cartella') + '</button>' +

        '<button class="rosso" data-a="disiscrivi" data-id="' + id + '">' + I('cestino', 22) + T('Annulla iscrizione') + '</button></div>');
      window._dimId = id;
    } else {
      var c = S.cartelle[id];
      apriFoglio('<h2>' + esc(c.nome) + '</h2><div class="dims">' + dimsCartella(o.dim, 'dimCart') + '</div><div class="menu-v">' +
        '<button data-a="apriCartDaMenu" data-id="' + id + '">' + I('cartella', 22) + T('Apri') + '</button>' +
        '<button data-a="rinominaCartId" data-id="' + id + '">' + I('matita', 22) + T('Rinomina') + '</button>' +
        '<button class="rosso" data-a="eliminaCart" data-id="' + id + '">' + I('cestino', 22) + T('Elimina cartella') + '</button></div>');
      window._dimId = id;
    }
  },
  voceCart: function (k) {
    var id = k.split(':')[1], p = S.podcast[id];
    apriFoglio('<h2>' + esc(p.titolo) + '</h2><div class="menu-v">' +
      '<button data-a="apriPod" data-id="' + id + '" data-chiudi="1">' + I('podcast', 22) + T('Apri') + '</button>' +
      '<button data-a="togliDaCart" data-id="' + id + '">' + I('esporta', 22) + T('Togli dalla cartella') + '</button>' +

      '<button data-a="sposta" data-id="' + id + '">' + I('cartella', 22) + T('Sposta in altra cartella') + '</button>' +
      '<button class="rosso" data-a="disiscrivi" data-id="' + id + '">' + I('cestino', 22) + T('Annulla iscrizione') + '</button></div>');
  },
  dimPod: function (el) { var o = voce('p', window._dimId); if (o) { o.dim = el.dataset.v; salvaStato(); render(); el.parentNode.innerHTML = dimsPodcast(o.dim); } },
  dimCart: function (el) { var o = voce('c', window._dimId); o.dim = el.dataset.v; salvaStato(); render(); el.parentNode.innerHTML = dimsCartella(o.dim, 'dimCart'); },
  apriCartDaMenu: function (el) { chiudiFoglio().then(function () { AZ.apriCart(el); }); },
  rinominaCartId: function (el) {
    var c = S.cartelle[el.dataset.id];
    chiediTesto(T('Nome della cartella'), c.nome, T('Salva')).then(function (n) { if (n) { c.nome = n; salvaStato(); render(); } });
  },
  eliminaCart: function (el) {
    conferma(T('Eliminare la cartella?') + ' ' + (inRadio() ? T('Le radio') : inMusica() ? T('I preferiti') : T('I podcast')) + ' ' + T('restano') + '.', T('Elimina'), true).then(function (si) { if (si) { eliminaCartella(el.dataset.id); render(); } });
  },
  sposta: function (el) { foglioSposta(el.dataset.id); },
  spostaV: function (el) { spostaIn(el.dataset.id, el.dataset.v || null); chiudiFoglio(); render(); },
  spostaNuova: function (el) {
    var pid = el.dataset.id;
    chiediTesto(T('Nuova cartella'), '', T('Crea')).then(function (n) { if (n) { creaCartella(n, [pid]); render(); } });
  },
  togliDaCart: function (el) { spostaIn(el.dataset.id, null); chiudiFoglio(); render(); },
  disiscrivi: function (el) {
    var pid = el.dataset.id, p = S.podcast[pid];
    conferma(T('Annullare l\'iscrizione a') + ' ' + p.titolo + '?', T('Annulla iscrizione'), true).then(function (si) {
      if (!si) return;
      if (!S.radioOra && S.corrente && puntata(S.corrente) && puntata(S.corrente).pid === pid) { Lettore.ferma(); playing = false; }
      disiscrivi(pid);
      var top = V.pila[V.pila.length - 1];
      if (top && top.id === pid) chiudiStrato('pagina'); else render();
    });
  },
  menuPod: function (el) { AZ.menuVoce('p:' + el.dataset.id); },
  aggiornaPod: function (el) {
    toast(T('Aggiornamento…'));
    aggiorna(el.dataset.id).then(function (n) { render(); toast(n.length ? n.length + ' ' + T('nuove') : T('Nessuna puntata nuova')); }, function () { toast(T('Aggiornamento non riuscito')); });
  },
  impPod: function (el) { foglioImpPod(el.dataset.id); },
  impPodV: function (el) {
    var p = S.podcast[el.dataset.id]; p.imp = p.imp || {};
    var val = JSON.parse(el.dataset.v);
    p.imp[el.dataset.k] = val;
    if (el.dataset.k === 'dopoAscolto') delete p.imp.cancella;
    if (el.dataset.k === 'auto' && impPod(p.id).auto) { var u = (S.ep[p.id] || []).find(function (e) { return !e.ascoltata; }); if (u && !u.file) scarica(u); }
    salvaPodcast(p.id); applicaTieni(p.id); pulizia();
    if (el.dataset.k === 'vel' && !altroOra() && S.corrente && puntata(S.corrente).pid === p.id) Lettore.velocita(velAttuale(puntata(S.corrente)));
    foglioImpPod(p.id); render();
  },
  impPodB: function (el) {
    var p = S.podcast[el.dataset.id]; p.imp = p.imp || {};
    p.imp[el.dataset.k] = !impPod(p.id)[el.dataset.k];
    if (el.dataset.k === 'auto' && p.imp.auto) { var u = (S.ep[p.id] || []).find(function (e) { return !e.ascoltata; }); if (u) scarica(u); }
    salvaPodcast(p.id); foglioImpPod(p.id); render();
  },
  espandi: function (el) { el.classList.toggle('aperta'); },
  filtroEp: function (el) { V.filtroEp = el.dataset.v; V.quanteEp = 80; render(); },
  altreEp: function () { V.quanteEp += 80; render(); },
  filtroNov: function (el) { V.filtroNov = el.dataset.v; render(); },
  topGen: function (el) {
    var sx = $('.top-gen') ? $('.top-gen').scrollLeft : 0;
    V.top.gen = +el.dataset.v; $('#ris').innerHTML = risCerca();
    if ($('.top-gen')) $('.top-gen').scrollLeft = sx;
  },
  anteprima: function (el) {
    var r = risDa(el)[+el.dataset.i];
    var pid = 'p' + hash(r.url);
    if (S.podcast[pid]) { apri({ tipo: 'podcast', id: pid }); return; }
    toast(T('Caricamento…'));
    leggiFeed(r.url).then(function (f) {
      f.pod.img = f.pod.img || r.img;
      V.anteprima = { url: r.url, pod: f.pod, ep: f.ep, info: r };
      apri({ tipo: 'podcast', id: pid });
    }, function () { toast(T('Feed non raggiungibile')); });
  },
  iscriviRis: function (el) {
    var r = risDa(el)[+el.dataset.i];
    el.innerHTML = '<div class="carica"></div>';
    iscrivi(r.url, r).then(function () { $('#ris').innerHTML = risCerca(); toast(T('Iscritto a') + ' ' + r.titolo); renderSchede(); }, function () { toast(T('Feed non raggiungibile')); $('#ris').innerHTML = risCerca(); });
  },
  iscriviAnteprima: function () {
    var a = V.anteprima;
    iscrivi(a.url, a.info).then(function () { V.anteprima = null; render(); toast(T('Iscritto')); }, function () { toast(T('Feed non raggiungibile')); });
  },
  ep: function (el) { foglioEp(el.dataset.id); },
  playEp: function (el) {
    var id = el.dataset.id;
    var fai = function () { if (id === S.corrente && !altroOra()) { if (playing) Lettore.pausa(); else { inPartenza(); Lettore.play(); } } else ascolta(id); };
    if (el.dataset.chiudi) chiudiFoglio().then(fai); else fai();
  },
  dl: function (el) {
    var e = puntata(el.dataset.id); if (!e) return;
    if (S.dl[e.id]) { Scarichi.annulla(e.id); return; }
    if (e.file) {
      var f = function () { conferma(T('Eliminare il file scaricato?'), T('Elimina'), true).then(function (si) { if (si) { eliminaFile(e); render(); aggiornaSpazio(); toast(T('File eliminato')); } }); };
      if (foglioAperto) chiudiFoglio().then(function () { setTimeout(f, 30); }); else f();
      return;
    }
    scarica(e); if (el.dataset.chiudi) chiudiFoglio(); render();
  },
  codaDopo: function (el) { inCoda(el.dataset.id, 'dopo'); chiudiFoglio(); toast(T('Dopo questa puntata')); render(); },
  codaFondo: function (el) { inCoda(el.dataset.id, 'fondo'); chiudiFoglio(); toast(T('In fondo alla coda')); render(); },
  ascoltata: function (el) { var e = puntata(el.dataset.id); if (e.ascoltata) segnaAscoltata(e, false); else segnaFatta(e); chiudiFoglio(); render(); },
  archivia: function (el) {
    var e = puntata(el.dataset.id), su = !e.archiviata;
    var rimetti = su ? archiviaLista([e]) : archivia(e, false); chiudiFoglio(); render();
    if (su) toastAzione(T('Puntata archiviata'), T('Annulla'), function () { rimetti(); render(); });
  },
  archiviaTutte: function () {
    var l = tutteNuove(), f = V.filtroNov;
    if (f === 'corso') return;
    if (f !== 'tutte' && S.cartelle[f]) l = l.filter(function (e) { return S.cartelle[f].pids.indexOf(e.pid) >= 0; });
    if (!l.length) return;
    var rimetti = archiviaLista(l); render();
    toastAzione(l.length + ' ' + (l.length === 1 ? T('puntata archiviata') : T('puntate archiviate')), T('Annulla'), function () { rimetti(); render(); });
  },
  vaiPodcast: function (el) {
    var pid = el.dataset.id;
    var go = function () { V.filtroEp = 'tutte'; apri({ tipo: 'podcast', id: pid }); };
    if (foglioAperto) chiudiFoglio().then(go);
    else if ($('#lettore').classList.contains('aperto')) chiudiStrato('lettore').then(go);
    else go();
  },
  tempo: function (el) {
    var id = el.dataset.id || (el.closest('.note') && el.closest('.note').dataset.id), t = +el.dataset.t;
    chiudiFoglio().then(function () { if (id === S.corrente && !altroOra()) { Lettore.vai(t); Lettore.play(); } else ascolta(id, t); });
  },
  togliCoda: function (el) { S.coda = S.coda.filter(function (x) { return x !== el.dataset.id; }); salvaStato(); render(); },
  svuotaCoda: function () { conferma(T('Svuotare la coda?'), T('Svuota'), true).then(function (si) { if (si) { S.coda = []; salvaStato(); render(); } }); },
  mischia: function () {
    for (var i = S.coda.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = S.coda[i]; S.coda[i] = S.coda[j]; S.coda[j] = t; }
    salvaStato(); render();
  },
  scaricaCoda: function () { S.coda.map(puntata).forEach(function (e) { if (e) scarica(e); }); render(); },
  liberaSpazio: function () {
    var l = scaricate().filter(function (e) { return e.ascoltata && e.id !== S.corrente; });
    conferma(T('Eliminare') + ' ' + l.length + ' ' + T('puntate ascoltate?'), T('Elimina'), true).then(function (si) { if (si) { l.forEach(eliminaFile); render(); aggiornaSpazio(); } });
  },
  annullaTutti: function () { Object.keys(S.dl).forEach(function (id) { Scarichi.annulla(id); }); },
  colonne: function (el) { S.imp.colonne = +el.dataset.v; salvaStato(); render(); },
  saltoInd: function (el) { S.imp.indietro = +el.dataset.v; salvaStato(); Lettore.salti(S.imp.indietro, S.imp.avanti); render(); },
  saltoAv: function (el) { S.imp.avanti = +el.dataset.v; salvaStato(); Lettore.salti(S.imp.indietro, S.imp.avanti); render(); },
  scuoti: function () { S.imp.scuoti = S.imp.scuoti === false; salvaStato(); render(); },
  silenzi: function () { S.imp.silenzi = !S.imp.silenzi; salvaStato(); Lettore.silenzi(S.imp.silenzi && !altroOra()); render(); if ($('#lettore').classList.contains('aperto')) renderLettore(); },
  pp: function () {
    if (S.radioOra) { ppRadio(); return; }
    if (S.musicaOra) { ppMusica(); return; }
    if (S.libroOra) { ppLibro(); return; }
    var e = S.corrente && puntata(S.corrente); if (!e) return;
    if (playing) Lettore.pausa();
    else { inPartenza(); Lettore.stato().then(function (st) { if (st && st.id === e.id) Lettore.play(); else prepara(e, true); }); }
  },
  apriLettore: function () { V.lt = 'ascolto'; renderLettore(); $('#lettore').classList.add('aperto'); apriStrato('lettore'); },
  chiudiLettore: function () { chiudiStrato('lettore'); },
  indietroS: function () { Lettore.salta(-S.imp.indietro); },
  avantiS: function () { Lettore.salta(S.imp.avanti); },
  fVel: foglioVel,
  velV: function (el) {
    var e = puntata(S.corrente), v = parseFloat(el.dataset.v), p = S.podcast[e.pid];
    if (impPod(e.pid).vel > 0) { p.imp.vel = v; salvaPodcast(p.id); } else { S.imp.vel = v; salvaStato(); }
    Lettore.velocita(v); foglioVel(); renderLettore();
  },
  velSoloPod: function () {
    var e = puntata(S.corrente), p = S.podcast[e.pid]; p.imp = p.imp || {};
    p.imp.vel = impPod(e.pid).vel > 0 ? 0 : (S.imp.vel || 1);
    salvaPodcast(p.id); Lettore.velocita(velAttuale(e)); foglioVel(); renderLettore();
  },
  fTimer: foglioTimer,
  timerV: function (el) {
    var v = el.dataset.v;
    V.timerCap = false;
    var fc = v === 'ep' && S.libroOra && window.fineCapLibro ? fineCapLibro() : null; // capitolo dentro il file del libro
    if (fc != null) { V.timerEp = false; V.timerFine = 0; V.timerCap = true; Lettore.timer(0, false, fc); }
    else if (v === 'ep') { V.timerEp = true; V.timerFine = 0; Lettore.timer(0, true); }
    else if (v === 'cap') {
      var e = puntata(S.corrente), i = capOra(e), fine = e.cap[i + 1] ? e.cap[i + 1].t : e.dur;
      V.timerEp = false; V.timerFine = 0;
      if (e.cap[i + 1]) { V.timerCap = true; Lettore.timer(0, false, fine); } else { V.timerEp = true; Lettore.timer(0, true); } // ultimo capitolo = fine puntata
    }
    else { V.timerEp = false; V.timerFine = +v ? Date.now() + v * 60000 : 0; Lettore.timer(+v, false); }
    chiudiFoglio(); renderLettore();
    if (+v) toast(T('Pausa tra') + ' ' + v + ' min' + (S.imp.scuoti !== false ? ' · ' + T('scuoti per prolungare') : ''));
    else if (v === 'ep') toast(T('Pausa a fine puntata')); else if (v === 'cap') toast(T('Pausa a fine capitolo'));
  },
  segnalibro: function () {
    var e = puntata(S.corrente); if (!e) return;
    S.segnalibri.push({ eid: e.id, pos: Math.round(e.pos), quando: Date.now() });
    salvaStato(); if (V.lt === 'segnalibri') renderLettore();
    toastAzione(T('Segnalibro a') + ' ' + durata(e.pos), T('Nome'), function () { AZ.segnNome({ dataset: { i: S.segnalibri.length - 1 } }); });
  },
  vaiCoda: function () { chiudiStrato('lettore').then(function () { vaiScheda('coda'); }); }
};
Object.assign(AZ, AZR, AZC, AZM, AZD);

/* ---------- clic, pressione lunga e trascinamento ---------- */
var sopprimi = false, sopprimiFino = 0, clickGestito = 0;
document.addEventListener('click', function (ev) {
  // solo a tempo: il tocco "fantasma" di Android arriva subito dopo il rilascio; i tocchi voluti dopo passano
  if (Date.now() < sopprimiFino) { ev.preventDefault(); ev.stopPropagation(); return; }
  if (clickGestito && Date.now() < clickGestito) { clickGestito = 0; ev.preventDefault(); ev.stopPropagation(); return; }
  if (dopoScorrimento && Date.now() < dopoScorrimento.fino && dopoScorrimento.el.contains(ev.target)) { dopoScorrimento = null; ev.preventDefault(); ev.stopPropagation(); return; }
  clickGestito = 0;
  var tl = ev.target.closest('a.tempo');
  if (tl) { ev.preventDefault(); AZ.tempo(tl); return; }
  var est = ev.target.closest('a[href^="http"]');
  if (est && NATIVO) { ev.preventDefault(); location.href = est.href; return; } // Capacitor la apre nel browser del telefono
  var el = ev.target.closest('[data-a]');
  // cartella aperta: un tocco nel vuoto la chiude, come nei launcher (durante la selezione no)
  if (!el && V.cartella && !V.sel && !foglioAperto && ev.target.closest('#cartella') && !ev.target.closest('[data-k], button, .piede')) { AZ.chiudiCart(); return; }
  if (!el) return;
  if ((V.selEp || V.sel) && toccoInSelezione(ev.target)) { ev.preventDefault(); return; }
  if (V.riordina && el.closest('#griglia') && el.dataset.a !== 'fineRiordina') return;
  if (V.riordinaCart && el.closest('#cartella .pann')) return;
  var f = AZ[el.dataset.a];
  if (f) { ev.preventDefault(); f(el, ev); }
}, true);
document.addEventListener('contextmenu', function (e) { if (!e.target.closest('input,.note,.descr,.lt-tit')) e.preventDefault(); });

var TRASC = {
  libreria: { attiva: function () { return V.riordina; }, lista: function () { return ordineCorr().map(function (o) { return o.t + ':' + o.id; }); },
    sposta: function (da, a) { var l = ordineCorr(), i = l.findIndex(function (o) { return o.t + ':' + o.id === da; }), j = l.findIndex(function (o) { return o.t + ':' + o.id === a; }); l.splice(j, 0, l.splice(i, 1)[0]); },
    ridisegna: function () { var g = $('#griglia'), m = misure(); g.innerHTML = ordineCorr().map(function (o) { return celVoce(o, m); }).join(''); segnaSel(); }, fine: salvaStato,
    ordina: function (keys) { var pos = {}; keys.forEach(function (k, i) { pos[k] = i; }); ordineCorr().sort(function (a, b) { var x = pos[a.t + ':' + a.id], y = pos[b.t + ':' + b.id]; return (x == null ? 1e9 : x) - (y == null ? 1e9 : y); }); } },
  cartella: { attiva: function () { return V.riordinaCart; }, lista: function () { return S.cartelle[V.cartella].pids.map(function (p) { return 'p:' + p; }); },
    sposta: function (da, a) { var l = S.cartelle[V.cartella].pids, i = l.indexOf(da.slice(2)), j = l.indexOf(a.slice(2)); l.splice(j, 0, l.splice(i, 1)[0]); },
    ridisegna: renderCartella, fine: function () { salvaStato(); render(); },
    ordina: function (keys) { var l = keys.filter(function (k) { return k.indexOf('p:') === 0; }).map(function (k) { return k.slice(2); }); if (l.length === S.cartelle[V.cartella].pids.length) S.cartelle[V.cartella].pids = l; } },
  coda: { attiva: function () { return true; }, maniglia: '.maniglia', lista: function () { return S.coda.map(function (e) { return T('e') + ':' + e; }); },
    sposta: function (da, a) { var l = S.coda, i = l.indexOf(da.slice(2)), j = l.indexOf(a.slice(2)); l.splice(j, 0, l.splice(i, 1)[0]); },
    ridisegna: function () { var c = $('[data-trascina="coda"]'); var tmp = document.createElement('div'); tmp.innerHTML = pagCoda(); var n = tmp.querySelector('[data-trascina="coda"]'); if (c && n) c.innerHTML = n.innerHTML; }, fine: salvaStato,
    ordina: function (keys) { var l = keys.map(function (k) { return k.slice(2); }); if (l.length === S.coda.length) S.coda = l; } }
};
var tocco = null, tLungo = null, tap = null;
/* tocco breve in selezione: alterna/sposta la selezione. Restituisce true se l'ha gestito. */
function toccoInSelezione(target) {
  if (V.selEp) {
    var rg = target.closest && target.closest('#vista .riga[data-ek]');
    if (rg) { selezionaPuntata(rg.dataset.ek, false); return true; }
    return false;
  }
  if (!V.sel) return false;
  var c = contSel(), t = c && target.closest && target.closest('[data-k]');
  if (!t || !c.contains(t)) return false;
  var k = t.dataset.k;
  if (V.sel.multi) { if (V.sel.ids[k]) delete V.sel.ids[k]; else V.sel.ids[k] = 1; aggiornaSel(); return true; }
  // selezione singola: toccando lo stesso elemento si toglie, toccandone un altro la selezione passa a quello
  if (V.sel.ids[k]) fineSel(); else { V.sel.ids = {}; V.sel.ids[k] = 1; aggiornaSel(); }
  return true;
}
document.addEventListener('pointerup', function (ev) {
  var tp = tap; tap = null;
  if (!tp || ev.pointerId !== tp.id || (tocco && tocco.via)) return;
  if (Math.hypot(ev.clientX - tp.x, ev.clientY - tp.y) > 10 || Date.now() - tp.t > 400) return;
  if (Date.now() < sopprimiFino) return;
  if (toccoInSelezione(tp.el)) clickGestito = Date.now() + 600; // il "click" che segue (uno solo) va ignorato
}, true);
document.addEventListener('pointerdown', function (ev) {
  if (ev.button > 0) return;
  if (!ev.isPrimary) { clearTimeout(tLungo); tLungo = null; tap = null; if (tocco && !tocco.via) { var su0 = $('.sollevato'); if (su0) su0.classList.remove('sollevato'); tocco = null; sbloccaScorrimento(); } return; }
  tap = { x: ev.clientX, y: ev.clientY, t: Date.now(), id: ev.pointerId, el: ev.target };
  if (tocco && !tocco.via && !tocco.armato) tocco = null; // gesto precedente rimasto a metà
  var el = ev.target.closest('[data-k]');
  var cont = el && el.closest('[data-trascina]');
  var ctx = cont && TRASC[cont.dataset.trascina];
  if (ctx && ctx.attiva() && (!ctx.maniglia || ev.target.closest(ctx.maniglia))) {
    tocco = { el: el, k: el.dataset.k, ctx: ctx, cont: cont, x: ev.clientX, y: ev.clientY, via: false };
    // col dito il browser lega il movimento all'elemento toccato, che sparisce quando la griglia si ridisegna:
    // lo lego alla pagina, che resta
    try { document.documentElement.setPointerCapture(ev.pointerId); } catch (e) {}
    if (ctx.maniglia) ev.preventDefault();
    return;
  }
  // pressione lunga su una puntata: selezione (se già attiva, seleziona l'intervallo fino a lì)
  var rgl = ev.target.closest('#vista .riga[data-ek]');
  if (rgl && !V.selEp && !ev.target.closest('button')) iniziaScorrimentoRiga(rgl, ev);
  if (rgl) {
    var rx = ev.clientX, ry = ev.clientY, rid = rgl.dataset.ek;
    clearTimeout(tLungo);
    var rAnn = function (e2) {
      if (e2.type === 'pointermove' && Math.hypot(e2.clientX - rx, e2.clientY - ry) < 10) return;
      clearTimeout(tLungo); tLungo = null; rTogli();
    };
    var rTogli = function () { document.removeEventListener('pointermove', rAnn); document.removeEventListener('pointerup', rAnn); document.removeEventListener('pointercancel', rAnn); };
    tLungo = setTimeout(function () {
      tLungo = null; rTogli();
      sopprimiFino = Date.now() + 700;
      if (navigator.vibrate) navigator.vibrate(12);
      selezionaPuntata(rid, !!V.selEp);
    }, 450);
    document.addEventListener('pointermove', rAnn); document.addEventListener('pointerup', rAnn); document.addEventListener('pointercancel', rAnn);
    return;
  }
  // pressione lunga su libreria o cartella: seleziona l'elemento e lo solleva; se il dito si muove prima, è uno scorrimento
  var lp = ev.target.closest('[data-k]'), contLp = lp && lp.closest('#griglia, #cartella .pann');
  if (lp && contLp) {
    var x0 = ev.clientX, y0 = ev.clientY, k = lp.dataset.k, dove = contLp.id === 'griglia' ? 'libreria' : 'cartella', pid0 = ev.pointerId;
    clearTimeout(tLungo);
    var annulla = function (e2) {
      if (e2.type === 'pointermove' && Math.hypot(e2.clientX - x0, e2.clientY - y0) < 10) return;
      clearTimeout(tLungo); tLungo = null; togli();
    };
    var togli = function () { document.removeEventListener('pointermove', annulla); document.removeEventListener('pointerup', annulla); document.removeEventListener('pointercancel', annulla); };
    tLungo = setTimeout(function () {
      tLungo = null; togli();
      if (navigator.vibrate) navigator.vibrate(15);
      var cont = contLp, el = lp;
      if (!document.body.contains(el)) return;
      el.classList.add('sollevato');
      tocco = { el: el, k: k, ctx: TRASC[dove], cont: cont, x: x0, y: y0, via: false, armato: true, dove: dove };
      bloccaScorrimento();
      try { document.documentElement.setPointerCapture(pid0); } catch (e) {}
    }, 420);
    document.addEventListener('pointermove', annulla); document.addEventListener('pointerup', annulla); document.addEventListener('pointercancel', annulla);
  }
});
// dopo la pressione lunga il dito sposta l'elemento: la pagina non deve scorrere
document.addEventListener('touchmove', function (e) {
  if (!tocco || !(tocco.armato || tocco.via)) return;
  e.preventDefault();
  var t = e.touches[0]; if (t) muoviA(t.clientX, t.clientY);
}, { passive: false });
document.addEventListener('touchend', function () { if (tocco && (tocco.armato || tocco.via)) fineTocco(); });
/* pizzico a due dita sulla griglia o nella cartella: selezione multipla (come il launcher Xiaomi) */
var pizzico = null;
function distTocchi(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
document.addEventListener('touchstart', function (e) {
  if (e.touches.length !== 2) return;
  var c = e.target.closest && e.target.closest('#griglia, #cartella .pann, #vista .pagina');
  if (!c) return;
  if (tocco && tocco.via) return; // un'icona è già in mano: il secondo dito non conta
  clearTimeout(tLungo); tLungo = null; tocco = null; tap = null; sbloccaScorrimento();
  pizzico = { d0: distTocchi(e.touches), dove: e.target.closest('#cartella') ? 'cartella' : 'libreria' };
}, { passive: true });
document.addEventListener('touchmove', function (e) {
  if (!pizzico || e.touches.length !== 2) return;
  e.preventDefault();
  if (distTocchi(e.touches) < pizzico.d0 * 0.72) {
    var dove = pizzico.dove; pizzico = null;
    if (dove === 'libreria' && (V.pila.length || V.scheda !== 'libreria' || inMusica())) return;
    if (!V.sel || !V.sel.multi) { if (V.sel) fineSel(); entraSel(dove, true); aggiornaSel(); if (navigator.vibrate) navigator.vibrate(12); }
  }
}, { passive: false });
document.addEventListener('touchend', function (e) { if (e.touches.length < 2) pizzico = null; });
document.addEventListener('touchcancel', function () { if (tocco && (tocco.armato || tocco.via)) fineTocco(); });
/* ---------- trascinamento fluido (come nei launcher) ----------
   L'icona sollevata segue il dito; al suo posto resta uno spazio tratteggiato; quando il dito arriva al centro di
   un'altra icona il nodo si sposta e le vicine scivolano al nuovo posto (animazione FLIP); al rilascio l'icona
   atterra nello spazio. Durante il gesto la griglia non si ridisegna: il telefono perderebbe il dito. */
/* scorrimento laterale di una riga puntata */
var riga = null, dopoScorrimento = null;
function iniziaScorrimentoRiga(el, ev) { riga = { el: el, x: ev.clientX, y: ev.clientY, dx: 0, via: false, id: ev.pointerId }; }
function muoviRiga(x, y) {
  if (!riga) return false;
  var dx = x - riga.x, dy = y - riga.y;
  if (!riga.via) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { riga = null; return false; } // è uno scorrimento verticale
    if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy) * 1.5) return false;
    riga.via = true; clearTimeout(tLungo); tLungo = null;
    riga.el.classList.add('scorre');
  }
  riga.dx = dx;
  var lim = Math.max(-140, Math.min(140, dx));
  riga.el.style.transform = 'translateX(' + lim + 'px)';
  riga.el.dataset.verso = dx > 0 ? 'archivia' : 'coda';
  riga.el.dataset.testo = dx > 0 ? T('Archivia') : T('In coda');
  riga.el.classList.toggle('oltre', Math.abs(dx) > 90);
  return true;
}
function fineRiga() {
  if (!riga) return;
  var r = riga; riga = null;
  if (!r.via) return;
  dopoScorrimento = { el: r.el, fino: Date.now() + 500 }; // solo un eventuale click su questa riga
  r.el.style.transition = 'transform .2s'; r.el.style.transform = '';
  setTimeout(function () { r.el.style.transition = ''; r.el.classList.remove('scorre', 'oltre'); }, 220);
  if (Math.abs(r.dx) < 90) return;
  var e = puntata(r.el.dataset.ek); if (!e) return;
  if (r.dx > 0) {
    var era = !!e.archiviata;
    var rimetti = era ? function () { archivia(e, true); } : archiviaLista([e]);
    if (era) archivia(e, false);
    render();
    toastAzione(era ? T('Tolta dall\'archivio') : T('Puntata archiviata'), T('Annulla'), function () { rimetti(); render(); });
  } else { inCoda(e.id, 'fondo'); toast(T('In fondo alla coda')); render(); }
}
document.addEventListener('pointermove', function (ev) { if (riga && ev.pointerId === riga.id && muoviRiga(ev.clientX, ev.clientY)) ev.preventDefault(); }, { passive: false });
document.addEventListener('pointerup', function () { fineRiga(); });
document.addEventListener('pointercancel', function () { if (riga && !riga.via) riga = null; else fineRiga(); });
var fantasma = null, ultimoPunto = null, giroScorri = 0;
var MORBIDO = 'transform .24s cubic-bezier(.2,.8,.2,1)';
function figliTrascinabili(cont) { return [].filter.call(cont.children, function (e) { return e.dataset && e.dataset.k; }); }
function conFlip(cont, muta) {
  var els = figliTrascinabili(cont);
  var prima = els.map(function (e) { return e.getBoundingClientRect(); });   // posizioni visibili (anche a metà animazione)
  muta();
  els.forEach(function (e) { e.style.transition = 'none'; e.style.transform = ''; });
  els.forEach(function (e, i) {
    if (tocco && e === tocco.el) return;
    var a = prima[i], b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
    if (!a.width || !b.width || Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    e.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  });
  cont.getBoundingClientRect(); // applica le posizioni di partenza prima dell'animazione
  els.forEach(function (e) { if (e.style.transform) { e.style.transition = MORBIDO; e.style.transform = ''; } });
}
/* icona sollevata: la pagina non scorre più col dito, neanche se era ancora in movimento quando è stata toccata
   (in quel caso Android ignora preventDefault finché c'è qualcosa da scorrere) */
var bloccato = null;
function bloccaScorrimento() { sbloccaScorrimento(); bloccato = scorritore(); bloccato.classList.add('bloccato'); }
function sbloccaScorrimento() { if (bloccato) bloccato.classList.remove('bloccato'); bloccato = null; }
function scorritore() { return tocco.cont.closest('#cartella') ? $('#cartella .pann') : vista; }
function posFantasma(x, y) { fantasma.style.transform = 'translate3d(' + (x - tocco.dx) + 'px,' + (y - tocco.dy) + 'px,0) scale(1.06)'; }
function cercaBersaglio(x, y) {
  var sotto = document.elementFromPoint(x, y), b = sotto && sotto.closest('[data-k]');
  if (!b || b === tocco.el || b.parentNode !== tocco.el.parentNode) { tocco.ultimo = null; return; }
  if (b === tocco.ultimo) return;                  // già scambiato con questa: si aspetta che il dito esca
  var r = b.getBoundingClientRect(), my = r.height * .2, mx = r.width > r.height * 2 ? -1e4 : r.width * .2; // righe: conta solo l'altezza
  if (x < r.left + mx || x > r.right - mx || y < r.top + my || y > r.bottom - my) return; // solo al centro
  // dopo uno scambio serve un piccolo movimento: con icone di misure diverse la griglia si risistema e
  // l'icona grande finirebbe sotto il dito, scambiando avanti e indietro
  if (Date.now() - (tocco.quando || 0) < 220) return;
  if (tocco.puntoScambio && Math.hypot(x - tocco.puntoScambio.x, y - tocco.puntoScambio.y) < 18) return;
  tocco.ultimo = b; tocco.quando = Date.now(); tocco.puntoScambio = { x: x, y: y };
  tocco.ctx.sposta(tocco.k, b.dataset.k);
  conFlip(tocco.el.parentNode, function () {
    var avanti = tocco.el.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
    b.parentNode.insertBefore(tocco.el, avanti ? b.nextSibling : b);
  });
}
function scorriAiBordi() {
  giroScorri = 0;
  if (!tocco || !tocco.via || !ultimoPunto) return;
  var sc = scorritore(), r = sc.getBoundingClientRect(), zona = 56, v = 0, y = ultimoPunto.y;
  var alto = r.top + (sc === vista && $('#vista .testa') ? $('#vista .testa').offsetHeight : 0);
  if (y < alto + zona) v = -(alto + zona - y) / zona;
  else if (y > r.bottom - zona) v = (y - (r.bottom - zona)) / zona;
  // si scorre solo se il dito resta vicino al bordo per un attimo
  if (v) { tocco.bordoDa = tocco.bordoDa || Date.now(); if (Date.now() - tocco.bordoDa < 280) v = 0; } else tocco.bordoDa = 0;
  if (v) {
    var prima = sc.scrollTop;
    sc.scrollTop += Math.max(-1, Math.min(1, v)) * 16;
    if (sc.scrollTop !== prima) cercaBersaglio(ultimoPunto.x, ultimoPunto.y);
  }
  giroScorri = requestAnimationFrame(scorriAiBordi);
}
document.addEventListener('pointermove', function (ev) {
  if (!tocco) return;
  if (ev.pointerType === 'touch' && (tocco.armato || tocco.via)) { ev.preventDefault(); return; } // lo gestisce touchmove
  if (muoviA(ev.clientX, ev.clientY)) ev.preventDefault();
}, { passive: false });
function muoviA(x, y) {
  if (!tocco) return false;
  if (!tocco.via) {
    if (Math.hypot(x - tocco.x, y - tocco.y) < (tocco.armato ? 4 : 8)) return false;
    tocco.via = true;
    var r = tocco.el.getBoundingClientRect();
    tocco.el.classList.toggle('sollevato', false);
    fantasma = tocco.el.cloneNode(true);
    fantasma.classList.add('fantasma'); fantasma.classList.toggle('sollevato', false);
    fantasma.style.width = r.width + 'px'; fantasma.style.height = r.height + 'px';
    tocco.dx = tocco.x - r.left; tocco.dy = tocco.y - r.top;
    document.body.appendChild(fantasma);
    tocco.el.classList.add('trascinato');
    // più elementi selezionati: si spostano tutti insieme (come nei launcher)
    tocco.gruppo = [];
    if (V.sel && V.sel.multi && V.sel.ids[tocco.k] && Object.keys(V.sel.ids).length > 1) {
      tocco.gruppo = figliTrascinabili(tocco.el.parentNode).filter(function (e) { return e !== tocco.el && V.sel.ids[e.dataset.k]; });
      if (tocco.gruppo.length) {
        conFlip(tocco.el.parentNode, function () { tocco.gruppo.forEach(function (e) { e.style.display = 'none'; }); });
        fantasma.insertAdjacentHTML('beforeend', '<span class="conta">' + (tocco.gruppo.length + 1) + '</span>');
        fantasma.classList.add('pila');
      }
    }
    if (!giroScorri) giroScorri = requestAnimationFrame(scorriAiBordi);
  }
  ultimoPunto = { x: x, y: y };
  posFantasma(x, y);
  cercaBersaglio(x, y);
  return true;
}
function fineTocco() {
  if (!tocco) return;
  var t = tocco;
  tocco = null; ultimoPunto = null; sbloccaScorrimento();
  if (giroScorri) { cancelAnimationFrame(giroScorri); giroScorri = 0; }
  var su = $('.sollevato'); if (su) su.classList.toggle('sollevato', false);
  if (!t.via) {
    if (t.armato) {
      sopprimiFino = Date.now() + 250;
      if (V.sel && V.sel.multi && V.sel.dove === t.dove) { V.sel.ids[t.k] = 1; aggiornaSel(); }
      else { if (!V.sel || V.sel.dove !== t.dove) entraSel(t.dove, false); V.sel.multi = false; V.sel.ids = {}; V.sel.ids[t.k] = 1; aggiornaSel(); }
    }
    return;
  }
  sopprimiFino = Date.now() + 250;
  if (navigator.vibrate) navigator.vibrate(8);
  var genitore = t.el.parentNode;
  if (t.gruppo && t.gruppo.length) {
    conFlip(genitore, function () {
      var dopo = t.el;
      t.gruppo.forEach(function (e) { e.style.display = ''; genitore.insertBefore(e, dopo.nextSibling); dopo = e; });
    });
  }
  if (t.ctx.ordina) t.ctx.ordina(figliTrascinabili(genitore).map(function (e) { return e.dataset.k; }));
  t.ctx.fine();
  // atterraggio nello spazio lasciato libero
  var g = fantasma, el = t.el, r = el.getBoundingClientRect();
  fantasma = null;
  if (!g) { el.classList.toggle('trascinato', false); return; }
  g.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1), box-shadow .2s';
  g.style.transform = 'translate3d(' + r.left + 'px,' + r.top + 'px,0) scale(1)';
  g.style.boxShadow = 'none';
  var fatto = false, chiudi = function () {
    if (fatto) return; fatto = true;
    g.parentNode && g.parentNode.removeChild(g);
    el.classList.toggle('trascinato', false);
    if (V.sel) { aggiornaSel(); renderAzsel(); }
  };
  g.addEventListener('transitionend', chiudi);
  setTimeout(chiudi, 260);
}
document.addEventListener('pointerup', fineTocco);
document.addEventListener('pointercancel', function (ev) { if (ev.pointerType === 'touch' && tocco && (tocco.armato || tocco.via)) return; fineTocco(); });

/* ---------- avvio ---------- */
function aggiornaSpazio() { Scarichi.spazio().then(function (s) { V.liberi = s.liberi || 0; if (V.scheda === 'download' && !V.pila.length) render(); }); }
/* si ridisegna solo se cambia la larghezza (colonne della griglia): la tastiera cambia solo l'altezza, e ridisegnare
   toglierebbe il fuoco al campo di ricerca → la tastiera si chiude → la finestra cambia di nuovo (tastiera che va su e giù) */
var largPrima = window.innerWidth;
window.addEventListener('resize', rimbalzo(function () {
  if (window.innerWidth === largPrima) return;
  largPrima = window.innerWidth;
  var a = document.activeElement; if (a && /INPUT|TEXTAREA/.test(a.tagName)) return;
  if (V.scheda === 'libreria' && !V.pila.length) render();
}, 200));
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'visible') {
    temaDiSistema();
    posizioniNative();
    riprendiDownload(); pulizia(); aggiornaRete().then(scaricaInAttesa);
    if (inMusica() && M.permesso === false) caricaLib(true); // permesso dato dalle impostazioni
    Lettore.stato().then(function (st) { if (window.adottaNativo && adottaNativo(st)) return; if (S.musicaOra) { if (st && st.pronto) { musicaStato(st); aggiornaPlay(); } return; } if (S.libroOra) { if (st && st.pronto) { libroStato(st); aggiornaPlay(); } return; } if (S.radioOra) { if (st && st.pronto) { radioStato(st); aggiornaPlay(); } return; } if (st && st.pronto && st.id === S.corrente) { playing = !!st.playing; var e = puntata(S.corrente); if (e && st.pos) e.pos = st.pos; aggiornaPlay(); } });
    if (Date.now() - (S.imp.ultimoAgg || 0) > 3 * 36e5 && Object.keys(S.podcast).length) aggiornaTuttiUI(true);
  } else {
    var e = S.corrente && puntata(S.corrente); if (e) { if (!altroOra()) Lettore.stato().then(function (st) { if (st && st.id === e.id && st.pos > 0) { e.pos = st.pos; e.posT = Date.now(); } salvaPodcastSubito(e.pid); }); salvaPodcastSubito(e.pid); }
    if (V.scheda === 'libreria' && !V.pila.length) localStorage.setItem('sintonia-scorri', String(vista.scrollTop));
  }
});
// dopo un ripristino dal backup di Android le puntate scaricate e le copertine non ci sono: si tolgono i riferimenti
function controllaFile() {
  var ep = scaricate(), pod = Object.keys(S.podcast).map(function (k) { return S.podcast[k]; }).filter(function (p) { return p.cop; });
  var l = ep.map(function (e) { return e.file; }).concat(pod.map(function (p) { return p.cop; }));
  if (!l.length || !NATIVO) return Promise.resolve();
  return Scarichi.mancanti(l).then(function (m) {
    if (!m.length) return;
    var via = {}; m.forEach(function (f) { via[f] = 1; });
    ep.forEach(function (e) { if (via[e.file]) { e.file = ''; e.fileBytes = 0; salvaPuntata(e); } });
    pod.forEach(function (p) { if (via[p.cop]) { delete p.cop; delete p.copDa; delete p.copV; salvaPodcast(p.id); } });
  }, function () {});
}
/* scorciatoie dalla pressione lunga sull'icona: Riprendi (puntata in corso), Coda, Radio preferita */
var aggiornaScorciatoie = rimbalzo(function () {
  var voci = [], e = S.corrente && puntata(S.corrente), r = radioPreferite()[0];
  if (e) voci.push({ id: 'riprendi', corto: T('Riprendi'), lungo: (T('Riprendi') + ': ' + e.titolo).slice(0, 25) });
  voci.push({ id: 'coda', corto: T('Coda'), lungo: T('Coda') });
  if (r) voci.push({ id: 'radio', corto: S.radio[r].titolo.slice(0, 10), lungo: S.radio[r].titolo.slice(0, 25) });
  var k = JSON.stringify(voci);
  if (k !== aggiornaScorciatoie.ultime) { aggiornaScorciatoie.ultime = k; Sistema.scorciatoie(voci); }
}, 1500);
function gestisciScorciatoia(id) {
  if (id === 'coda') { if (S.imp.sezione && S.imp.sezione !== 'podcast') { S.imp.sezione = 'podcast'; V.sel = null; salvaStato(); } V.pila = []; vaiScheda('coda'); return; }
  if (id === 'radio') { var r = radioPreferite()[0]; if (r) suonaRadio(S.radio[r]); return; }
  if (id === 'riprendi' && S.corrente && puntata(S.corrente)) { if (!(playing && !altroOra())) ascolta(S.corrente); }
}
function gestisciAvviso(a) {
  if (a && a.scorciatoia) { gestisciScorciatoia(a.scorciatoia); return; }
  if (!a || !S.podcast[a.pid]) return;
  var trova = function () { return (S.ep[a.pid] || []).find(function (e) { return e.guid === a.guid || e.url === a.guid; }); };
  var vai = function () {
    var e = trova();
    if (a.azione === 'ascolta' && e) { ascolta(e.id); return; }
    if (V.cartella) chiudiStrato('cartella');
    V.filtroEp = 'tutte'; apri({ tipo: 'podcast', id: a.pid });
  };
  if (trova()) vai(); else aggiorna(a.pid).then(vai, vai);
}
Sistema.onAvviso(gestisciAvviso);
function temaDiSistema() { Sistema.temaSistema().then(function (r) { if (r && r.scuro != null) temaSistemaScuro = r.scuro; applicaTema(); }, function () {}); }
temaDiSistema();
Sistema.testi({ canale: T('Puntate nuove'), descrizione: T('Avvisi quando esce una puntata dei podcast con il campanello acceso'), nuova: T('Puntata nuova'), ascolta: T('Ascolta'), download: T('Download') });
primoAvvio();
/* il servizio di riproduzione salva da sé la posizione ogni pochi secondi, in pausa e alla chiusura:
   se l'app è stata chiusa (o uccisa dal sistema) mentre suonava, la posizione giusta è quella */
function posizioniNative() {
  return Lettore.posizioni().then(function (l) {
    var fatti = {}, cambiati = {};
    l.forEach(function (x) {
      fatti[x.id] = x.t;
      if (x.i != null) { if (window.posizioneLibro) posizioneLibro(x); return; } // audiolibri
      var e = puntata(x.id);
      if (!e || e.ascoltata || !(x.pos >= 0)) return;
      if (e.posT && e.posT > x.t + 1500) return; // l'app ha già una posizione più recente
      if (Math.abs((e.pos || 0) - x.pos) < 1) return;
      e.pos = x.pos; e.posT = x.t; if (x.dur > 0) e.dur = x.dur; cambiati[e.pid] = 1;
    });
    Object.keys(cambiati).forEach(function (pid) { salvaPodcastSubito(pid); });
    if (l.length) Lettore.posizioniLette(fatti);
    if (Object.keys(cambiati).length) { if ($('#lettore').classList.contains('aperto')) aggiornaTempo(); renderMini(); }
  }, function () {});
}
caricaTutto().then(controllaFile).then(posizioniNative).then(function () {
  if (window.inviaOpzMusica) inviaOpzMusica();
  assicuraCopertine();
  if (window.sincronizza) { syncPianifica(); if (S.imp.sync) setTimeout(function () { sincronizza('avvio').catch(function () {}); }, 2500); }
  sincronizzaAvvisi();
  Sistema.leggiAvviso().then(gestisciAvviso);
  pulizia();
  riprendiDownload().then(aggiornaRete).then(function () { if (scaricaInAttesa()) render(); });
  render();
  var sl = +(localStorage.getItem('sintonia-scorri') || 0); if (sl && V.scheda === 'libreria') vista.scrollTop = sl;
  if (erroreNativo) toast(T('Lettore nativo non disponibile') + ': ' + erroreNativo);
  aggiornaSpazio();
  Lettore.salti(S.imp.indietro, S.imp.avanti);
  Lettore.stato().then(function (st) { if (window.adottaNativo) adottaNativo(st); }, function () {}); // partito dall'auto con l'app chiusa
  if (S.musicaOra) Lettore.stato().then(function (st) { if (st && st.pronto) musicaStato(st); aggiornaPlay(); });
  else if (S.libroOra && window.avvioLibro) avvioLibro();
  else if (S.radioOra) Lettore.stato().then(function (st) { if (st && st.pronto) radioStato(st); aggiornaPlay(); });
  else if (S.corrente && puntata(S.corrente)) {
    Lettore.stato().then(function (st) {
      if (st && st.pronto && st.id === S.corrente) { playing = !!st.playing; aggiornaPlay(); }
      else prepara(puntata(S.corrente), false);
    });
  }
  if (Date.now() - (S.imp.ultimoAgg || 0) > 36e5 && Object.keys(S.podcast).length) aggiornaTuttiUI(true);
}, function (e) { vista.innerHTML = '<div class="pagina"><div class="vuoto">' + T('Errore all\'avvio') + ': ' + esc(e && e.message) + '</div></div>'; });
