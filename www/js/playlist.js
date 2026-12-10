/* Playlist dei podcast (dentro la Coda, tasto dedicato), modello Pocket Casts:
   intelligenti = regole (podcast, stato, uscita, durata, solo scaricate, ordine), manuali = elenco di puntate.
   S.plP = { id: { nome, tipo: 'regole'|'manuale', r: {pod:[], stato, giorni, dur, scaricate, ordine}, eps: [eid], creata } }
   S.plOrd = [id]  (ordine dell'elenco) */
'use strict';

var PL_STATO = [['tutte', 'Tutte'], ['da', 'Da ascoltare'], ['iniziate', 'Iniziate'], ['nonIniziate', 'Non iniziate']];
var PL_GIORNI = [[0, 'Sempre'], [1, 'Ultime 24 ore'], [3, 'Ultimi 3 giorni'], [7, 'Ultima settimana'], [14, 'Ultime 2 settimane'], [30, 'Ultimo mese']];
var PL_DUR = [['', 'Qualsiasi'], ['<15', 'Meno di 15 min'], ['<25', 'Meno di 25 min'], ['<45', 'Meno di 45 min'], ['>45', 'Più di 45 min'], ['>60', 'Più di 1 ora']];
function plRegoleBase() { return { pod: [], stato: 'da', giorni: 0, dur: '', scaricate: false, ordine: 'recenti' }; }

function plAssicura() {
  if (S.plP && S.plOrd) return;
  S.plP = {}; S.plOrd = [];
  // due esempi, come in Pocket Casts: si cambiano o si eliminano
  plCrea(T('Brevi'), 'regole', { dur: '<25' });
  plCrea(T('Nuove della settimana'), 'regole', { giorni: 7 });
}
function plCrea(nome, tipo, r) {
  var id = 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), reg = plRegoleBase();
  if (r) for (var k in r) reg[k] = r[k];
  S.plP[id] = { nome: nome, tipo: tipo, r: reg, eps: [], creata: Date.now() };
  S.plOrd.push(id); salvaStato();
  return id;
}
function plTesto(lista, v) { var x = lista.find(function (o) { return o[0] === v; }); return x ? T(x[1]) : String(v); }

/* puntate di una playlist */
function plPuntate(id) {
  var pl = S.plP[id]; if (!pl) return [];
  if (pl.tipo === 'manuale') return pl.eps.map(puntata).filter(Boolean);
  var r = pl.r, l = [], dal = r.giorni ? Date.now() - r.giorni * 864e5 : 0;
  var pods = r.pod && r.pod.length ? r.pod.filter(function (pid) { return S.ep[pid]; }) : Object.keys(S.podcast);
  pods.forEach(function (pid) {
    (S.ep[pid] || []).forEach(function (e) {
      if (e.archiviata) return;
      if (r.stato === 'da' && e.ascoltata || r.stato === 'iniziate' && (e.ascoltata || !(e.pos > 0)) || r.stato === 'nonIniziate' && (e.ascoltata || e.pos > 0)) return;
      if (dal && e.data < dal) return;
      if (r.scaricate && !e.file) return;
      if (r.dur) {
        var m = (e.dur || 0) / 60, n = +r.dur.slice(1);
        if (!e.dur || (r.dur.charAt(0) === '<' ? m >= n : m <= n)) return;
      }
      l.push(e);
    });
  });
  var o = r.ordine;
  l.sort(o === 'vecchie' ? function (a, b) { return a.data - b.data; } : o === 'brevi' ? function (a, b) { return (a.dur || 1e9) - (b.dur || 1e9); } :
    o === 'lunghe' ? function (a, b) { return (b.dur || 0) - (a.dur || 0); } : function (a, b) { return b.data - a.data; });
  return l.slice(0, 300);
}

/* ---------- pagine ---------- */
function pagPlaylist() {
  plAssicura();
  return testa(T('Playlist'), '<button class="tb" data-a="plNuova">' + I('piu', 22, 2.2) + '</button>', true) +
    (S.plOrd.length ? S.plOrd.map(function (id) {
      var pl = S.plP[id], l = plPuntate(id), dur = l.reduce(function (s, e) { return s + Math.max(0, (e.dur || 0) - (e.pos || 0)); }, 0);
      return '<div class="riga" data-a="plApri" data-id="' + id + '"><span class="pl-ic">' + I(pl.tipo === 'manuale' ? 'coda' : 'filtro', 22) + '</span><div class="t"><b>' + esc(pl.nome) + '</b><span>' +
        l.length + ' ' + (l.length === 1 ? T('puntata') : T('puntate')) + (dur ? ' · ' + durataBreve(dur) : '') + '</span></div>' + I('freccia', 18, 2.2) + '</div>';
    }).join('') : '<div class="vuoto">' + I('coda', 44, 1.4) + '<span>' + T('Nessuna playlist') + '</span></div>');
}
function pagUnaPlaylist(id) {
  var pl = S.plP[id]; if (!pl) return testa('', '', true);
  var l = plPuntate(id), man = pl.tipo === 'manuale';
  return testa(pl.nome, '<button class="tb" data-a="plMenu" data-id="' + id + '">' + I('altro', 22) + '</button>', true) +
    (man ? '' : '<div class="chips pl-regole">' + plRiassunto(pl.r).map(function (t) { return '<button class="chip" data-a="plRegole" data-id="' + id + '">' + esc(t) + '</button>'; }).join('') + '</div>') +
    '<div class="due"><button class="btn" data-a="plRiproduci" data-id="' + id + '"' + (l.length ? '' : ' disabled') + '>' + I('play', 18) + ' ' + T('Riproduci') + '</button>' +
    '<button class="btn l" data-a="plInCoda" data-id="' + id + '"' + (l.length ? '' : ' disabled') + '>' + I('coda', 18) + ' ' + T('Metti in coda') + '</button></div>' +
    (l.length ? l.map(function (e) {
      if (!man) return rigaEp(e, true);
      return rigaEp(e, true).replace(/<\/div>$/, '') + '<button class="ib" data-a="plTogli" data-id="' + id + '" data-e="' + e.id + '">' + I('x', 18) + '</button></div>';
    }).join('') : '<div class="vuoto">' + I('coda', 44, 1.4) + '<span>' + T('Nessuna puntata') + '</span></div>');
}
function plRiassunto(r) {
  var t = [];
  t.push(r.pod && r.pod.length ? r.pod.length + ' podcast' : T('Tutti i podcast'));
  if (r.stato !== 'tutte') t.push(plTesto(PL_STATO, r.stato));
  if (r.giorni) t.push(plTesto(PL_GIORNI, r.giorni));
  if (r.dur) t.push(plTesto(PL_DUR, r.dur));
  if (r.scaricate) t.push(T('Scaricate'));
  t.push(nomeOrdine(r.ordine));
  return t;
}
function pagRegolePl(id) {
  var pl = S.plP[id]; if (!pl) return testa('', '', true);
  var r = pl.r;
  function riga(k, titolo, valore) { return '<button class="voce" data-a="plScelta" data-id="' + id + '" data-k="' + k + '"><span class="t">' + titolo + '</span><span class="v">' + esc(valore) + '</span>' + I('giu', 16, 2.2) + '</button>'; }
  return testa(T('Regole'), '', true) +
    '<div class="lista">' +
    '<button class="voce" data-a="plPodcast" data-id="' + id + '"><span class="t">' + T('Podcast') + '</span><span class="v">' + (r.pod.length ? r.pod.length : T('Tutti')) + '</span>' + I('freccia', 16, 2.2) + '</button>' +
    riga('stato', T('Puntate'), plTesto(PL_STATO, r.stato)) +
    riga('giorni', T('Uscite'), plTesto(PL_GIORNI, r.giorni)) +
    riga('dur', T('Durata'), plTesto(PL_DUR, r.dur)) +
    '<button class="voce" data-a="plScaricate" data-id="' + id + '"><span class="t">' + T('Solo scaricate') + '</span><span class="int' + (r.scaricate ? ' on' : '') + '"></span></button>' +
    riga('ordine', T('Ordine'), nomeOrdine(r.ordine)) + '</div>' +
    '<h3 class="sez">' + plPuntate(id).length + ' ' + T('puntate') + '</h3>';
}
function pagPodcastPl(id) {
  var pl = S.plP[id]; if (!pl) return testa('', '', true);
  var tutti = !pl.r.pod.length;
  return testa(T('Podcast'), '<button class="chip" data-a="plPodTutti" data-id="' + id + '">' + (tutti ? T('Nessuno') : T('Tutti')) + '</button>', true) +
    ordinePodcast().map(function (pid) {
      var p = S.podcast[pid], on = tutti || pl.r.pod.indexOf(pid) >= 0;
      return '<div class="riga" data-a="plPodV" data-id="' + id + '" data-p="' + pid + '"><div class="c">' + cop(p) + '</div><div class="t"><b>' + esc(p.titolo) + '</b></div><span class="spunta-q' + (on ? ' on' : '') + '">' + I('spunta', 16, 3) + '</span></div>';
    }).join('');
}
function ordinePodcast() { // come nella libreria, cartelle comprese
  var l = [];
  S.ordine.forEach(function (o) { if (o.t === 'p') l.push(o.id); else if (S.cartelle[o.id]) l = l.concat(S.cartelle[o.id].pids); });
  Object.keys(S.podcast).forEach(function (pid) { if (l.indexOf(pid) < 0) l.push(pid); });
  return l.filter(function (pid) { return S.podcast[pid]; });
}

/* ---------- azioni ---------- */
var AZP = {
  playlist: function () { apri({ tipo: 'playlist' }); },
  plApri: function (el) { apri({ tipo: 'pl', id: el.dataset.id }); },
  plNuova: function () {
    apriFoglio('<h2>' + T('Nuova playlist') + '</h2><div class="menu-v">' +
      '<button data-a="plNuovaV" data-v="regole">' + I('filtro', 22) + T('Intelligente') + '</button>' +
      '<button data-a="plNuovaV" data-v="manuale">' + I('coda', 22) + T('Manuale') + '</button></div>');
  },
  plNuovaV: function (el) {
    var tipo = el.dataset.v, ep = V.plPerEp;
    chiudiFoglio().then(function () { return chiediTesto(T('Nome della playlist'), '', T('Crea')); }).then(function (nome) {
      if (!nome || !nome.trim()) return;
      plAssicura();
      var id = plCrea(nome.trim().slice(0, 60), tipo);
      if (ep && tipo === 'manuale') { S.plP[id].eps.push(ep); V.plPerEp = null; salvaStato(); toast(T('Aggiunta a') + ' ' + nome.trim()); render(); return; }
      apri({ tipo: tipo === 'regole' ? 'plRegole' : 'pl', id: id });
    });
  },
  plMenu: function (el) {
    var id = el.dataset.id, pl = S.plP[id];
    apriFoglio('<h2>' + esc(pl.nome) + '</h2><div class="menu-v">' +
      (pl.tipo === 'regole' ? '<button data-a="plRegole" data-id="' + id + '" data-chiudi="1">' + I('filtro', 22) + T('Regole') + '</button>' : '') +
      '<button data-a="plRinomina" data-id="' + id + '">' + I('matita', 22) + T('Rinomina') + '</button>' +
      '<button class="rosso" data-a="plElimina" data-id="' + id + '">' + I('cestino', 22) + T('Elimina') + '</button></div>');
  },
  plRegole: function (el) { var id = el.dataset.id, go = function () { apri({ tipo: 'plRegole', id: id }); }; if (el.dataset.chiudi) chiudiFoglio().then(go); else go(); },
  plRinomina: function (el) {
    var id = el.dataset.id;
    chiudiFoglio().then(function () { return chiediTesto(T('Rinomina'), S.plP[id].nome, T('Salva')); }).then(function (n) {
      if (n && n.trim()) { S.plP[id].nome = n.trim().slice(0, 60); salvaStato(); render(); }
    });
  },
  plElimina: function (el) {
    var id = el.dataset.id;
    chiudiFoglio().then(function () { return conferma(T('Eliminare la playlist?'), T('Elimina'), true); }).then(function (si) {
      if (!si) return;
      delete S.plP[id]; S.plOrd = S.plOrd.filter(function (x) { return x !== id; }); salvaStato();
      V.pila.pop(); render();
    });
  },
  plScelta: function (el) {
    var id = el.dataset.id, k = el.dataset.k, r = S.plP[id].r;
    var lista = k === 'stato' ? PL_STATO : k === 'giorni' ? PL_GIORNI : k === 'dur' ? PL_DUR : ORDINI.map(function (o) { return [o[0], o[1]]; });
    apriFoglio('<div class="menu-v">' + lista.map(function (o) {
      return '<button data-a="plSceltaV" data-id="' + id + '" data-k="' + k + '" data-v="' + esc(JSON.stringify(o[0])) + '">' + (k === 'ordine' ? o[1] : T(o[1])) + (r[k] === o[0] ? '<span class="dx">' + I('spunta', 20, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
  },
  plSceltaV: function (el) { S.plP[el.dataset.id].r[el.dataset.k] = JSON.parse(el.dataset.v); salvaStato(); chiudiFoglio().then(render); },
  plScaricate: function (el) { var r = S.plP[el.dataset.id].r; r.scaricate = !r.scaricate; salvaStato(); render(); },
  plPodcast: function (el) { apri({ tipo: 'plPod', id: el.dataset.id }); },
  plPodV: function (el) {
    var r = S.plP[el.dataset.id].r, pid = el.dataset.p;
    if (!r.pod.length) r.pod = ordinePodcast(); // da "tutti" si parte con tutti spuntati
    var i = r.pod.indexOf(pid);
    if (i >= 0) r.pod.splice(i, 1); else r.pod.push(pid);
    if (r.pod.length === Object.keys(S.podcast).length) r.pod = [];
    salvaStato(); render();
  },
  plPodTutti: function (el) {
    var r = S.plP[el.dataset.id].r;
    r.pod = r.pod.length ? [] : [ordinePodcast()[0]].filter(Boolean); // "Nessuno" lascia il primo: una playlist senza podcast non serve
    salvaStato(); render();
  },
  plRiproduci: function (el) {
    var l = plPuntate(el.dataset.id).map(function (e) { return e.id; });
    if (!l.length) return;
    S.coda = l.slice(1).concat(S.coda.filter(function (x) { return l.indexOf(x) < 0; }));
    ascolta(l[0]); salvaStato(); render();
  },
  plInCoda: function (el) {
    var n = 0;
    plPuntate(el.dataset.id).forEach(function (e) { if (S.coda.indexOf(e.id) < 0 && e.id !== S.corrente) { S.coda.push(e.id); n++; } });
    salvaStato(); render(); toast(n + ' ' + (n === 1 ? T('puntata aggiunta alla coda') : T('puntate aggiunte alla coda')));
  },
  plTogli: function (el) { var pl = S.plP[el.dataset.id]; pl.eps = pl.eps.filter(function (x) { return x !== el.dataset.e; }); salvaStato(); render(); },
  /* dal foglio della puntata: playlist manuali con la spunta */
  plDaEp: function (el) {
    var eid = el.dataset.id; plAssicura();
    var man = S.plOrd.filter(function (id) { return S.plP[id].tipo === 'manuale'; });
    apriFoglio('<h2>' + T('Aggiungi a playlist') + '</h2><div class="menu-v">' + man.map(function (id) {
      var dentro = S.plP[id].eps.indexOf(eid) >= 0;
      return '<button data-a="plDaEpV" data-id="' + id + '" data-e="' + eid + '">' + I('coda', 22) + esc(S.plP[id].nome) + (dentro ? '<span class="dx">' + I('spunta', 20, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '<button data-a="plNuovaManEp" data-e="' + eid + '">' + I('piu', 22, 2.2) + T('Nuova playlist') + '</button></div>');
  },
  plDaEpV: function (el) {
    var pl = S.plP[el.dataset.id], e = el.dataset.e, i = pl.eps.indexOf(e);
    if (i >= 0) pl.eps.splice(i, 1); else pl.eps.push(e);
    salvaStato(); chiudiFoglio().then(function () { render(); toast((i >= 0 ? T('Tolta da') : T('Aggiunta a')) + ' ' + pl.nome); });
  },
  plNuovaManEp: function (el) { V.plPerEp = el.dataset.e; AZP.plNuovaV({ dataset: { v: 'manuale' } }); }
};
Object.assign(AZ, AZP);
