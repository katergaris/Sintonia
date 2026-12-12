/* Audiobookshelf (fase C, docs/studio-voice.md): server personale con gli audiolibri.
   Accesso (server 2.26+): POST /login con x-return-tokens → token d'accesso (1 ora) e di rinnovo (30 giorni, ruotato a ogni
   POST /auth/refresh con x-refresh-token). Il token d'accesso va al lettore nativo (absToken), che lo mette come intestazione
   Authorization nelle richieste audio e nei download: gli indirizzi non contengono token.
   S.absSrv = { url, utente, acc, ref, err, librerie: [{id, nome}], escluse: {id: true}, ultima }
   Libro di Audiobookshelf: src 'abs', abs: { item, lib }, file = tracce della sessione (uri, dur, inizio, loc se scaricata). */
'use strict';

var VA = { pronti: {}, sess: null, sync: 0, rinnovo: null, dl: {} };
function absSrv() { return S.absSrv || null; }
function absPulito(u) { u = String(u || '').trim().replace(/\/+$/, ''); return /^https?:\/\//i.test(u) ? u : 'http://' + u; }
function absDispositivo() { if (!S.imp.absDisp) { S.imp.absDisp = 'sintonia-' + Math.random().toString(36).slice(2, 12); salvaStato(); } return S.imp.absDisp; }
function absNativo() { var s = absSrv(); return Lettore.absToken(s ? s.url : '', s ? s.acc || '' : ''); }

var Abs = {
  /* chiamata con il token d'accesso; se è scaduto (401) si rinnova una volta e si riprova */
  chiamata: function (metodo, percorso, corpo, gia) {
    var s = absSrv(); if (!s) return Promise.reject(new Error('scollegato'));
    var o = { method: metodo, headers: { 'Content-Type': 'application/json' } };
    if (s.acc) o.headers.Authorization = 'Bearer ' + s.acc;
    if (corpo) o.body = JSON.stringify(corpo);
    return fetch(s.url + percorso, o).then(function (r) {
      if (r.status === 401 && !gia && s.ref) return Abs.rinnova().then(function () { return Abs.chiamata(metodo, percorso, corpo, true); });
      if (r.status === 401) { s.err = 'accesso'; salvaStato(); throw new Error('accesso'); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text().then(function (t) { try { return t ? JSON.parse(t) : null; } catch (e) { return null; } });
    });
  },
  accedi: function (url, utente, password) {
    url = absPulito(url);
    return fetch(url + '/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-return-tokens': 'true' }, body: JSON.stringify({ username: utente, password: password }) })
      .then(function (r) {
        if (r.status === 401) throw new Error('credenziali');
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (j) {
        var u = j && j.user || {};
        var acc = u.accessToken || u.token, ref = u.refreshToken || '';
        if (!acc) throw new Error('credenziali');
        var vecchio = absSrv();
        S.absSrv = { url: url, utente: utente, acc: acc, ref: ref, err: '', librerie: vecchio && vecchio.url === url ? vecchio.librerie : [], escluse: vecchio && vecchio.url === url ? vecchio.escluse || {} : {}, ultima: 0 };
        salvaStato(); absNativo();
        return S.absSrv;
      });
  },
  rinnova: function () {
    if (VA.rinnovo) return VA.rinnovo;
    var s = absSrv(); if (!s || !s.ref) return Promise.reject(new Error('accesso'));
    VA.rinnovo = fetch(s.url + '/auth/refresh', { method: 'POST', headers: { 'x-refresh-token': s.ref } }).then(function (r) {
      if (!r.ok) throw new Error('accesso');
      return r.json();
    }).then(function (j) {
      var u = j && j.user || {};
      if (!u.accessToken) throw new Error('accesso');
      s.acc = u.accessToken; if (u.refreshToken) s.ref = u.refreshToken; s.err = ''; s.rinnovato = Date.now();
      salvaStato(); absNativo();
    }, function (e) { s.err = 'accesso'; salvaStato(); render(); throw e; });
    VA.rinnovo.then(function () { VA.rinnovo = null; }, function () { VA.rinnovo = null; });
    return VA.rinnovo;
  },
  esci: function () {
    var s = absSrv(); if (!s) return Promise.resolve();
    var fatto = s.ref ? fetch(s.url + '/logout', { method: 'POST', headers: { 'x-refresh-token': s.ref } }).catch(function () {}) : Promise.resolve();
    if (S.libroOra && S.libri[S.libroOra] && S.libri[S.libroOra].src === 'abs') { Lettore.ferma(); S.libroOra = null; playing = false; renderMini(); }
    Object.keys(S.libri).forEach(function (id) {
      var l = S.libri[id]; if (l.src !== 'abs') return;
      l.file.forEach(function (f) { if (f.loc) Scarichi.elimina(f.loc); });
      delete S.libri[id];
    });
    S.absSrv = null; VA.pronti = {}; VA.sess = null; salvaStato(); absNativo();
    return fatto;
  },
  librerie: function () {
    return Abs.chiamata('GET', '/api/libraries').then(function (r) {
      return ((r && r.libraries) || []).filter(function (x) { return !x.mediaType || x.mediaType === 'book'; }).map(function (x) { return { id: x.id, nome: x.name }; });
    });
  },
  /* libreria completa: libri delle librerie scelte, avanzamento e segnalibri dell'utente */
  aggiorna: function () {
    var s = absSrv(); if (!s) return Promise.resolve();
    VL.scan++; render();
    return Abs.librerie().then(function (libs) {
      s.librerie = libs;
      var scelte = libs.filter(function (x) { return !(s.escluse || {})[x.id]; });
      return Promise.all(scelte.map(function (lib) {
        return Abs.chiamata('GET', '/api/libraries/' + lib.id + '/items?limit=0&minified=1').then(function (r) { return { lib: lib.id, el: (r && r.results) || [] }; });
      }));
    }).then(function (tutte) {
      var visti = {};
      tutte.forEach(function (x) { x.el.filter(absHaAudio).forEach(function (it) { visti[absLibroDa(it, x.lib).id] = 1; }); });
      // libri tolti dal server (o da librerie escluse): si tolgono, tranne quello in ascolto
      Object.keys(S.libri).forEach(function (id) { var l = S.libri[id]; if (l.src === 'abs' && !visti[id] && id !== S.libroOra) delete S.libri[id]; });
      return Abs.chiamata('GET', '/api/me');
    }).then(function (me) {
      absUnisciProgresso(me && me.mediaProgress || []);
      absUnisciSegni(me && me.bookmarks || []);
      s.ultima = Date.now(); s.err = '';
      return absInviaInSospeso();
    }).catch(function (e) { if (!/accesso/.test(e && e.message)) s.errRete = Date.now(); console.warn('Audiobookshelf', e); })
      .then(function () { VL.scan--; salvaStato(); render(); });
  },
  /* sessione d'ascolto: tracce in riproduzione diretta, capitoli, posizione salvata sul server */
  sessione: function (l) {
    return Abs.chiamata('POST', '/api/items/' + l.abs.item + '/play', {
      deviceInfo: { deviceId: absDispositivo(), clientName: 'Sintonia', clientVersion: VERSIONE },
      supportedMimeTypes: ['audio/mpeg', 'audio/mp4', 'audio/x-m4b', 'audio/aac', 'audio/ogg', 'audio/flac', 'audio/opus', 'audio/webm', 'audio/wav'],
      forceDirectPlay: true, mediaPlayer: 'sintonia'
    });
  },
  sincronizza: function (l, finito) {
    var adesso = Date.now(), ascoltato = VA.sess && VA.sess.libro === l.id ? Math.min(600, Math.max(0, (adesso - VA.sess.ultimo) / 1000)) : 0;
    var t = posAssoluta(l), d = durLibro(l);
    l.absInviare = { t: t, d: d, fine: !!finito, q: adesso };
    var p = VA.sess && VA.sess.libro === l.id && !finito
      ? Abs.chiamata('POST', '/api/session/' + VA.sess.id + '/sync', { currentTime: t, timeListened: playing ? ascoltato : 0, duration: d })
      : Promise.reject(new Error('senza sessione'));
    if (VA.sess && VA.sess.libro === l.id) VA.sess.ultimo = adesso;
    return p.catch(function () { // sessione chiusa dal server (o fine del libro): avanzamento diretto
      return Abs.chiamata('PATCH', '/api/me/progress/' + l.abs.item, { currentTime: t, duration: d, progress: d ? t / d : 0, isFinished: !!finito });
    }).then(function () { delete l.absInviare; l.absAgg = adesso; salvaStato(); }, function () { /* senza rete: si riprova al prossimo aggiornamento */ });
  }
};

/* solo libri con audio: gli ebook (nessuna traccia, solo il file epub/pdf) restano fuori */
function absHaAudio(it) {
  var m = it.media || {};
  if (m.numAudioFiles > 0 || m.numTracks > 0 || m.duration > 0 || (m.audioFiles && m.audioFiles.length) || (m.tracks && m.tracks.length)) return true;
  // server che non dice nulla dell'audio: si tiene, a meno che non sia chiaramente un ebook
  return !(m.ebookFormat || m.ebookFile || m.numAudioFiles === 0 || m.numTracks === 0 || (m.audioFiles && !m.audioFiles.length));
}
/* elemento di Audiobookshelf → libro (si conservano posizione, segnalibri, scelte locali) */
function absLibroDa(it, lib) {
  var s = absSrv(), id = 'b' + hash(s.url + '|' + it.id), l = S.libri[id];
  var m = it.media || {}, md = m.metadata || {};
  if (!l) l = S.libri[id] = { id: id, src: 'abs', abs: { item: it.id, lib: lib }, titolo: '', autore: '', file: [], pos: { i: 0, t: 0 }, gruppo: 'nuovo', aggiunto: Date.now(), ultimo: 0, segni: [] };
  l.abs = { item: it.id, lib: lib };
  if (!l.titoloMan) l.titolo = md.title || l.titolo || '';
  if (!l.autoreMan) l.autore = md.authorName || l.autore || '';
  var sr = String(md.seriesName || ''), mm = /^(.*?)\s*#\s*([\d.]+)\s*$/.exec(sr.split(',')[0]);
  if (!l.serieMan) { l.serie = mm ? mm[1] : sr.split(',')[0].trim(); l.parte = mm ? mm[2] : ''; }
  // tutte le serie del libro (per i filtri): "Saga #3, Altra saga #1"
  l.serieTutte = sr.split(',').map(function (x) { var k = /^(.*?)\s*#\s*([\d.]+)\s*$/.exec(x.trim()); return k ? { n: k[1], p: k[2] } : { n: x.trim(), p: '' }; }).filter(function (x) { return x.n; });
  l.narr = md.narratorName || '';
  l.generi = (md.genres || []).slice(0, 20);
  l.tag = (m.tags || []).slice(0, 20);
  l.lingua = md.language || '';
  l.anno = md.publishedYear || '';
  if (it.addedAt) l.aggiunto = it.addedAt;
  l.durAbs = m.duration || l.durAbs || 0;
  if (!l.copMan) { l.cop = s.url + '/api/items/' + it.id + '/cover?width=600&format=jpeg'; }
  return l;
}
/* posizione assoluta nel libro → file e secondo nel file (servono le tracce; senza, si tiene l'assoluta) */
function absPosDa(l, t) {
  if (!l.file.length) { l.posAbs = t; return; }
  var i = 0;
  while (i < l.file.length - 1 && t >= (l.file[i].inizio || 0) + (l.file[i].dur || 0)) i++;
  l.pos = { i: i, t: Math.max(0, t - (l.file[i].inizio || 0)) };
}
function absUnisciProgresso(lista) {
  var per = {}; lista.forEach(function (p) { if (!p.episodeId) per[p.libraryItemId] = p; });
  libriVisibiliAbs().forEach(function (l) {
    var p = per[l.abs.item]; if (!p) return;
    var srvT = p.lastUpdate || 0;
    if (l.absInviare && l.absInviare.q > srvT) return;   // la nostra è più recente: va inviata
    if (l.posT && l.posT > srvT + 2000) return;
    if (l.id === S.libroOra && playing) return;           // non si sposta il libro mentre suona
    absPosDa(l, p.currentTime || 0); l.posT = srvT;
    l.gruppo = p.isFinished ? 'finito' : (p.currentTime || 0) > 0 ? 'corrente' : l.gruppo === 'finito' ? 'nuovo' : l.gruppo;
    if (srvT > (l.ultimo || 0) && (p.currentTime || 0) > 0) l.ultimo = srvT;
  });
}
function absUnisciSegni(lista) {
  libriVisibiliAbs().forEach(function (l) {
    var suoi = lista.filter(function (b) { return b.libraryItemId === l.abs.item; });
    if (!l.file.length) { l.segniAbs = suoi; return; }
    l.segni = (l.segni || []).filter(function (g) { return g.absT == null || suoi.some(function (b) { return Math.abs(b.time - g.absT) < 0.5; }); }); // tolti altrove
    suoi.forEach(function (b) {
      var g = l.segni.find(function (x) { return x.absT != null && Math.abs(x.absT - b.time) < 0.5; });
      if (g) { if (b.title && !g.nome) g.nome = b.title; return; }
      var p = { pos: {} }; var c = { file: l.file, pos: { i: 0, t: 0 } }; absPosDa(c, b.time);
      l.segni.push({ i: c.pos.i, t: c.pos.t, quando: b.createdAt || Date.now(), nome: b.title || '', tipo: '', absT: b.time });
    });
  });
}
function libriVisibiliAbs() { return Object.keys(S.libri).map(function (id) { return S.libri[id]; }).filter(function (l) { return l.src === 'abs'; }); }
function absInviaInSospeso() {
  return Promise.all(libriVisibiliAbs().filter(function (l) { return l.absInviare; }).map(function (l) {
    var x = l.absInviare;
    return Abs.chiamata('PATCH', '/api/me/progress/' + l.abs.item, { currentTime: x.t, duration: x.d, progress: x.d ? x.t / x.d : 0, isFinished: x.fine, lastUpdate: x.q })
      .then(function () { delete l.absInviare; }, function () {});
  }));
}

/* prima dell'ascolto: sessione con le tracce e i capitoli (se il server non risponde e il libro è scaricato, si va offline) */
function absPrepara(l) {
  var s = absSrv();
  return Abs.sessione(l).then(function (ses) {
    var vecchi = {}; l.file.forEach(function (f) { vecchi[f.uri] = f; });
    var tracce = (ses.audioTracks || []).slice().sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
    l.file = tracce.map(function (t, k) {
      var uri = /^https?:/.test(t.contentUrl || '') ? t.contentUrl : s.url + (t.contentUrl || '');
      var o = vecchi[uri] || {};
      return { uri: uri, nome: t.title || (t.metadata && t.metadata.filename) || (T('Parte') + ' ' + (k + 1)), dur: t.duration || 0, inizio: t.startOffset || 0, tipo: t.mimeType || '', loc: o.loc || '', capL: true };
    });
    // capitoli del server (assoluti) → capitoli di ogni traccia
    (ses.chapters || []).forEach(function (c) {
      var i = 0; while (i < l.file.length - 1 && c.start >= l.file[i].inizio + l.file[i].dur) i++;
      var f = l.file[i]; (f.cap = f.cap || []).push({ t: Math.max(0, c.start - f.inizio), n: c.title || '' });
    });
    l.file.forEach(function (f) { if (f.cap && f.cap.length < 2) delete f.cap; });
    // posizione: la più recente tra quella del telefono e quella del server
    var srvT = ses.currentTime || 0;
    if (l.posAbs != null) { absPosDa(l, l.posAbs); delete l.posAbs; }
    else if (!l.posT || (ses.updatedAt || 0) > l.posT + 2000) absPosDa(l, srvT);
    if (l.segniAbs) { absUnisciSegni(l.segniAbs.map(function (b) { return Object.assign({}, b, { libraryItemId: l.abs.item }); })); delete l.segniAbs; }
    VA.sess = { id: ses.id, libro: l.id, ultimo: Date.now() };
    VA.pronti[l.id] = true;
    salvaStato();
  });
}

/* ---------- download per l'ascolto senza rete (con l'intestazione Authorization del lettore nativo) ---------- */
function absScarica(l) {
  var parti = l.file.filter(function (f) { return !f.loc; });
  if (!parti.length) return;
  l.file.forEach(function (f, i) {
    if (f.loc) return;
    var id = l.id + '#' + i; VA.dl[id] = { letti: 0, totale: 0 };
    Scarichi.scarica(id, f.uri, f.tipo || 'audio/mp4', l.titolo + ' · ' + (i + 1), !!S.imp.soloWifi);
  });
  toast(T('Download iniziato')); render();
}
function dlLibro(d) {
  var k = String(d.id).split('#'), l = S.libri[k[0]], i = +k[1];
  if (!l || !l.file[i]) { if (d.fatto) { Scarichi.elimina(d.file); Scarichi.registrato(d.id); } return; }
  if (d.fatto) {
    l.file[i].loc = d.file; delete VA.dl[d.id]; salvaStato();
    setTimeout(function () { Scarichi.registrato(d.id); }, 1500);
    if (l.file.every(function (f) { return f.loc; })) toast(T('Scaricato') + ': ' + l.titolo);
    render(); return;
  }
  if (d.errore) { delete VA.dl[d.id]; toast(T('Download non riuscito')); render(); return; }
  if (d.letti != null) { VA.dl[d.id] = { letti: d.letti, totale: d.totale || 0 }; var el = document.querySelector('[data-absdl="' + l.id + '"]'); if (el) el.textContent = testoDlAbs(l); }
}
function testoDlAbs(l) {
  var tot = 0, letti = 0, inCorso = false;
  l.file.forEach(function (f, i) { var x = VA.dl[l.id + '#' + i]; if (x) { inCorso = true; letti += x.letti; tot += x.totale || 0; } });
  if (inCorso) return T('Download') + (tot ? ' ' + Math.min(99, Math.round(letti / tot * 100)) + '%' : '…');
  return l.file.length && l.file.every(function (f) { return f.loc; }) ? T('Scaricato') : '';
}
function absTogliDownload(l) { l.file.forEach(function (f) { if (f.loc) { Scarichi.elimina(f.loc); f.loc = ''; } }); salvaStato(); render(); }

/* ---------- interfaccia ---------- */
function righeAbs() {
  var s = absSrv();
  if (!s) return '<h3 class="sez">Audiobookshelf</h3><div class="lista"><button class="voce" data-a="absCollega">' + I('nuvola', 22) + '<span class="t">' + T('Collega un server') + '</span>' + I('freccia', 16, 2.2) + '</button></div>';
  var n = libriVisibiliAbs().length;
  return '<h3 class="sez">Audiobookshelf</h3><div class="lista">' +
    '<div class="voce">' + I('nuvola', 22) + '<span class="t">' + esc(s.url.replace(/^https?:\/\//, '')) + '<small>' + esc(s.utente) + ' · ' + n + ' ' + (n === 1 ? T('libro') : T('libri')) + (s.err === 'accesso' ? ' · ' + T('accesso scaduto') : '') + '</small></span></div>' +
    (s.err === 'accesso' ? '<button class="voce" data-a="absCollega">' + I('aggiorna', 22) + '<span class="t">' + T('Accedi di nuovo') + '</span></button>' : '') +
    '<button class="voce" data-a="absAggiorna">' + I('aggiorna', 22) + '<span class="t">' + T('Aggiorna la libreria') + '</span><span class="v">' + (s.ultima ? dataBreve(s.ultima) + ' ' + new Date(s.ultima).toTimeString().slice(0, 5) : '') + '</span></button>' +
    ((s.librerie || []).length > 1 ? '<button class="voce" data-a="absLibrerie">' + I('griglia', 22) + '<span class="t">' + T('Librerie') + '</span><span class="v">' + s.librerie.filter(function (x) { return !(s.escluse || {})[x.id]; }).length + '/' + s.librerie.length + '</span></button>' : '') +
    '<button class="voce" data-a="absScollega">' + I('esporta', 22) + '<span class="t">' + T('Scollega') + '</span></button></div>';
}
function foglioAccessoAbs() {
  var s = absSrv() || {};
  apriFoglio('<h2>Audiobookshelf</h2>' +
    '<input class="campo" id="abs-url" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="' + T('Indirizzo del server') + '" value="' + esc(s.url || '') + '" style="margin-top:12px">' +
    '<input class="campo" id="abs-utente" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="' + T('Utente') + '" value="' + esc(s.utente || '') + '" style="margin-top:8px">' +
    '<input class="campo" id="abs-pass" type="password" placeholder="' + T('Password') + '" style="margin-top:8px">' +
    '<button class="btn" id="abs-ok" style="width:100%;margin-top:12px" data-a="absAccedi">' + T('Collega') + '</button>');
}

var AZA = {
  absCollega: foglioAccessoAbs,
  absAccedi: function () {
    var u = $('#abs-url').value, ut = $('#abs-utente').value.trim(), pw = $('#abs-pass').value;
    if (!u.trim() || !ut) return;
    var b = $('#abs-ok'); if (b) b.innerHTML = '<div class="carica piccola"></div>';
    Abs.accedi(u, ut, pw).then(function () {
      chiudiFoglio().then(function () {
        toast(T('Collegato'));
        if (!inLibri()) S.imp.sezione = 'libri';
        vaiScheda('libreria');
        return Abs.aggiorna();
      });
    }, function (e) {
      if (b) b.textContent = T('Collega');
      toast(/credenziali/.test(e && e.message) ? T('Utente o password sbagliati') : T('Server non raggiungibile'));
    });
  },
  absAggiorna: function () { Abs.aggiorna(); },
  absLibrerie: function () {
    var s = absSrv(); if (!s) return;
    apriFoglio('<h2>' + T('Librerie') + '</h2><div class="menu-v">' + s.librerie.map(function (x) {
      return '<button data-a="absLibreriaV" data-v="' + esc(x.id) + '">' + I('griglia', 22) + esc(x.nome) + (!(s.escluse || {})[x.id] ? '<span class="dx">' + I('spunta', 20, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
  },
  absLibreriaV: function (el) {
    var s = absSrv(); s.escluse = s.escluse || {};
    if (s.escluse[el.dataset.v]) delete s.escluse[el.dataset.v]; else s.escluse[el.dataset.v] = true;
    if (s.librerie.every(function (x) { return s.escluse[x.id]; })) delete s.escluse[el.dataset.v]; // almeno una
    salvaStato(); chiudiFoglio().then(function () { Abs.aggiorna(); });
  },
  absScollega: function () {
    conferma(T('Scollegare il server?'), T('Scollega'), true).then(function (si) { if (si) Abs.esci().then(function () { render(); }); });
  },
  absScarica: function (el) {
    var l = S.libri[el.dataset.id]; if (!l) return;
    chiudiFoglio().then(function () { return l.file.length ? null : absPrepara(l); }).then(function () { absScarica(l); }, function () { toast(T('Server non raggiungibile')); });
  },
  absTogliDl: function (el) { var l = S.libri[el.dataset.id]; chiudiFoglio().then(function () { if (l) absTogliDownload(l); }); }
};
Object.assign(AZ, AZA);

/* segnalibri: anche sul server */
(function () {
  var segna = AZ.libSegna, via = AZ.libSegnoVia, salva = AZ.libSegnoSalva;
  AZ.libSegna = function () {
    segna.apply(this, arguments);
    var l = libroOra(); if (!l || l.src !== 'abs' || !absSrv()) return;
    var g = l.segni[l.segni.length - 1], t = Math.round(((l.file[g.i] || {}).inizio || 0) + g.t);
    g.absT = t;
    Abs.chiamata('POST', '/api/me/item/' + l.abs.item + '/bookmark', { time: t, title: nomeSegno(l, g) }).catch(function () {});
  };
  AZ.libSegnoVia = function (el) {
    var l = libroOra(), g = l && (l.segni || []).find(function (x) { return String(x.quando) === el.dataset.q; });
    via.apply(this, arguments);
    if (l && g && l.src === 'abs' && g.absT != null && absSrv()) Abs.chiamata('DELETE', '/api/me/item/' + l.abs.item + '/bookmark/' + g.absT).catch(function () {});
  };
  AZ.libSegnoSalva = function () {
    var l = libroOra(), g = l && (l.segni || []).find(function (x) { return x.quando === VL.segno; });
    salva.apply(this, arguments);
    if (l && g && l.src === 'abs' && g.absT != null && absSrv()) Abs.chiamata('PATCH', '/api/me/item/' + l.abs.item + '/bookmark', { time: g.absT, title: g.nome || nomeSegno(l, g) }).catch(function () {});
  };
})();

/* avvio: token al lettore nativo, libreria riletta se ha più di un'ora */
setTimeout(function () {
  if (!absSrv()) return;
  absNativo();
  if (Date.now() - (absSrv().ultima || 0) > 36e5) Abs.aggiorna();
  else absInviaInSospeso().then(salvaStato);
}, 3000);
document.addEventListener('visibilitychange', function () {
  var s = absSrv(); if (!s || document.visibilityState !== 'visible') return;
  if (Date.now() - (s.ultima || 0) > 15 * 60000) Abs.aggiorna();
});
