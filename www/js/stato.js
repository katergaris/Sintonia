/* Modello dei dati: podcast, puntate, cartelle, ordine, coda, impostazioni. Tutto in IndexedDB sul telefono. */
'use strict';

var S = {
  podcast: {},          // pid -> {id, url, titolo, autore, descr, img, sito, aggiunto, aggiornato, imp:{auto,tieni,cancella,vel,inizio,fine}}
  ep: {},               // pid -> [puntata]
  ordine: [],           // [{t:'p'|'c', id, dim}]  dim podcast: '1','21','2'  cartella: 'piccola','media','grande','larga'
  cartelle: {},         // cid -> {nome, pids:[]}
  coda: [],             // [eid]
  corrente: null,       // eid
  segnalibri: [],       // [{eid, pos, quando, nome}]
  imp: { colonne: 3, indietro: 15, avanti: 30, silenzi: false, vel: 1, sezione: 'podcast', fineCoda: 'intelligente', badge: 'pallino', oreControllo: 1,
         // download: valori generali, ogni podcast può cambiarli
         autoDl: false, soloWifi: true, tieni: 0, dopoAscolto: 24, nonAscoltate: 0, limiteGB: 0 },
  radio: {},            // rid -> {id, uuid, titolo, url, img, genere, paese, bit, hls}  (preferite, recenti, in ascolto)
  ordineR: [],          // come ordine, per la griglia delle radio
  recentiR: [], brani: [], radioOra: null,
  playlist: {},         // plid -> {nome, k:[artista|titolo], creata}  (sezione Musica)
  musicaFix: {},        // chiave originale del brano (artista|titolo|album) -> {titolo, artista, album, anno, n, auto|manuale}
  musicaAlb: {},        // chiave originale dell'album -> {cop: indirizzo della copertina scelta, copV, mb}
  musicaVer: {},        // chiave originale dell'album -> {q: quando, e: 'ok'|'auto'|'dubbio'|'nessuno'|'errore'|'manuale'}
  musicaProp: {},       // chiave originale dell'album -> proposta da controllare
  ordineM: [],          // griglia dei Preferiti della Musica: [{t:'p'|'c', id, dim}]
  prefM: {},            // id -> {t:'album'|'artista'|'genere'|'playlist'|'cartella', k: chiave stabile, nome}
  musicaOra: null,      // {ids:[mNNN], i, pos, casuale, ripeti:'no'|'tutti'|'uno', da, att:{brano in ascolto}}
  stat: null,           // statistiche d'ascolto (statistiche.js)
  plP: null, plOrd: null, // playlist dei podcast (playlist.js)
  libri: {},            // audiolibri (libri.js): id b… -> libro
  cartLibri: [],        // cartelle degli audiolibri: [{uri, nome, modo: 'uno'|'cartelle'|'autori', err}]
  libroOra: null,       // libro caricato nel lettore
  abitudini: null,      // riproduzione intelligente (intelligente.js)
  absSrv: null,         // server Audiobookshelf (abs.js); non va nella copia completa né in Drive
  dl: {}                // eid -> {letti, totale}  (solo in memoria)
};
var idx = {};           // eid -> puntata

// null = usa il valore generale. dopoAscolto: ore dopo l'ascolto (0 subito, -1 mai)
var IMP_POD = { auto: null, tieni: null, dopoAscolto: null, vel: 0, inizio: 0, fine: 0, ordine: null };
var GENERALE = { auto: 'autoDl', tieni: 'tieni', dopoAscolto: 'dopoAscolto' };

function impPod(pid) {
  var p = S.podcast[pid], o = {}, pi = (p && p.imp) || {};
  if (pi.cancella === true && pi.dopoAscolto == null) pi.dopoAscolto = 0; // impostazione della 0.1
  for (var k in IMP_POD) o[k] = pi[k] != null ? pi[k] : GENERALE[k] ? S.imp[GENERALE[k]] : IMP_POD[k];
  return o;
}
function rifaiIndice() {
  idx = {};
  Object.keys(S.ep).forEach(function (pid) { S.ep[pid].forEach(function (e) { idx[e.id] = e; }); });
}
function puntata(eid) { return idx[eid]; }

/* ---------- ordine delle puntate (per podcast) ----------
   null = automatico: dalla prima per i podcast "serial" (come Apple Podcasts), altrimenti dalla più recente */
function ordineDi(pid) {
  var p = S.podcast[pid], o = p && p.imp && p.imp.ordine;
  return o || (p && p.tipo === 'serial' ? 'vecchie' : 'recenti');
}
function puntateOrdinate(pid, ordine) {
  var l = (S.ep[pid] || []).slice(), o = ordine || ordineDi(pid);
  var cron = function (a, b) { return (a.stagione || 0) - (b.stagione || 0) || (a.numero && b.numero ? a.numero - b.numero : 0) || a.data - b.data; };
  if (o === 'vecchie') l.sort(cron);
  else if (o === 'brevi') l.sort(function (a, b) { return (a.dur || 1e9) - (b.dur || 1e9) || b.data - a.data; });
  else if (o === 'lunghe') l.sort(function (a, b) { return (b.dur || 0) - (a.dur || 0) || b.data - a.data; });
  else l.sort(function (a, b) { return b.data - a.data || cron(b, a); });
  return l;
}
/* puntata successiva dello stesso podcast, nell'ordine scelto (per "a fine coda: continua col podcast") */
function prossimaDelPodcast(e) {
  var l = puntateOrdinate(e.pid), i = l.indexOf(e);
  for (var j = i + 1; j < l.length; j++) if (!l[j].ascoltata && l[j].id !== e.id) return l[j];
  return null;
}

/* ---------- copertine: miniatura salvata sul telefono (niente più immagini enormi riscaricate) ---------- */
var srcLocali = {};
function urlCop(p) {
  if (!p) return '';
  if (p.cop && NATIVO && window.Capacitor && Capacitor.convertFileSrc) {
    var k = p.cop + '|' + (p.copV || 0);
    return srcLocali[k] || (srcLocali[k] = Capacitor.convertFileSrc(p.cop) + '?v=' + (p.copV || 0));
  }
  return p.img || '';
}
var copInCorso = {};
function assicuraCopertina(pid) {
  var p = S.podcast[pid];
  if (!p || !p.img || copInCorso[pid] || (p.cop && p.copDa === p.img)) return;
  copInCorso[pid] = 1;
  Scarichi.copertina(pid, p.img, p.cop && p.copDa !== p.img).then(function (r) {
    delete copInCorso[pid];
    if (!r || !r.file || !S.podcast[pid]) return;
    p.cop = r.file; p.copDa = p.img; p.copV = Date.now();
    salvaPodcast(pid);
    var src = urlCop(p);
    document.querySelectorAll('img[data-pid="' + pid + '"]').forEach(function (im) { im.src = src; im.className = ''; });
  }, function () { delete copInCorso[pid]; });
}
function assicuraCopertine() { Object.keys(S.podcast).forEach(assicuraCopertina); }

/* ---------- salvataggio ---------- */
var salvaStato = rimbalzo(function () {
  if (window.aggiornaScorciatoie) aggiornaScorciatoie();
  if (window.scriviAuto) scriviAuto();
  DB.scrivi('stato', { ordine: S.ordine, cartelle: S.cartelle, coda: S.coda, corrente: S.corrente, segnalibri: S.segnalibri, imp: S.imp,
    radio: S.radio, ordineR: S.ordineR, recentiR: S.recentiR, brani: S.brani, radioOra: S.radioOra, playlist: S.playlist, ordineM: S.ordineM, prefM: S.prefM, musicaOra: S.musicaOra, musicaFix: S.musicaFix, musicaAlb: S.musicaAlb, musicaVer: S.musicaVer, musicaProp: S.musicaProp, stat: S.stat, plP: S.plP, plOrd: S.plOrd, libri: S.libri, cartLibri: S.cartLibri, libroOra: S.libroOra, absSrv: S.absSrv, abitudini: S.abitudini });
}, 300);
var daSalvare = {};
var salvaPodcastOra = rimbalzo(function () {
  DB.scrivi('podcast', S.podcast);
  Object.keys(daSalvare).forEach(function (pid) { if (S.ep[pid]) DB.scrivi('ep:' + pid, S.ep[pid]); });
  daSalvare = {};
}, 400);
function salvaPodcast(pid) { if (pid) daSalvare[pid] = 1; salvaPodcastOra(); }
/* subito, senza attesa: quando l'app va in secondo piano i timer possono non partire più */
function salvaPodcastSubito(pid) {
  if (pid) daSalvare[pid] = 1;
  Object.keys(daSalvare).forEach(function (k) { if (S.ep[k]) DB.scrivi('ep:' + k, S.ep[k]); });
  daSalvare = {};
}
function salvaPuntata(e) { salvaPodcast(e.pid); }

function caricaTutto() {
  return Promise.all([DB.leggi('stato'), DB.leggi('podcast')]).then(function (r) {
    var st = r[0] || {};
    ['ordine', 'cartelle', 'coda', 'corrente', 'segnalibri', 'radio', 'ordineR', 'recentiR', 'brani', 'radioOra', 'playlist', 'ordineM', 'prefM', 'musicaOra', 'musicaFix', 'musicaAlb', 'musicaVer', 'musicaProp', 'stat', 'plP', 'plOrd', 'libri', 'cartLibri', 'libroOra', 'absSrv', 'abitudini'].forEach(function (k) { if (st[k] != null) S[k] = st[k]; });
    if (st.imp) for (var k in st.imp) S.imp[k] = st.imp[k];
    // 2026-12-11: a fine coda si continua (riproduzione intelligente); chi aveva "Fermati" passa una volta sola
    if (!S.imp.fineCoda2) { if (S.imp.fineCoda === 'ferma') S.imp.fineCoda = 'intelligente'; S.imp.fineCoda2 = 1; }
    S.podcast = r[1] || {};
    return Promise.all(Object.keys(S.podcast).map(function (pid) {
      return DB.leggi('ep:' + pid).then(function (l) { S.ep[pid] = l || []; });
    }));
  }).then(function () {
    rifaiIndice();
    // pulizia: niente riferimenti a podcast o puntate spariti
    S.ordine = S.ordine.filter(function (o) { return o.t === 'c' ? S.cartelle[o.id] : S.podcast[o.id]; });
    Object.keys(S.cartelle).forEach(function (c) { S.cartelle[c].pids = S.cartelle[c].pids.filter(function (p) { return S.podcast[p] || S.radio[p]; }); });
    S.ordineR = S.ordineR.filter(function (o) { return o.t === 'c' ? S.cartelle[o.id] : S.radio[o.id]; });
    S.ordineM = (S.ordineM || []).filter(function (o) { return o.t === 'c' ? S.cartelle[o.id] : S.prefM[o.id]; });
    if (S.radioOra && !S.radio[S.radioOra]) S.radioOra = null;
    S.coda = S.coda.filter(function (e) { return idx[e]; });
    if (!S.imp.sistemaNuove1) {
      Object.keys(S.ep).forEach(function (pid) {
        var p = S.podcast[pid], cambiato = false;
        S.ep[pid].forEach(function (e) { if (e.nuova && p && e.data < (p.aggiunto || 0)) { e.nuova = false; cambiato = true; } });
        if (cambiato) salvaPodcast(pid);
      });
      S.imp.sistemaNuove1 = true; salvaStato();
    }
    if (S.corrente && !idx[S.corrente]) S.corrente = null;
  });
}

/* ---------- iscrizioni ---------- */
function unisciPuntate(pid, nuove, primaVolta) {
  var vecchie = {}, p = S.podcast[pid];
  (S.ep[pid] || []).forEach(function (e) { vecchie[e.guid] = e; });
  var aggiunte = [];
  var lista = nuove.map(function (n, i) {
    var v = vecchie[n.guid];
    var e = v || { id: 'e' + hash(pid + '|' + n.guid), pid: pid, guid: n.guid, pos: 0, ascoltata: false, nuova: false, archiviata: false, file: '', fileBytes: 0 };
    ['titolo', 'data', 'url', 'tipo', 'bytes', 'img', 'note', 'capitoli', 'stagione', 'stagioneNome', 'numero', 'persone', 'trascr'].forEach(function (k) { e[k] = n[k]; });
    if (n.dur || !e.dur) e.dur = n.dur;
    if (!v) {
      // come Pocket Casts: all'iscrizione nessuna puntata è nuova; dopo, solo quelle uscite dopo l'iscrizione
      if (!primaVolta && n.data >= (p.aggiunto || 0)) e.nuova = true;
      if (!primaVolta) aggiunte.push(e);
    }
    return e;
  });
  // le puntate sparite dal feed ma scaricate o iniziate restano
  Object.keys(vecchie).forEach(function (g) {
    var v = vecchie[g];
    if (!lista.some(function (e) { return e.guid === g; }) && (v.file || v.pos)) lista.push(v);
  });
  S.ep[pid] = lista;
  lista.forEach(function (e) { idx[e.id] = e; });
  return aggiunte;
}

function iscrivi(url, info) {
  var pid = 'p' + hash(url);
  if (S.podcast[pid]) return Promise.resolve(pid);
  return leggiFeed(url).then(function (f) {
    S.podcast[pid] = {
      id: pid, url: url, titolo: f.pod.titolo, autore: f.pod.autore, descr: f.pod.descr,
      img: f.pod.img || (info && info.img) || '', sito: f.pod.sito, tipo: f.pod.tipo, aggiunto: Date.now(), aggiornato: Date.now(), imp: {},
      sostieni: f.pod.sostieni, persone: f.pod.persone
    };
    unisciPuntate(pid, f.ep, true);
    S.ordine.push({ t: 'p', id: pid, dim: '1' });
    salvaPodcast(pid); salvaStato();
    assicuraCopertina(pid);
    return pid;
  });
}

function aggiorna(pid) {
  var p = S.podcast[pid];
  if (!p) return Promise.resolve([]);
  return leggiFeed(p.url).then(function (f) {
    if (f.pod.img) p.img = f.pod.img;
    p.titolo = f.pod.titolo || p.titolo;
    p.autore = f.pod.autore || p.autore;
    p.descr = f.pod.descr || p.descr;
    if (f.pod.nuovoUrl) p.url = f.pod.nuovoUrl;
    p.tipo = f.pod.tipo || p.tipo || '';
    p.sostieni = f.pod.sostieni; p.persone = f.pod.persone;
    var nuove = unisciPuntate(pid, f.ep, false);
    p.aggiornato = Date.now();
    salvaPodcast(pid);
    assicuraCopertina(pid);
    if (p.imp && p.imp.avvisi) sincronizzaAvvisi();
    applicaRegole(pid, nuove);
    return nuove;
  });
}

function aggiornaTutti(avanzamento) {
  var pids = Object.keys(S.podcast), i = 0, fatti = 0, nuove = 0, errori = 0;
  return new Promise(function (ok) {
    if (!pids.length) return ok({ nuove: 0, errori: 0 });
    function prossimo() {
      if (i >= pids.length) return;
      var pid = pids[i++];
      aggiorna(pid).then(function (n) { nuove += n.length; }, function () { errori++; }).then(function () {
        fatti++;
        if (avanzamento) avanzamento(fatti, pids.length);
        if (fatti === pids.length) ok({ nuove: nuove, errori: errori }); else prossimo();
      });
    }
    for (var k = 0; k < 4; k++) prossimo();
  });
}

function disiscrivi(pid) {
  if (S.podcast[pid] && S.podcast[pid].cop) Scarichi.elimina(S.podcast[pid].cop);
  (S.ep[pid] || []).forEach(function (e) {
    if (e.file) Scarichi.elimina(e.file);
    if (S.dl[e.id]) Scarichi.annulla(e.id);
    delete idx[e.id];
  });
  S.coda = S.coda.filter(function (eid) { return idx[eid]; });
  if (S.corrente && !idx[S.corrente]) S.corrente = null;
  S.ordine = S.ordine.filter(function (o) { return !(o.t === 'p' && o.id === pid); });
  Object.keys(S.cartelle).forEach(function (c) { S.cartelle[c].pids = S.cartelle[c].pids.filter(function (x) { return x !== pid; }); });
  delete S.podcast[pid]; delete S.ep[pid];
  DB.togli('ep:' + pid);
  salvaPodcast(); salvaStato();
}

/* ---------- cartelle e ordine ----------
   ogni sezione ha la sua griglia: S.ordine (podcast) e S.ordineR (radio); le cartelle stanno insieme in S.cartelle */
function ordineCorr() { return S.imp.sezione === 'radio' ? S.ordineR : S.imp.sezione === 'musica' ? S.ordineM : S.ordine; }
function ordineCon(t, id) { // la griglia a cui appartiene un elemento
  if (t === 'c') return S.ordineR.some(function (o) { return o.t === 'c' && o.id === id; }) ? S.ordineR : S.ordineM.some(function (o) { return o.t === 'c' && o.id === id; }) ? S.ordineM : S.ordine;
  return S.radio[id] ? S.ordineR : S.prefM[id] ? S.ordineM : S.ordine;
}
function cartellaDi(pid) {
  for (var c in S.cartelle) if (S.cartelle[c].pids.indexOf(pid) >= 0) return c;
  return null;
}
function creaCartella(nome, pids) {
  var cid = 'c' + hash(nome + Date.now());
  pids = pids || [];
  var ord = pids.length ? ordineCon('p', pids[0]) : ordineCorr(), pos = ord.length;
  pids.forEach(function (pid) {
    var i = ord.findIndex(function (o) { return o.t === 'p' && o.id === pid; });
    if (i >= 0 && i < pos) pos = i;
  });
  S.cartelle[cid] = { nome: nome, pids: [] };
  ord.splice(pos, 0, { t: 'c', id: cid, dim: 'media' });
  pids.forEach(function (pid) { spostaIn(pid, cid); });
  salvaStato();
  return cid;
}
function spostaIn(pid, cid) {
  var da = cartellaDi(pid);
  if (da === cid && cid) return;
  if (da) S.cartelle[da].pids = S.cartelle[da].pids.filter(function (x) { return x !== pid; });
  var ord = ordineCon('p', pid), i = ord.findIndex(function (o) { return o.t === 'p' && o.id === pid; });
  var voce = i >= 0 ? ord.splice(i, 1)[0] : { t: 'p', id: pid, dim: '1' };
  if (cid) S.cartelle[cid].pids.push(pid);
  else {
    // fuori dalla cartella: va subito dopo la cartella da cui esce
    var j = ord.findIndex(function (o) { return o.t === 'c' && o.id === da; });
    ord.splice(j >= 0 ? j + 1 : ord.length, 0, voce);
  }
  salvaStato();
}
function eliminaCartella(cid) {
  var c = S.cartelle[cid];
  if (!c) return;
  var ord = ordineCon('c', cid), j = ord.findIndex(function (o) { return o.t === 'c' && o.id === cid; });
  var voci = c.pids.map(function (pid) { return { t: 'p', id: pid, dim: '1' }; });
  ord.splice.apply(ord, [j, 1].concat(voci));
  delete S.cartelle[cid];
  salvaStato();
}
function voce(t, id) { return ordineCon(t, id).find(function (o) { return o.t === t && o.id === id; }); }

/* ---------- puntate ---------- */
var GIORNI_NUOVA = 14; // come le "Nuove uscite" di Pocket Casts: dopo due settimane una puntata non è più nuova
function eNuova(e) { return e.nuova && !e.ascoltata && !e.archiviata && Date.now() - (e.data || 0) < GIORNI_NUOVA * 864e5; }
function nuoveDi(pid) { return (S.ep[pid] || []).filter(eNuova).length; }
function segnaAscoltata(e, si) {
  e.ascoltata = si; e.nuova = false; e.ascoltataIl = si ? Date.now() : 0;
  if (si) { e.pos = 0; S.coda = S.coda.filter(function (x) { return x !== e.id; }); salvaStato(); }
  salvaPuntata(e);
}
/* archiviare (come Pocket Casts): fuori dall'elenco, da Novità e dalla coda; il file scaricato si elimina */
function archivia(e, si) {
  e.archiviata = !!si;
  if (si) {
    e.nuova = false;
    S.coda = S.coda.filter(function (x) { return x !== e.id; });
    if (S.dl[e.id]) Scarichi.annulla(e.id);
    e.archiviataIl = Date.now();
    // il file si elimina dopo un attimo: così "Annulla" lo ritrova
    if (e.file) setTimeout(function () { if (e.archiviata && e.file && e.id !== S.corrente) { eliminaFile(e); } }, 6000);
    salvaStato();
  }
  salvaPuntata(e);
}
/* archivia più puntate e restituisce la funzione che rimette tutto com'era (coda, nuove, download) */
function archiviaLista(l) {
  var coda = S.coda.slice(), prima = l.map(function (e) { return { e: e, nuova: e.nuova, dl: !!S.dl[e.id] }; });
  l.forEach(function (e) { archivia(e, true); });
  return function () {
    prima.forEach(function (x) { archivia(x.e, false); x.e.nuova = x.nuova; if (x.dl) scarica(x.e); salvaPuntata(x.e); });
    S.coda = coda.filter(function (id) { return idx[id] && id !== S.corrente; }); salvaStato();
  };
}
function inCoda(eid, dove) { // dove: 'dopo' | 'fondo'
  S.coda = S.coda.filter(function (x) { return x !== eid; });
  if (eid === S.corrente) return;
  if (dove === 'dopo') S.coda.unshift(eid); else S.coda.push(eid);
  salvaStato();
}

/* ---------- notifiche delle puntate nuove: elenco per il controllo in background ---------- */
var sincronizzaAvvisi = rimbalzo(function () {
  var pod = Object.keys(S.podcast).filter(function (pid) { return S.podcast[pid].imp && S.podcast[pid].imp.avvisi; }).map(function (pid) {
    var p = S.podcast[pid], l = (S.ep[pid] || []).slice().sort(function (a, b) { return b.data - a.data; });
    return { id: pid, titolo: p.titolo, url: p.url, cop: p.cop || '', dal: l.length ? l[0].data : Date.now(), guid: l.slice(0, 80).map(function (e) { return e.guid; }).concat(l.slice(0, 80).map(function (e) { return e.url; })) };
  });
  Sistema.impostaAvvisi({ ore: Math.max(1, Math.round(S.imp.oreControllo || 1)), minuti: Math.round((S.imp.oreControllo || 1) * 60), podcast: pod });
}, 800);

/* ---------- download ---------- */
function scarica(e, auto) { // auto = scelto dalle regole: rispetta "Solo con il Wi-Fi" anche se il Wi-Fi cade a metà
  if (e.file || S.dl[e.id]) return;
  S.dl[e.id] = { letti: 0, totale: e.bytes || 0, attesa: true };
  // Android 13+: senza il permesso la notifica con l'avanzamento non compare (quella del lettore sì, è esente)
  if (!auto && !S.imp.permessoDl) { S.imp.permessoDl = true; salvaStato(); Sistema.permessoNotifiche(); }
  Scarichi.scarica(e.id, e.url, e.tipo, e.titolo, auto && S.imp.soloWifi);
}
function eliminaFile(e) {
  if (S.dl[e.id]) { Scarichi.annulla(e.id); return; }
  if (!e.file) return;
  Scarichi.elimina(e.file);
  e.file = ''; e.fileBytes = 0;
  salvaPuntata(e);
}
var reteWifi = true;
function aggiornaRete() { return Scarichi.rete().then(function (r) { reteWifi = !!(r && r.wifi); return reteWifi; }, function () { return reteWifi; }); }
function applicaRegole(pid, nuove) {
  var imp = impPod(pid);
  if (imp.auto) nuove.forEach(function (e) {
    if (S.imp.soloWifi && !reteWifi) { e.daScaricare = true; salvaPuntata(e); } else scarica(e, true);
  });
  applicaTieni(pid);
}
function applicaTieni(pid) {
  var imp = impPod(pid);
  if (!(imp.tieni > 0)) return;
  var conFile = (S.ep[pid] || []).filter(function (e) { return e.file; }).sort(function (a, b) { return b.data - a.data; });
  conFile.slice(imp.tieni).forEach(function (e) { if (e.id !== S.corrente && S.coda.indexOf(e.id) < 0) eliminaFile(e); });
}
/* download automatici rimasti in attesa del Wi-Fi */
function scaricaInAttesa() {
  if (S.imp.soloWifi && !reteWifi) return 0;
  var n = 0;
  Object.keys(S.ep).forEach(function (pid) { S.ep[pid].forEach(function (e) { if (e.daScaricare) { e.daScaricare = false; if (!e.file && !e.ascoltata) { scarica(e, true); n++; } salvaPuntata(e); } }); });
  return n;
}
/* pulizia: dopo l'ascolto, non ascoltate vecchie, quante tenerne, limite di spazio */
function pulizia() {
  var ora = Date.now(), tolte = 0;
  scaricate().forEach(function (e) {
    if (e.id === S.corrente) return;
    if (e.archiviata && ora - (e.archiviataIl || 0) > 6000) { eliminaFile(e); tolte++; return; }
    var imp = impPod(e.pid);
    if (e.ascoltata) {
      if (imp.dopoAscolto >= 0 && ora - (e.ascoltataIl || 0) >= imp.dopoAscolto * 36e5) { eliminaFile(e); tolte++; }
    } else if (S.imp.nonAscoltate > 0 && e.fileData && ora - e.fileData >= S.imp.nonAscoltate * 864e5 && S.coda.indexOf(e.id) < 0) { eliminaFile(e); tolte++; }
  });
  Object.keys(S.podcast).forEach(applicaTieni);
  if (S.imp.limiteGB > 0) {
    var lim = S.imp.limiteGB * 1e9, resto = scaricate().filter(function (e) { return e.id !== S.corrente; });
    var tot = resto.reduce(function (a, e) { return a + (e.fileBytes || 0); }, 0);
    // prima le ascoltate, poi le più vecchie; la coda per ultima
    resto.sort(function (a, b) { return (b.ascoltata - a.ascoltata) || ((S.coda.indexOf(a.id) >= 0) - (S.coda.indexOf(b.id) >= 0)) || ((a.fileData || 0) - (b.fileData || 0)); });
    for (var i = 0; i < resto.length && tot > lim; i++) { tot -= resto[i].fileBytes || 0; eliminaFile(resto[i]); tolte++; }
  }
  return tolte;
}
function scaricate() {
  var l = [];
  Object.keys(S.ep).forEach(function (pid) { S.ep[pid].forEach(function (e) { if (e.file) l.push(e); }); });
  return l;
}
