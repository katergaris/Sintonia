/* Sezione Musica: brani salvati sul telefono (MediaStore) per album, artista, cartella e playlist.
   L'elenco in ascolto lo gestisce Media3 (avanti, indietro, casuale, ripetizione anche da cuffie e notifica). */
'use strict';

/* ---------- libreria (solo in memoria: si rilegge dal telefono) ---------- */
var M = {
  brani: null, perId: {}, perChiave: {}, album: {}, artisti: {}, cartelle: {},
  car: false, ko: false, permesso: null, rifiuti: 0, prom: null,
  f: 'album', pila: [], q: '', quante: 150,
  cop: {}, copFile: {}, copCoda: [], tCop: null, copMia: {}, copFileMio: {}, grezzi: null, albK: {}, perK0: {},
  pos: 0, dur: 0, nativo: false, salvato: 0, plIdx: [], scF: {}, fPrima: 'album'
};
function inMusica() { return S.imp.sezione === 'musica'; }
function confr(a, b) { return String(a || '').localeCompare(String(b || ''), LINGUA, { sensitivity: 'base', numeric: true }); }
/* dati del file (o) + correzioni salvate nell'app (S.musicaFix), che non toccano il file */
function chiaveOrig(o) { return (o.artista + '|' + o.titolo + '|' + o.album).toLowerCase(); }
function chiaveAlbum(nome, artista) { return (nome + '|' + artista).toLowerCase(); }
function branoDa(x) {
  var tr = x.traccia || 0;
  var o = { titolo: x.titolo || '', artista: x.artista && x.artista !== '<unknown>' ? x.artista : '', album: x.album || '', anno: x.anno || 0, n: tr % 1000 };
  var k0 = chiaveOrig(o), f = S.musicaFix[k0] || null, c = f || {};
  return {
    id: 'm' + x.id, k0: k0, o: o, fix: f ? (f.manuale ? 'manuale' : 'auto') : '',
    titolo: c.titolo || o.titolo || T('Senza titolo'), artista: c.artista != null ? c.artista : o.artista,
    album: c.album != null ? c.album : o.album, alb: String(x.albumId || 0), dur: x.dur || 0, n: c.n || o.n, disco: Math.floor(tr / 1000), anno: c.anno || o.anno,
    cart: String(x.cartella || '').replace(/\/+$/, ''),
    url: x.url || (NATIVO ? 'content://media/external/audio/media/' + x.id : '/prove/dati/a' + (x.id % 2 + 1) + '.wav')
  };
}
function chiaveB(b) { return (b.artista + '|' + b.titolo).toLowerCase(); } // le playlist valgono anche su un altro telefono
function chiaveBO(b) { return (b.o.artista + '|' + b.o.titolo).toLowerCase(); } // stessa chiave con i dati del file
function perTraccia(a, b) { return a.disco - b.disco || a.n - b.n || confr(a.titolo, b.titolo); }
function nomeArtista(b) { return b.artista || T('Artista sconosciuto'); }
function indicizza(l) {
  l.sort(function (a, b) { return confr(a.titolo, b.titolo); });
  M.brani = l; M.perId = {}; M.perChiave = {}; M.album = {}; M.artisti = {}; M.cartelle = {}; M.albK = {}; M.perK0 = {};
  l.forEach(function (b) {
    M.perId[b.id] = b; M.perK0[b.k0] = b;
    if (!M.perChiave[chiaveB(b)]) M.perChiave[chiaveB(b)] = b;
    if (!M.perChiave[chiaveBO(b)]) M.perChiave[chiaveBO(b)] = b;
    var a = M.album[b.alb] || (M.album[b.alb] = { id: b.alb, nome: b.album || T('Senza album'), conta: {}, brani: [], anno: 0 });
    a.brani.push(b); a.conta[b.artista] = (a.conta[b.artista] || 0) + 1; if (b.anno > a.anno) a.anno = b.anno;
    var k = b.artista.toLowerCase(), ar = M.artisti[k] || (M.artisti[k] = { k: k, nome: nomeArtista(b), brani: [], album: {} });
    ar.brani.push(b); ar.album[b.alb] = 1;
    (M.cartelle[b.cart] || (M.cartelle[b.cart] = { k: b.cart, brani: [] })).brani.push(b);
  });
  Object.keys(M.album).forEach(function (k) {
    var a = M.album[k], art = Object.keys(a.conta), ao = {};
    a.brani.sort(perTraccia);
    art.sort(function (x, y) { return a.conta[y] - a.conta[x]; });
    a.artista = art.length > 2 ? T('Artisti vari') : art[0] || T('Artista sconosciuto');
    // chiave stabile con i dati del file: vale anche dopo una nuova lettura o su un altro telefono
    a.brani.forEach(function (b) { ao[b.o.artista] = (ao[b.o.artista] || 0) + 1; });
    a.oAlbum = a.brani[0].o.album; a.oArtista = Object.keys(ao).sort(function (x, y) { return ao[y] - ao[x]; })[0] || '';
    a.k0 = chiaveAlbum(a.oAlbum, a.oArtista); M.albK[a.k0] = a;
    a.fix = a.brani.some(function (b) { return b.fix; }) || !!(S.musicaAlb[a.k0] && S.musicaAlb[a.k0].cop);
    if (S.musicaAlb[a.k0] && S.musicaAlb[a.k0].cop) assicuraCopMia(a);
  });
  Object.keys(M.artisti).forEach(function (k) { M.artisti[k].brani.sort(function (a, b) { return confr(a.album, b.album) || perTraccia(a, b); }); });
  // le copertine non trovate prima del permesso si richiedono
  Object.keys(M.cop).forEach(function (id) { if (!M.cop[id]) delete M.cop[id]; });
}
/* ---------- cartelle da cui prendere la musica (modello Poweramp: albero con caselle, le sottocartelle seguono) ---------- */
/* S.imp.musCart: percorso -> true/false; vale la voce più vicina risalendo l'albero; '' = tutto; nessuna voce = tutto */
function normCart(p) { return String(p || '').replace(/\/+$/, ''); }
function padreCart(p) { var k = p.lastIndexOf('/'); return p ? (k > 0 ? p.slice(0, k) : '') : null; }
function cartInclusa(p) {
  var m = S.imp.musCart; if (!m) return true;
  for (var c = normCart(p); c != null; c = padreCart(c)) if (m[c] != null) return m[c];
  return true;
}
function cartScelte() { var m = S.imp.musCart; return !!m && Object.keys(m).some(function (k) { return m[k] === false; }); }
function braniScelti(grezzi) {
  var dentro = {};
  return grezzi.filter(function (x) { var c = normCart(x.cartella); return dentro[c] != null ? dentro[c] : (dentro[c] = cartInclusa(c)); }).map(branoDa);
}
/* albero di tutte le cartelle con musica (anche quelle escluse) */
function alberoCart() {
  var nodi = { '': { p: '', figli: [], n: 0, propri: 0 } };
  function nodo(p) {
    if (nodi[p]) return nodi[p];
    var n = nodi[p] = { p: p, figli: [], n: 0, propri: 0 };
    nodo(padreCart(p)).figli.push(n);
    return n;
  }
  (M.grezzi || []).forEach(function (x) {
    var c = normCart(x.cartella), n = nodo(c); n.propri++;
    for (var q = c; q != null; q = padreCart(q)) nodi[q].n++;
  });
  Object.keys(nodi).forEach(function (k) { nodi[k].figli.sort(function (a, b) { return confr(ultimaParte(a.p), ultimaParte(b.p)); }); });
  return nodi;
}
function statoCart(nodo) { // 'on' | 'off' | 'parte'
  var su = cartInclusa(nodo.p), m = S.imp.musCart || {}, misto = false;
  (function giu(n) { n.figli.forEach(function (f) { if (misto) return; if (m[f.p] != null && m[f.p] !== su) misto = true; else giu(f); }); })(nodo);
  return misto ? 'parte' : su ? 'on' : 'off';
}
function cambiaCart(p, si) {
  var m = S.imp.musCart || (S.imp.musCart = {});
  Object.keys(m).forEach(function (k) { if (p === '' || k.indexOf(p + '/') === 0) delete m[k]; }); // le sottocartelle seguono
  if (p === '') { if (si) delete S.imp.musCart; else m[''] = false; }
  else { delete m[p]; if (cartInclusa(p) !== si) m[p] = si; }
  if (S.imp.musCart && !Object.keys(S.imp.musCart).length) delete S.imp.musCart;
  salvaStato();
}
function rileggiScelte() {
  if (M.grezzi) indicizza(braniScelti(M.grezzi));
  render();
  if (window.dopoLetturaMusica) dopoLetturaMusica(); // album appena inclusi: controllo dei dati, se acceso
}
function pagCartScelta() {
  var h = testaSottoM(T('Cartelle della musica'));
  if (!M.grezzi || !M.grezzi.length) return h + vuotoM(T('Nessun brano sul telefono'));
  var nodi = alberoCart(), radice = nodi[''], aperte = M.cartAperte || (M.cartAperte = {});
  var cima = radice.propri || radice.figli.length !== 1 ? radice.figli : radice.figli[0].figli.length ? [radice.figli[0]] : radice.figli;
  if (cima.length === 1 && aperte[cima[0].p] == null) aperte[cima[0].p] = true; // una sola cartella principale: già aperta
  var tutti = statoCart(radice);
  function riga(n, liv) {
    var st = statoCart(n), ap = !!aperte[n.p], fig = n.figli.length;
    return '<div class="cart-r' + (st === 'off' ? ' via' : '') + '" style="--liv:' + liv + '">' +
      (fig ? '<button class="cart-ap' + (ap ? ' su' : '') + '" data-a="cartApri" data-p="' + esc(n.p) + '">' + I('giu', 18, 2.4) + '</button>' : '<span class="cart-ap"></span>') +
      '<button class="cart-t" data-a="' + (fig ? 'cartApri' : 'cartScegli') + '" data-p="' + esc(n.p) + '">' + I('cartella', 22) + '<span><b>' + esc(ultimaParte(n.p)) + '</b><small>' + n.n + ' ' + (n.n === 1 ? T('brano') : T('brani')) + '</small></span></button>' +
      '<button class="cart-c ' + st + '" data-a="cartScegli" data-p="' + esc(n.p) + '">' + (st === 'on' ? I('spunta', 18, 3) : st === 'parte' ? '<i></i>' : '') + '</button></div>' +
      (ap ? n.figli.map(function (f) { return riga(f, liv + 1); }).join('') : '');
  }
  return h + '<div class="mus-tasti"><button class="btn' + (tutti === 'on' ? '' : ' l') + '" data-a="cartTutte" data-v="1">' + T('Tutte') + '</button><button class="btn' + (tutti === 'off' ? '' : ' l') + '" data-a="cartTutte" data-v="">' + T('Nessuna') + '</button></div>' +
    '<div class="cart-albero">' + cima.map(function (n) { return riga(n, 0); }).join('') + '</div>';
}
function caricaLib(forza) {
  if (M.prom) return M.prom;
  if (M.brani && !forza) return Promise.resolve();
  M.car = true; M.ko = false;
  return M.prom = Musica.permesso(false).then(function (si) {
    M.permesso = si;
    if (si) return Musica.brani().then(function (l) { M.grezzi = l; indicizza(braniScelti(l)); if (window.dopoLetturaMusica) dopoLetturaMusica(); });
  }).catch(function (e) { M.ko = true; console.warn(e); }).then(function () {
    M.car = false; M.prom = null;
    if (inMusica() && V.scheda === 'libreria') render(); else if (S.musicaOra) renderMini();
  });
}

/* ---------- copertine degli album (miniature salvate dalla parte nativa) ---------- */
function chiediCop(id) {
  if (M.cop[id] !== undefined || M.copCoda.indexOf(id) >= 0) return;
  M.copCoda.push(id);
  clearTimeout(M.tCop);
  M.tCop = setTimeout(function () {
    var ids = M.copCoda.splice(0, 60);
    ids.forEach(function (i) { M.cop[i] = ''; }); // in attesa: non si richiede due volte
    Musica.copertine(ids.map(Number), ids.map(function (i) { var a = M.album[i]; return a && a.brani[0] ? +a.brani[0].id.slice(1) : -1; })).then(function (r) {
      ids.forEach(function (i) {
        var f = r[i] || '';
        M.copFile[i] = f;
        M.cop[i] = f && NATIVO && window.Capacitor && Capacitor.convertFileSrc ? Capacitor.convertFileSrc(f) : '';
        if (M.cop[i] && !(M.copMia[i] && M.copMia[i].src)) mostraCop(i, M.cop[i]);
      });
    }, function () {});
    if (M.copCoda.length) chiediCop(M.copCoda.pop());
  }, 40);
}
/* copertina scelta dall'app (Cover Art Archive o iTunes), salvata come miniatura sul telefono */
function assicuraCopMia(a) {
  var c = S.musicaAlb[a.k0]; if (!c || !c.cop) return;
  var id = a.id, chiave = 'ma' + hash(a.k0 + '|' + c.cop);
  if (M.copMia[id] && M.copMia[id].da === c.cop) return;
  M.copMia[id] = { da: c.cop, src: NATIVO ? '' : c.cop };
  if (!NATIVO) return;
  Scarichi.copertina(chiave, c.cop).then(function (r) {
    if (!r || !r.file || !M.copMia[id] || M.copMia[id].da !== c.cop) return;
    M.copMia[id].src = Capacitor.convertFileSrc(r.file); M.copFileMio[id] = r.file;
    mostraCop(id, M.copMia[id].src);
  }, function () {});
}
function mostraCop(id, src) {
  document.querySelectorAll('.cop[data-alb="' + id + '"]').forEach(function (c) {
    var im = c.querySelector('img');
    if (im) { im.src = src; im.className = ''; } else c.insertAdjacentHTML('beforeend', '<img decoding="async" src="' + esc(src) + '" onerror="this.className=\'rotta\'" alt="">');
  });
}
function copAlb(id, nome) {
  var mia = M.copMia[id], src = mia && mia.src || M.cop[id];
  if (M.cop[id] === undefined) chiediCop(id);
  return '<div class="cop" data-alb="' + esc(id) + '" style="--c:' + coloreR(nome || '?') + '"><span class="ini">' + esc(iniziali(nome || '?')) + '</span>' +
    (src ? '<img decoding="async" src="' + esc(src) + '" onerror="this.className=\'rotta\'" alt="">' : '') + '</div>';
}

/* ---------- playlist ---------- */
function elencoPl() {
  return Object.keys(S.playlist).map(function (id) { var p = S.playlist[id]; p.id = id; return p; }).sort(function (a, b) { return confr(a.nome, b.nome); });
}
function braniPl(pl) { // e, in M.plIdx, la posizione di ogni brano nell'elenco salvato
  var l = []; M.plIdx = [];
  pl.k.forEach(function (k, ki) { var b = M.perChiave[k]; if (b) { l.push(b); M.plIdx.push(ki); } });
  return l;
}
function nuovaPlaylist(brani) {
  return chiediTesto(T('Nuova playlist'), '', T('Crea')).then(function (nome) {
    if (!nome) return null;
    var id = 'pl' + Date.now().toString(36);
    S.playlist[id] = { nome: nome, k: (brani || []).map(chiaveB), creata: Date.now() };
    salvaStato();
    return id;
  });
}
function aggiungiAPl(id, brani) {
  var pl = S.playlist[id]; if (!pl) return;
  brani.forEach(function (b) { pl.k.push(chiaveB(b)); });
  salvaStato();
  toast(brani.length === 1 ? T('Aggiunto a') + ' ' + pl.nome : brani.length + ' ' + T('brani aggiunti a') + ' ' + pl.nome);
}

/* ---------- elenco mostrato (quello che parte toccando un brano) ---------- */
function sottoM() { return M.pila[M.pila.length - 1] || null; }
function listaAttuale() {
  var s = sottoM();
  if (!M.brani) return [];
  if (s && s.t === 'album') return M.album[s.v] ? M.album[s.v].brani : [];
  if (s && s.t === 'artista') return M.artisti[s.v] ? M.artisti[s.v].brani : [];
  if (s && s.t === 'cartella') return M.cartelle[s.v] ? M.cartelle[s.v].brani : [];
  if (s && s.t === 'playlist') return S.playlist[s.v] ? braniPl(S.playlist[s.v]) : [];
  if (M.f === 'cerca') return risultatiM();
  return M.brani;
}
function nomeLista() {
  var s = sottoM();
  if (s && s.t === 'album') return M.album[s.v] ? M.album[s.v].nome : '';
  if (s && s.t === 'artista') return M.artisti[s.v] ? M.artisti[s.v].nome : '';
  if (s && s.t === 'cartella') return ultimaParte(s.v);
  if (s && s.t === 'playlist') return S.playlist[s.v] ? S.playlist[s.v].nome : '';
  return M.f === 'cerca' ? M.q.trim() : T('Tutti i brani');
}
function ultimaParte(p) { var l = String(p || '').split('/').filter(Boolean); return l[l.length - 1] || T('Memoria del telefono'); }
function risultatiM() {
  var q = M.q.trim().toLowerCase(); if (!q || !M.brani) return [];
  return M.brani.filter(function (b) { return (b.titolo + ' ' + b.artista + ' ' + b.album).toLowerCase().indexOf(q) >= 0; }).slice(0, 300);
}

/* ---------- riproduzione ---------- */
function infoB(b) { return { id: b.id, titolo: b.titolo, artista: b.artista, album: b.album, alb: b.alb }; }
function branoOra() { var mo = S.musicaOra; if (!mo) return null; var id = mo.ids[mo.i]; return M.perId[id] || (mo.att && mo.att.id === id ? mo.att : null); }
function suonaBrano(id) { var mo = S.musicaOra; return !!mo && mo.ids[mo.i] === id; }
function voceLettore(b) { return { id: b.id, url: b.url, titolo: b.titolo, artista: b.artista, album: b.album, img: M.copFileMio[b.alb] || M.copFile[b.alb] || '' }; }
function suonaMusica(lista, i, opz) {
  opz = opz || {};
  if (!lista.length) return;
  var e = S.corrente && puntata(S.corrente);
  if (e && !S.radioOra && !S.musicaOra) salvaPuntata(e);
  S.radioOra = null; brano = '';
  if (V.timerEp) { V.timerEp = false; Lettore.timer(0, false); }
  var prima = S.musicaOra || {}, casuale = opz.casuale != null ? opz.casuale : !!prima.casuale, ripeti = prima.ripeti || 'no';
  if (i == null) i = casuale ? Math.floor(Math.random() * lista.length) : 0;
  S.musicaOra = { ids: lista.map(function (b) { return b.id; }), i: i, pos: opz.pos || 0, casuale: casuale, ripeti: ripeti, da: opz.da || nomeLista(), att: infoB(lista[i]) };
  M.pos = opz.pos || 0; M.dur = lista[i].dur || 0; M.nativo = false;
  playing = true; inCarica = true;
  salvaStato();
  Lettore.caricaMusica({ elenco: lista.map(voceLettore), indice: i, pos: opz.pos || 0, play: true, casuale: casuale, ripeti: ripeti })
    .then(function () { return Lettore.silenzi(false); })
    .catch(function (err) { playing = false; inCarica = false; aggiornaPlay(); toast(T('Riproduzione non riuscita')); console.error(err); });
  render();
}
function ppMusica() {
  var mo = S.musicaOra; if (!mo) return;
  if (playing) { Lettore.pausa(); return; }
  Lettore.stato().then(function (st) {
    if (st && st.id && st.id === mo.ids[mo.i] && !st.finito) { Lettore.play(); return; }
    riprendiMusica(st && st.finito ? 0 : null);
  });
}
/* dopo un riavvio dell'app (o a elenco finito) si ricarica l'elenco dal brano in cui era */
function riprendiMusica(pos) {
  var mo = S.musicaOra; if (!mo) return;
  caricaLib().then(function () {
    var ora = mo.ids[mo.i], lista = mo.ids.map(function (id) { return M.perId[id]; }).filter(Boolean);
    var i = lista.findIndex(function (b) { return b.id === ora; });
    if (i < 0) { if (M.permesso === false) vaiMusica(); else toast(T('Brano non trovato')); return; }
    suonaMusica(lista, i, { pos: pos != null ? pos : mo.pos, da: mo.da, casuale: mo.casuale });
  });
}
function vaiMusica() { S.imp.sezione = 'musica'; salvaStato(); chiudiStrato('lettore').then(function () { vaiScheda('libreria'); }); }
/* stato del lettore quando suona la musica; true = gestito */
function musicaStato(d) {
  var mus = !!(d.id && d.id.charAt(0) === 'm');
  if (!S.musicaOra) return mus; // evento in ritardo di un brano appena lasciato
  if (!mus) return true;         // evento in ritardo di una puntata o di una radio appena lasciata
  var mo = S.musicaOra, cambiato = false;
  var i = d.indice != null && mo.ids[d.indice] === d.id ? d.indice : mo.ids.indexOf(d.id);
  if (i < 0) return true;
  M.nativo = true;
  if (i !== mo.i) { mo.i = i; M.dur = 0; var b = M.perId[d.id]; if (b) mo.att = infoB(b); cambiato = true; salvaStato(); }
  if (d.casuale != null && !!d.casuale !== !!mo.casuale) { mo.casuale = !!d.casuale; cambiato = true; }
  if (d.ripeti && d.ripeti !== mo.ripeti) { mo.ripeti = d.ripeti; cambiato = true; }
  var p = (d.vuole != null ? !!d.vuole : !!d.playing) && !d.finito, c = !!d.caricamento && p;
  if (p !== playing || c !== inCarica) cambiato = true;
  playing = p; inCarica = c;
  if (d.pos != null) M.pos = mo.pos = d.pos;
  if (d.dur) M.dur = d.dur;
  if (Date.now() - M.salvato > 15000 || cambiato && !playing) { M.salvato = Date.now(); salvaStato(); }
  if (cambiato) aggiornaMusica(); else aggiornaTempo();
  return true;
}
function aggiornaMusica() {
  renderMini();
  if ($('#lettore').classList.contains('aperto')) renderLettore();
  var mo = S.musicaOra, id = mo && mo.ids[mo.i];
  document.querySelectorAll('.riga[data-mid]').forEach(function (r) {
    r.classList.toggle('attuale', r.dataset.mid === id);
    r.classList.toggle('inonda', r.dataset.mid === id && playing);
  });
}
function tempoMusica() {
  var perc = M.dur ? Math.min(100, M.pos / M.dur * 100) : 0;
  var mp = $('#mini-p'); if (mp) mp.style.width = perc + '%';
  if (!trascinaBarra && $('#lt-fg')) {
    $('#lt-fg').style.width = $('#lt-pal').style.left = perc + '%';
    $('#lt-pos').textContent = durata(M.pos);
    $('#lt-rest').textContent = '−' + durata(Math.max(0, M.dur - M.pos));
  }
  if (V.timerFine && $('#lt-timer')) $('#lt-timer').textContent = Math.max(1, Math.ceil((V.timerFine - Date.now()) / 60000)) + '′';
}
function musicaFinita() { playing = false; inCarica = false; aggiornaPlay(); }

/* ---------- mini lettore e lettore ---------- */
function miniMusica(el) {
  var b = branoOra(), nuovo = !el.firstChild;
  if (!b) { el.innerHTML = ''; return; }
  el.innerHTML = '<div class="mini' + (nuovo ? ' entra' : '') + '" data-a="apriLettore"><div class="c">' + copAlb(b.alb, b.album) + '</div><div class="t"><b>' + esc(b.titolo) + '</b><span>' + esc(nomeArtista(b)) + '</span></div>' +
    '<button class="pp" data-a="pp" id="mini-pp">' + tastoPP(22) + '</button><i class="p" id="mini-p" style="width:' + (M.dur ? M.pos / M.dur * 100 : 0) + '%"></i></div>';
}
function lettoreMusica(el) {
  var b = branoOra(), mo = S.musicaOra;
  if (!b) { el.innerHTML = ''; return; }
  var perc = M.dur ? Math.min(100, M.pos / M.dur * 100) : 0, rip = mo.ripeti || 'no';
  var tm = V.timerFine ? Math.max(1, Math.ceil((V.timerFine - Date.now()) / 60000)) + '′' : '';
  el.innerHTML = '<button class="lt-giu" data-a="chiudiLettore">' + I('giu', 30, 2.2) + '</button>' +
    '<div class="lt-cop">' + copAlb(b.alb, b.album) + '</div>' +
    '<div class="lt-tit">' + esc(b.titolo) + '</div><div class="lt-pod" data-a="musApri" data-t="album" data-v="' + esc(b.alb) + '">' + esc([nomeArtista(b), b.album].filter(Boolean).join(' · ')) + '</div>' +
    '<div class="lt-barra" id="lt-barra"><div class="bg"></div><div class="fg" id="lt-fg" style="width:' + perc + '%"></div><div class="pal" id="lt-pal" style="left:' + perc + '%"></div></div>' +
    '<div class="lt-tempi"><span id="lt-pos">' + durata(M.pos) + '</span><span id="lt-rest">−' + durata(Math.max(0, M.dur - M.pos)) + '</span></div>' +
    '<div class="lt-ctrl cinque"><button class="s p' + (mo.casuale ? ' on' : '') + '" data-a="musCasuale">' + I('mischia', 24) + '</button>' +
    '<button class="s" data-a="musPrec">' + I('radioPrec', 34) + '</button><button class="g" data-a="pp" id="lt-pp">' + tastoPP(36) + '</button>' +
    '<button class="s" data-a="musSucc">' + I('radioSucc', 34) + '</button>' +
    '<button class="s p' + (rip !== 'no' ? ' on' : '') + '" data-a="musRipeti">' + I(rip === 'uno' ? 'ripeti1' : 'ripeti', 24) + '</button></div>' +
    '<div class="lt-extra"><button class="' + (tm ? 'on' : '') + '" data-a="fTimer"><b id="lt-timer">' + (tm || I('luna', 22)) + '</b>' + T('Timer') + '</button>' +
    '<button data-a="musInAscolto"><b>' + I('coda', 22) + '</b>' + T('Elenco') + '</button>' +
    '<button data-a="musPlOra"><b>' + I('piu', 22) + '</b>' + T('Playlist') + '</button></div>';
  el.classList.toggle('ferma', !playing);
  colora(el, $('#lettore .lt-cop img'), null);
  var barra = $('#lt-barra');
  barra.addEventListener('pointerdown', function (ev) {
    barra.setPointerCapture(ev.pointerId);
    var r = barra.getBoundingClientRect();
    function a(x) { var f = Math.max(0, Math.min(1, (x - r.left) / r.width)); $('#lt-fg').style.width = $('#lt-pal').style.left = f * 100 + '%'; $('#lt-pos').textContent = durata(f * M.dur); return f; }
    var f = a(ev.clientX);
    function mv(ev2) { f = a(ev2.clientX); }
    function su() { barra.removeEventListener('pointermove', mv); barra.removeEventListener('pointerup', su); if (M.dur) { M.pos = f * M.dur; Lettore.vai(M.pos); } trascinaBarra = false; }
    trascinaBarra = true;
    barra.addEventListener('pointermove', mv); barra.addEventListener('pointerup', su);
  });
}

/* ---------- viste ---------- */
ICONE.ripeti = '<path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H19"/><path d="M16 3l3 3-3 3"/><path d="M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5"/><path d="M8 21l-3-3 3-3"/>';
ICONE.ripeti1 = ICONE.ripeti + '<path d="M11 10.5l1.5-1v5" stroke-width="1.8"/>';
function chiaveMusica() { var s = sottoM(); return 'musica:' + M.f + (s ? ':' + s.t + ':' + s.v : ''); }
function testaMusica() {
  if (sottoM() && M.brani && M.permesso !== false) return ''; // le pagine interne hanno la loro testa, con la freccia
  return '<div class="testa"><button class="sw" data-a="sezioni"><span class="q" style="background:#6d597a">' + I('nota', 20, 2) + '</span><h1>' + T('Musica') + '</h1><span class="fr">' + I('giu', 22, 2.4) + '</span></button><span class="spazio"></span>' +
    '<button class="tb" data-a="musFiltro" data-v="cerca">' + I('cerca', 22) + '</button><button class="tb" data-a="musMenu">' + (M.car && M.brani ? '<div class="carica"></div>' : I('altro', 22)) + '</button></div>';
}
function chipsMusica() {
  return '<div class="chips" id="chips-m">' + [['album', T('Album')], ['artisti', T('Artisti')], ['brani', T('Brani')], ['cartelle', T('Cartelle')], ['playlist', T('Playlist')]].map(function (c) {
    return '<button class="chip' + (M.f === c[0] && !M.pila.length ? ' on' : '') + '" data-a="musFiltro" data-v="' + c[0] + '">' + c[1] + '</button>';
  }).join('') + '</div>';
}
function vuotoM(testo, tasti) { return '<div class="vuoto">' + I('nota', 48, 1.4) + '<span>' + testo + '</span>' + (tasti || '') + '</div>'; }
function pagMusica(m) {
  var h = M.f === 'cerca' && !M.pila.length ? '' : chipsMusica();
  if (M.permesso === false) {
    return h + vuotoM(T('Nessun accesso alla musica'), '<button class="btn" data-a="musPermesso">' + T('Consenti l\'accesso') + '</button>' +
      (M.rifiuti ? '<button class="btn l" data-a="musImpostazioni">' + T('Apri le impostazioni') + '</button>' : ''));
  }
  if (M.ko && !M.brani) return h + vuotoM(T('Musica non leggibile'), '<button class="btn l" data-a="musAggiorna">' + T('Riprova') + '</button>');
  if (!M.brani) { if (!M.car) caricaLib(); return h + '<div class="vuoto"><div class="carica"></div></div>'; }
  var s = sottoM();
  if (s && s.t === 'scegliCart') return pagCartScelta();
  if (!M.brani.length && M.f !== 'playlist') return h + (M.grezzi && M.grezzi.length ? vuotoM(T('Nessuna cartella scelta'), '<button class="btn" data-a="cartPagina">' + T('Scegli le cartelle') + '</button>') :
    vuotoM(T('Nessun brano sul telefono'), '<button class="btn l" data-a="musAggiorna">' + T('Aggiorna') + '</button>'));
  if (s) return pagSottoM(s, m);
  h += barraVer();
  if (M.f === 'cerca') return h + '<input class="campo" id="campo-mus" type="search" enterkeyhint="search" placeholder="' + T('Brano, artista o album') + '" value="' + esc(M.q) + '"><div id="ris-m" style="margin-top:8px">' + risMusicaHtml() + '</div>';
  if (M.f === 'album') return h + grigliaAlbum(Object.keys(M.album).map(function (k) { return M.album[k]; }).sort(function (a, b) { return confr(a.nome, b.nome); }), m);
  if (M.f === 'artisti') return h + Object.keys(M.artisti).map(function (k) { return M.artisti[k]; }).sort(function (a, b) { return (a.k ? 0 : 1) - (b.k ? 0 : 1) || confr(a.nome, b.nome); }).map(rigaArtista).join('');
  if (M.f === 'cartelle') return h + '<button class="voce cart-voce" data-a="cartPagina">' + I('cartella', 22) + '<span class="t">' + T('Cartelle della musica') + '</span><span class="v">' + (cartScelte() ? T('Scelte') : T('Tutte')) + '</span></button>' + Object.keys(M.cartelle).sort(confr).map(function (k) { return rigaCartella(M.cartelle[k]); }).join('');
  if (M.f === 'playlist') {
    var pl = elencoPl();
    return h + (pl.length ? pl.map(rigaPl).join('') : vuotoM(T('Nessuna playlist'))) +
      '<button class="btn l" style="width:100%;margin-top:12px" data-a="musNuovaPl">' + I('piu', 20, 2.2) + ' ' + T('Nuova playlist') + '</button>';
  }
  return h + tastiLista(M.brani.length) + righeBrani(M.brani, '');
}
function tastiLista(n) {
  return n ? '<div class="mus-tasti"><button class="btn" data-a="musTutti">' + I('play', 18) + ' ' + T('Riproduci') + '</button><button class="btn l" data-a="musTutti" data-casuale="1">' + I('mischia', 18) + ' ' + T('Casuale') + '</button></div>' : '';
}
function righeBrani(l, modo) {
  return l.slice(0, M.quante).map(function (b, i) { return rigaBrano(b, i, modo); }).join('') +
    (l.length > M.quante ? '<button class="btn l" style="width:100%;margin-top:12px" data-a="musAltri">' + T('Altri') + ' ' + Math.min(300, l.length - M.quante) + '</button>' : '');
}
function rigaBrano(b, i, modo) {
  var att = suonaBrano(b.id), sx = modo === 'album' ? '<span class="mus-n">' + (b.n || '') + '</span>' : '<div class="c">' + copAlb(b.alb, b.album) + '</div>';
  var sotto = modo === 'album' ? [b.artista] : modo === 'artista' ? [b.album] : [nomeArtista(b)];
  return '<div class="riga mus' + (att ? ' attuale' : '') + (att && playing ? ' inonda' : '') + '" data-a="musTocco" data-i="' + i + '" data-mid="' + b.id + '">' + sx +
    '<div class="t"><b>' + esc(b.titolo) + '</b><span>' + esc(sotto.concat([durata(b.dur)]).filter(Boolean).join(' · ')) + '</span></div>' + ONDE +
    '<button class="ib" data-a="musAltro" data-i="' + i + '">' + I('altro', 20) + '</button></div>';
}
function grigliaAlbum(l, m) {
  if (!l.length) return vuotoM(T('Nessun album'));
  return '<div class="mus-alb" style="grid-template-columns:repeat(' + Math.max(2, m.n - 1) + ',1fr)">' + l.map(function (a) {
    return '<div class="alb" data-a="musApri" data-t="album" data-v="' + esc(a.id) + '"><div class="c">' + copAlb(a.id, a.nome) + '</div><b>' + esc(a.nome) + '</b><span>' + esc(a.artista) + '</span></div>';
  }).join('') + '</div>';
}
function rigaArtista(ar) {
  return '<div class="riga" data-a="musApri" data-t="artista" data-v="' + esc(ar.k) + '"><div class="c"><div class="mus-av" style="--c:' + coloreR(ar.nome) + '">' + esc(iniziali(ar.nome)) + '</div></div>' +
    '<div class="t"><b>' + esc(ar.nome) + '</b><span>' + ar.brani.length + ' ' + (ar.brani.length === 1 ? T('brano') : T('brani')) + '</span></div></div>';
}
function rigaCartella(c) {
  var su = c.k.split('/').filter(Boolean).slice(0, -1).join('/');
  return '<div class="riga" data-a="musApri" data-t="cartella" data-v="' + esc(c.k) + '"><span class="mus-ic">' + I('cartella', 24) + '</span>' +
    '<div class="t"><b>' + esc(ultimaParte(c.k)) + '</b><span>' + esc([su, c.brani.length + ' ' + (c.brani.length === 1 ? T('brano') : T('brani'))].filter(Boolean).join(' · ')) + '</span></div></div>';
}
function rigaPl(p) {
  var n = M.brani ? braniPl(p).length : p.k.length;
  return '<div class="riga" data-a="musApri" data-t="playlist" data-v="' + esc(p.id) + '"><span class="mus-ic">' + I('coda', 24) + '</span>' +
    '<div class="t"><b>' + esc(p.nome) + '</b><span>' + n + ' ' + (n === 1 ? T('brano') : T('brani')) + '</span></div></div>';
}
/* pagina interna (album, artista, cartella, playlist…): testa con freccia e nome, come la pagina di un podcast */
function testaSottoM(nome, extra) {
  return '<div class="testa testa-sotto"><button class="indietro" data-a="musSu">' + I('indietroFreccia', 24, 2.2) + '</button><h1>' + esc(nome) + '</h1><span class="spazio"></span>' + (extra || '') + '</div>';
}
function totale(l) { return durataBreve(l.reduce(function (s, b) { return s + (b.dur || 0); }, 0)); }
function pagSottoM(s, m) {
  if (s.t === 'controlla') return pagControlla();
  if (s.t === 'album') {
    var a = M.album[s.v]; if (!a) return testaSottoM(T('Album')) + vuotoM(T('Nessun brano'));
    return testaSottoM('', '<button class="tb" data-a="metaAlbMenu" data-id="' + esc(a.id) + '">' + I('altro', 20) + '</button>') + '<div class="mus-testa"><div class="c">' + copAlb(a.id, a.nome) + '</div><div class="t"><b>' + esc(a.nome) + '</b><span>' +
      esc([a.artista, a.anno || '', a.brani.length + ' ' + (a.brani.length === 1 ? T('brano') : T('brani')), totale(a.brani)].filter(Boolean).join(' · ')) + '</span>' +
      (a.fix ? '<small class="mus-corr">' + I('spunta', 13, 2.6) + T('Dati corretti') + '</small>' : '') + '</div></div>' +
      tastiLista(a.brani.length) + righeBrani(a.brani, 'album');
  }
  if (s.t === 'artista') {
    var ar = M.artisti[s.v]; if (!ar) return testaSottoM(T('Artisti')) + vuotoM(T('Nessun brano'));
    return testaSottoM(ar.nome) + tastiLista(ar.brani.length) + righeBrani(ar.brani, 'artista');
  }
  if (s.t === 'cartella') {
    var c = M.cartelle[s.v]; if (!c) return testaSottoM(T('Cartelle')) + vuotoM(T('Nessun brano'));
    return testaSottoM(ultimaParte(c.k)) + tastiLista(c.brani.length) + righeBrani(c.brani, '');
  }
  var p = S.playlist[s.v]; if (!p) return testaSottoM(T('Playlist')) + vuotoM(T('Playlist eliminata'));
  var l = braniPl(p);
  return testaSottoM(p.nome, '<button class="tb" data-a="musPlMenu" data-id="' + esc(s.v) + '">' + I('altro', 20) + '</button>') +
    (l.length ? tastiLista(l.length) + righeBrani(l, 'pl') : vuotoM(T('Playlist vuota')));
}
function risMusicaHtml() {
  if (!M.q.trim()) return '';
  var l = risultatiM();
  return l.length ? righeBrani(l, '') : vuotoM(T('Nessun brano'));
}
var cercaMusicaRimbalzo = rimbalzo(function () { var c = $('#ris-m'); if (c && M.f === 'cerca') { M.quante = 150; c.innerHTML = risMusicaHtml(); } }, 200);
function collegaMusica(fuoco) {
  var c = $('#campo-mus'); if (!c) return;
  c.addEventListener('input', function () { M.q = c.value; cercaMusicaRimbalzo(); });
  c.addEventListener('keydown', function (e) { if (e.key === 'Enter') c.blur(); });
  if (fuoco) setTimeout(function () { c.focus(); }, 60);
}
/* indietro: si torna esattamente dove si era (scorrimento e brani già caricati) */
function musicaIndietro() { // tasto indietro di Android; true = gestito
  if (!inMusica() || V.scheda !== 'libreria') return false;
  var x = null;
  if (M.pila.length) x = M.pila.pop();
  else if (M.f === 'cerca') { M.f = M.fPrima || 'album'; x = M.scF[M.f] || null; }
  else return false;
  M.quante = x && x.quante || 150; V.anim = 'indietro'; render(); vista.scrollTop = x && x.torna || 0;
  return true;
}
function apriM(t, v) {
  var sopra = { t: t, v: v, torna: vista.scrollTop, quante: M.quante };
  if (!M.pila.length) M.scF[M.f] = { torna: vista.scrollTop, quante: M.quante };
  M.pila.push(sopra); M.quante = 150; V.anim = 'avanti'; render(); vista.scrollTop = 0;
}
function foglioPl(brani) {
  window._musPlB = brani;
  apriFoglio('<h2>' + T('Aggiungi a una playlist') + '</h2><div class="menu-v">' + elencoPl().map(function (p) {
    return '<button data-a="musInPlV" data-id="' + esc(p.id) + '">' + I('coda', 22) + '<span>' + esc(p.nome) + '<small>' + p.k.length + ' ' + (p.k.length === 1 ? T('brano') : T('brani')) + '</small></span></button>';
  }).join('') + '<button data-a="musNuovaPl" data-agg="1">' + I('piu', 22) + T('Nuova playlist') + '</button></div>');
}

/* ---------- azioni (aggiunte ad AZ da app.js) ---------- */
var AZM = {
  musFiltro: function (el) {
    var v = el.dataset.v, prima = M.f;
    if (!M.pila.length) M.scF[prima] = { torna: vista.scrollTop, quante: M.quante };
    if (v === 'cerca' && prima !== 'cerca') M.fPrima = prima;
    var x = v !== prima && v !== 'cerca' ? M.scF[v] : null; // ogni scheda ricorda il suo punto
    M.f = v; M.pila = []; M.quante = x && x.quante || 150;
    var c = $('#chips-m'), sc = c ? c.scrollLeft : 0;
    render(); vista.scrollTop = x && x.torna || 0;
    c = $('#chips-m'); if (c) c.scrollLeft = sc;
  },
  musSu: function () { musicaIndietro(); },
  cartPagina: function () { var go = function () { if (V.scheda !== 'libreria' || V.pila.length) vaiScheda('libreria'); if (M.f === 'cerca') M.f = 'album'; if (!(sottoM() && sottoM().t === 'scegliCart')) apriM('scegliCart', ''); }; if (foglioAperto) chiudiFoglio().then(go); else go(); },
  cartApri: function (el) { var p = el.dataset.p, a = M.cartAperte || (M.cartAperte = {}); a[p] = !a[p]; render(); },
  cartScegli: function (el) {
    var p = el.dataset.p, n = alberoCart()[p]; if (!n) return;
    cambiaCart(p, statoCart(n) !== 'on'); rileggiScelte();
  },
  cartTutte: function (el) { cambiaCart('', !!el.dataset.v); rileggiScelte(); },
  musAltri: function () { M.quante += 300; render(); },
  musAggiorna: function () { M.permesso = null; caricaLib(true); render(); },
  musPermesso: function () {
    Musica.permesso(true).then(function (si) {
      if (!si) { M.rifiuti++; render(); return; }
      M.permesso = true; caricaLib(true); render();
    });
  },
  musImpostazioni: function () { Musica.impostazioni(); },
  musApri: function (el) {
    var t = el.dataset.t, v = el.dataset.v;
    if ($('#lettore').classList.contains('aperto')) { S.imp.sezione = 'musica'; salvaStato(); chiudiStrato('lettore').then(function () { vaiScheda('libreria'); M.pila = []; apriM(t, v); }); return; }
    if (foglioAperto) chiudiFoglio().then(function () { apriM(t, v); }); else apriM(t, v);
  },
  musTocco: function (el) {
    var l = listaAttuale(), i = +el.dataset.i, b = l[i]; if (!b) return;
    if (suonaBrano(b.id) && S.musicaOra.ids.length === l.length) { ppMusica(); return; }
    suonaMusica(l, i);
  },
  musTutti: function (el) { var l = listaAttuale(); if (l.length) suonaMusica(l, null, { casuale: !!el.dataset.casuale }); },
  musAltro: function (el) {
    var i = +el.dataset.i, b = listaAttuale()[i]; if (!b) return;
    var s = sottoM(), inPl = s && s.t === 'playlist';
    window._musB = { b: b, i: i, pl: inPl ? s.v : null, ki: inPl ? M.plIdx[i] : -1 };
    apriFoglio('<h2>' + esc(b.titolo) + '</h2><div class="sotto">' + esc(nomeArtista(b)) + '</div><div class="menu-v">' +
      (S.musicaOra && M.nativo && !suonaBrano(b.id) ? '<button data-a="musDopo">' + I('coda', 22) + T('Riproduci dopo') + '</button>' : '') +
      '<button data-a="musInPl">' + I('piu', 22) + T('Aggiungi a una playlist') + '</button>' +
      (s && s.t === 'album' ? '' : '<button data-a="musApri" data-t="album" data-v="' + esc(b.alb) + '">' + I('nota', 22) + T('Vai all\'album') + '</button>') +
      (s && s.t === 'artista' ? '' : '<button data-a="musApri" data-t="artista" data-v="' + esc(b.artista.toLowerCase()) + '">' + I('mic', 22) + T('Vai all\'artista') + '</button>') +
      '<button data-a="metaModifica">' + I('matita', 22) + T('Modifica dati') + '</button>' +
      (b.fix ? '<button data-a="metaOrigBrano">' + I('indietroBase', 22) + T('Dati originali') + '</button>' : '') +
      (inPl ? '<button class="rosso" data-a="musTogliPl">' + I('cestino', 22) + T('Togli dalla playlist') + '</button>' : '') + '</div>');
  },
  musDopo: function () {
    var x = window._musB, mo = S.musicaOra; if (!x || !mo) return;
    chiudiFoglio().then(function () {
      Lettore.musicaAggiungi([voceLettore(x.b)], true);
      mo.ids.splice(mo.i + 1, 0, x.b.id); salvaStato();
      toast(T('Dopo questo brano'));
    });
  },
  musInPl: function () { var x = window._musB; if (!x) return; chiudiFoglio().then(function () { foglioPl([x.b]); }); },
  musPlOra: function () { var b = branoOra(); if (b && M.perId[b.id]) foglioPl([M.perId[b.id]]); else if (b) caricaLib().then(function () { if (M.perId[b.id]) foglioPl([M.perId[b.id]]); }); },
  musInPlV: function (el) { var id = el.dataset.id, l = window._musPlB || []; chiudiFoglio().then(function () { aggiungiAPl(id, l); if (inMusica()) render(); }); },
  musNuovaPl: function (el) {
    var agg = el.dataset.agg ? window._musPlB || [] : [];
    (foglioAperto ? chiudiFoglio() : Promise.resolve()).then(function () { return nuovaPlaylist(agg); }).then(function (id) {
      if (!id) return;
      if (agg.length) toast(T('Aggiunto a') + ' ' + S.playlist[id].nome);
      if (inMusica() && V.scheda === 'libreria' && !$('#lettore').classList.contains('aperto')) render();
    });
  },
  musTogliPl: function () {
    var x = window._musB, p = x && S.playlist[x.pl]; if (!p || x.ki < 0) return;
    chiudiFoglio().then(function () {
      var k = p.k.splice(x.ki, 1)[0]; salvaStato(); render();
      toastAzione(T('Tolto dalla playlist'), T('Annulla'), function () { p.k.splice(x.ki, 0, k); salvaStato(); render(); });
    });
  },
  musPlMenu: function (el) {
    var id = el.dataset.id, p = S.playlist[id]; if (!p) return;
    window._musPl = id;
    apriFoglio('<h2>' + esc(p.nome) + '</h2><div class="menu-v"><button data-a="musPlRinomina">' + I('matita', 22) + T('Rinomina') + '</button>' +
      '<button class="rosso" data-a="musPlElimina">' + I('cestino', 22) + T('Elimina playlist') + '</button></div>');
  },
  musPlRinomina: function () {
    var p = S.playlist[window._musPl]; if (!p) return;
    chiudiFoglio().then(function () { return chiediTesto(T('Rinomina'), p.nome, T('Salva')); }).then(function (n) { if (n) { p.nome = n; salvaStato(); render(); } });
  },
  musPlElimina: function () {
    var id = window._musPl, p = S.playlist[id]; if (!p) return;
    chiudiFoglio().then(function () { return conferma(T('Eliminare la playlist?') + ' ' + T('I brani restano sul telefono') + '.', T('Elimina'), true); }).then(function (si) {
      if (!si) return;
      delete S.playlist[id]; salvaStato();
      var s = sottoM(); if (s && s.t === 'playlist' && s.v === id) M.pila.pop();
      render();
    });
  },
  musCasuale: function () {
    var mo = S.musicaOra; if (!mo) return;
    mo.casuale = !mo.casuale; salvaStato(); Lettore.musicaModo(mo.casuale, mo.ripeti); renderLettore();
    toast(mo.casuale ? T('Casuale') : T('In ordine'));
  },
  musRipeti: function () {
    var mo = S.musicaOra; if (!mo) return;
    mo.ripeti = { no: 'tutti', tutti: 'uno', uno: 'no' }[mo.ripeti || 'no']; salvaStato(); Lettore.musicaModo(mo.casuale, mo.ripeti); renderLettore();
    toast({ no: T('Ripetizione spenta'), tutti: T('Ripeti tutto'), uno: T('Ripeti il brano') }[mo.ripeti]);
  },
  musPrec: function () { if (M.nativo) Lettore.musicaPasso(-1); else riprendiMusica(0); },
  musSucc: function () { if (M.nativo) Lettore.musicaPasso(1); else riprendiMusica(0); },
  musInAscolto: function () {
    var mo = S.musicaOra; if (!mo) return;
    caricaLib().then(function () {
      apriFoglio('<h2>' + T('In ascolto') + '</h2><div class="sotto">' + esc(mo.da || '') + (mo.casuale ? ' · ' + T('casuale') : '') + '</div><div class="menu-v mus-elenco">' + mo.ids.slice(0, 500).map(function (id, i) {
        var b = M.perId[id]; if (!b) return '';
        return '<button data-a="musVaiI" data-i="' + i + '"' + (i === mo.i ? ' class="ora"' : '') + '><span>' + esc(b.titolo) + '<small>' + esc(nomeArtista(b)) + '</small></span>' + (i === mo.i ? '<span class="dx">' + I('play', 16) + '</span>' : '') + '</button>';
      }).join('') + '</div>', function (f) { var o = $('.ora', f); if (o) setTimeout(function () { o.scrollIntoView({ block: 'center' }); }, 30); });
    });
  },
  musVaiI: function (el) {
    var i = +el.dataset.i;
    chiudiFoglio().then(function () { if (M.nativo) Lettore.musicaVai(i); else { S.musicaOra.i = i; riprendiMusica(0); } });
  }
};
