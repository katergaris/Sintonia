/* Sezione Musica: brani salvati sul telefono (MediaStore) per album, artista, cartella e playlist.
   L'elenco in ascolto lo gestisce Media3 (avanti, indietro, casuale, ripetizione anche da cuffie e notifica). */
'use strict';

/* ---------- libreria (solo in memoria: si rilegge dal telefono) ---------- */
var M = {
  brani: null, perId: {}, perChiave: {}, album: {}, artisti: {}, cartelle: {},
  car: false, ko: false, permesso: null, rifiuti: 0, prom: null,
  f: 'album', pila: [], q: '', quante: 150,
  cop: {}, copFile: {}, copCoda: [], tCop: null, copCodaB: [], tCopB: null, copMia: {}, copFileMio: {}, grezzi: null, albK: {}, perK0: {},
  pos: 0, dur: 0, nativo: false, salvato: 0, plIdx: [], scF: {}, fPrima: 'album', generi: {}, ver: 0, cacheOrd: {}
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
    cart: String(x.cartella || '').replace(/\/+$/, ''), gen: genereDa(x.genere), agg: x.aggiunto || 0, copB: f && f.cop || '',
    url: x.url || (NATIVO ? 'content://media/external/audio/media/' + x.id : '/prove/dati/a' + (x.id % 2 + 1) + '.wav')
  };
}
function genereDa(g) { g = String(g || '').split(/\s*;\s*/)[0].trim(); return /^\(?\d+\)?$/.test(g) || /^<?unknown>?$/i.test(g) ? '' : g; }
/* Brani senza un album vero: Android, se manca il tag, usa come album il nome della cartella ("Music", "Download").
   Un "album" così, con tanti artisti diversi, non è un album: i suoi brani vanno tra i brani sciolti, ognuno con la sua copertina. */
var CARTELLE_COMUNI = /^(music|musica|musique|musik|música|download|downloads|scaricati|audio|audios|mp3|songs|canzoni|brani|media|sounds|recordings|registrazioni|telegram audio|whatsapp audio|bluetooth|snaptube|youtube)$/i;
function segnaSciolti(l) {
  var gruppi = {};
  l.forEach(function (b) { (gruppi[b.alb] || (gruppi[b.alb] = [])).push(b); });
  Object.keys(gruppi).forEach(function (k) {
    var g = gruppi[k], nome = String(g[0].o.album || '').trim(), art = {}, uguale = 0, senzaN = 0;
    g.forEach(function (b) { art[kArtista(b.o.artista)] = 1; if (!b.o.n) senzaN++; if (nome && nome.toLowerCase() === ultimaParte(b.cart).toLowerCase()) uguale++; });
    // album = nome della cartella: è finto se la cartella ha un nome generico ("Music", "Audio"…) oppure se i brani sono di
    // tanti artisti e quasi tutti senza numero di traccia (scaricati da YouTube e simili). Un album vero in Music/Artista/Album
    // ha i numeri di traccia, anche se è una compilation o ha brani in collaborazione.
    var finto = !nome || uguale === g.length && (CARTELLE_COMUNI.test(nome) || Object.keys(art).length >= 3 && senzaN >= g.length * 0.8);
    if (!finto) return;
    g.forEach(function (b) {
      var f = S.musicaFix[b.k0];
      // album trovato (o scritto a mano) per questo brano: va nel suo album vero, raccolto dall'app
      if (f && f.album) { b.alb = 'v' + hash((f.album + '|' + (f.artista || b.o.artista)).toLowerCase()); b.virt = true; b.album = f.album; return; }
      b.sciolto = true; b.album = ''; b.alb = 'sciolti';
    });
  });
}
/* separatori scelti in Altro (predefiniti: ; / e feat.); "Simon & Garfunkel" resta intero se & non è scelto */
var SEP_M = [['feat', 'feat. / ft.'], [';', ';'], ['/', '/'], [',', ','], ['&', '&'], ['x', 'x / vs.']];
function sepScelti() { return S.imp.musSep || ['feat', ';', '/']; }
function dividiArtisti(s) {
  s = String(s || '').trim(); if (!s) return [];
  var sc = sepScelti(), parti = [s];
  function taglia(re) { var l = []; parti.forEach(function (p) { l = l.concat(p.split(re)); }); parti = l; }
  if (sc.indexOf('feat') >= 0) taglia(/\s*[([]?\b(?:feat\.?|ft\.?|featuring)\s+/i);
  if (sc.indexOf('x') >= 0) taglia(/\s+(?:x|vs\.?)\s+/i);
  if (sc.indexOf(';') >= 0) taglia(/\s*;\s*/);
  if (sc.indexOf('/') >= 0) taglia(/\s*\/\s*/);
  if (sc.indexOf(',') >= 0) taglia(/\s*,\s*/);
  if (sc.indexOf('&') >= 0) taglia(/\s*&\s*/);
  var visti = {};
  return parti.map(function (p) { return p.replace(/[)\]]\s*$/, '').replace(/^\s*[&,]\s*/, '').trim(); }).filter(function (p) { var k = p.toLowerCase(); if (!p || visti[k]) return false; visti[k] = 1; return true; });
}
function kArtista(nome) { var l = dividiArtisti(nome); return (l[0] || '').toLowerCase(); }
/* tipo dell'album: dai cataloghi se l'album è stato riconosciuto, altrimenti dedotto da nome, brani e durata */
var TIPI_M = [['album', 'Album', 'Album'], ['ep', 'EP', 'EP'], ['singolo', 'Singolo', 'Singoli'], ['compilation', 'Compilation', 'Compilation'], ['live', 'Live', 'Live'], ['remix', 'Remix', 'Remix'], ['colonna', 'Colonna sonora', 'Colonne sonore'], ['mixtape', 'Mixtape', 'Mixtape'], ['demo', 'Demo', 'Demo'], ['djmix', 'DJ mix', 'DJ mix']];
function tipoAlbum(a) {
  var c = S.musicaAlb[a.k0]; if (c && c.tipo) return c.tipo;
  if (a.sciolti || a.virt) return 'album';
  var n = a.nome || '';
  if (/\b(live|dal vivo|unplugged|in concerto|in concert)\b/i.test(n)) return 'live';
  if (/\bremix(es|ed)?\b/i.test(n)) return 'remix';
  if (/\b(soundtrack|o\.?s\.?t\.?|colonna sonora|bande originale)\b/i.test(n)) return 'colonna';
  if (a.artista === T('Artisti vari')) return 'compilation';
  if (/ - single$|\(single\)/i.test(n) || a.brani.length <= 3 && (a.dur || 0) < 1800) return 'singolo';
  if (/ - ep$|\bEP\b/.test(n) || a.brani.length <= 6 && (a.dur || 0) < 1800) return 'ep';
  return 'album';
}
function nomeTipo(t, plurale) { var x = TIPI_M.find(function (q) { return q[0] === t; }) || TIPI_M[0]; return T(plurale ? x[2] : x[1]); }
function chiaveB(b) { return (b.artista + '|' + b.titolo).toLowerCase(); } // le playlist valgono anche su un altro telefono
function chiaveBO(b) { return (b.o.artista + '|' + b.o.titolo).toLowerCase(); } // stessa chiave con i dati del file
function perTraccia(a, b) { return a.disco - b.disco || a.n - b.n || confr(a.titolo, b.titolo); }
function nomeArtista(b) { return b.artista || T('Artista sconosciuto'); }
function indicizza(l) {
  l.sort(function (a, b) { return confr(a.titolo, b.titolo); });
  M.brani = l; M.perId = {}; M.perChiave = {}; M.album = {}; M.artisti = {}; M.cartelle = {}; M.albK = {}; M.perK0 = {}; M.generi = {}; M.ver = (M.ver || 0) + 1; M.cacheOrd = {};
  segnaSciolti(l);
  l.forEach(function (b) {
    M.perId[b.id] = b; M.perK0[b.k0] = b;
    if (!M.perChiave[chiaveB(b)]) M.perChiave[chiaveB(b)] = b;
    if (!M.perChiave[chiaveBO(b)]) M.perChiave[chiaveBO(b)] = b;
    var a = M.album[b.alb] || (M.album[b.alb] = { id: b.alb, nome: b.sciolto ? T('Brani senza album') : b.album || T('Senza album'), conta: {}, brani: [], anno: 0, sciolti: !!b.sciolto });
    a.brani.push(b); a.conta[b.artista] = (a.conta[b.artista] || 0) + 1; if (b.anno > a.anno) a.anno = b.anno;
    a.dur = (a.dur || 0) + (b.dur || 0); if (b.agg > (a.agg || 0)) a.agg = b.agg;
    // più artisti nello stesso campo ("A; B", "A feat. B"…): il brano va sotto ognuno (Auxio)
    b.artisti = dividiArtisti(b.artista); b.kArt = (b.artisti[0] || '').toLowerCase();
    (b.artisti.length ? b.artisti : ['']).forEach(function (nome, ix) {
      var k = nome.toLowerCase(), ar = M.artisti[k] || (M.artisti[k] = { k: k, nome: nome || T('Artista sconosciuto'), brani: [], album: {}, dur: 0 });
      ar.brani.push(b); ar.album[b.alb] = 1; ar.dur += b.dur || 0; if (ix) ar.ospite = (ar.ospite || 0) + 1;
    });
    var gk = b.gen.toLowerCase(), ge = M.generi[gk] || (M.generi[gk] = { k: gk, nome: b.gen || T('Genere sconosciuto'), brani: [], dur: 0 });
    ge.brani.push(b); ge.dur += b.dur || 0;
    (M.cartelle[b.cart] || (M.cartelle[b.cart] = { k: b.cart, brani: [] })).brani.push(b);
  });
  Object.keys(M.album).forEach(function (k) {
    var a = M.album[k], art = Object.keys(a.conta), ao = {};
    a.brani.sort(a.sciolti ? function (x, y) { return confr(chiaveNome(x.titolo), chiaveNome(y.titolo)); } : perTraccia);
    art.sort(function (x, y) { return a.conta[y] - a.conta[x]; });
    a.artista = art.length > 2 ? T('Artisti vari') : art[0] || T('Artista sconosciuto');
    // chiave stabile con i dati del file: vale anche dopo una nuova lettura o su un altro telefono
    a.brani.forEach(function (b) { ao[b.o.artista] = (ao[b.o.artista] || 0) + 1; });
    a.oAlbum = a.sciolti ? '' : a.brani[0].virt ? a.brani[0].album : a.brani[0].o.album; a.virt = !!a.brani[0].virt; a.oArtista = Object.keys(ao).sort(function (x, y) { return ao[y] - ao[x]; })[0] || '';
    a.k0 = chiaveAlbum(a.oAlbum, a.oArtista); M.albK[a.k0] = a;
    a.fix = a.brani.some(function (b) { return b.fix; }) || !!(S.musicaAlb[a.k0] && S.musicaAlb[a.k0].cop);
    if (S.musicaAlb[a.k0] && S.musicaAlb[a.k0].cop) assicuraCopMia(a);
  });
  Object.keys(M.artisti).forEach(function (k) { M.artisti[k].brani.sort(function (a, b) { return confr(a.album, b.album) || perTraccia(a, b); }); });
  Object.keys(M.generi).forEach(function (k) { M.generi[k].brani.sort(function (a, b) { return confr(chiaveNome(a.artista), chiaveNome(b.artista)) || confr(a.album, b.album) || perTraccia(a, b); }); });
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
    return '<div class="mc-r' + (st === 'off' ? ' via' : '') + '" style="--liv:' + liv + '">' +
      (fig ? '<button class="mc-ap' + (ap ? ' su' : '') + '" data-a="cartApri" data-p="' + esc(n.p) + '">' + I('giu', 18, 2.4) + '</button>' : '<span class="mc-ap"></span>') +
      '<button class="mc-t" data-a="' + (fig ? 'cartApri' : 'cartScegli') + '" data-p="' + esc(n.p) + '">' + I('cartella', 22) + '<span><b>' + esc(ultimaParte(n.p)) + '</b><small>' + n.n + ' ' + (n.n === 1 ? T('brano') : T('brani')) + '</small></span></button>' +
      '<button class="mc-c ' + st + '" data-a="cartScegli" data-p="' + esc(n.p) + '">' + (st === 'on' ? I('spunta', 18, 3) : st === 'parte' ? '<i></i>' : '') + '</button></div>' +
      (ap ? n.figli.map(function (f) { return riga(f, liv + 1); }).join('') : '');
  }
  return h + '<div class="mus-tasti"><button class="btn' + (tutti === 'on' ? '' : ' l') + '" data-a="cartTutte" data-v="1">' + T('Tutte') + '</button><button class="btn' + (tutti === 'off' ? '' : ' l') + '" data-a="cartTutte" data-v="">' + T('Nessuna') + '</button></div>' +
    '<div class="mc-albero">' + cima.map(function (n) { return riga(n, 0); }).join('') + '</div>';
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
/* copertina di un singolo brano sciolto: quella scelta nell'app, se c'è, altrimenti l'immagine dentro il file */
function chiaveCopB(b) { return 'b' + b.id.slice(1); }
function chiediCopB(k) {
  if (M.cop[k] !== undefined || M.copCodaB.indexOf(k) >= 0) return;
  M.copCodaB.push(k);
  clearTimeout(M.tCopB);
  M.tCopB = setTimeout(function () {
    var ks = M.copCodaB.splice(0, 60);
    ks.forEach(function (x) { M.cop[x] = ''; });
    Musica.copertine([], ks.map(function (x) { return +x.slice(1); }), true).then(function (r) {
      ks.forEach(function (x) {
        var f = r[x] || ''; M.copFile[x] = f;
        M.cop[x] = f && NATIVO && window.Capacitor && Capacitor.convertFileSrc ? Capacitor.convertFileSrc(f) : '';
        if (M.cop[x] && !(M.copMia[x] && M.copMia[x].src)) mostraCop(x, M.cop[x]);
      });
    }, function () {});
    if (M.copCodaB.length) chiediCopB(M.copCodaB.pop());
  }, 40);
}
function assicuraCopB(b) {
  var k = chiaveCopB(b), u = b.copB;
  if (!u || M.copMia[k] && M.copMia[k].da === u) return;
  M.copMia[k] = { da: u, src: NATIVO ? '' : u };
  if (!NATIVO) return;
  Scarichi.copertina('mb' + hash(b.k0 + '|' + u), u).then(function (r) {
    if (!r || !r.file || !M.copMia[k] || M.copMia[k].da !== u) return;
    M.copMia[k].src = Capacitor.convertFileSrc(r.file); M.copFileMio[k] = r.file;
    mostraCop(k, M.copMia[k].src);
  }, function () {});
}
function copPer(b, singolo) { // copertina da mostrare per un brano (righe, mini lettore, lettore)
  if (!b.sciolto && !singolo && !(b.alb && b.alb.charAt(0) === 'v')) return copAlb(b.alb, b.album);
  var k = chiaveCopB(b);
  if (b.copB) assicuraCopB(b);
  var mia = M.copMia[k], src = mia && mia.src || M.cop[k];
  if (M.cop[k] === undefined) chiediCopB(k);
  return '<div class="cop" data-alb="' + k + '" style="--c:' + coloreR(b.titolo || '?') + '"><span class="ini">' + esc(iniziali(b.titolo || '?')) + '</span>' +
    (src ? '<img decoding="async" loading="lazy" src="' + esc(src) + '" onerror="this.className=\'rotta\'" alt="">' : '') + '</div>';
}
function fileCop(b) { if (!b.sciolto && !b.virt) return M.copFileMio[b.alb] || M.copFile[b.alb] || ''; var k = chiaveCopB(b); return M.copFileMio[k] || M.copFile[k] || ''; }
function mostraCop(id, src) {
  document.querySelectorAll('.cop[data-alb="' + id + '"]').forEach(function (c) {
    var im = c.querySelector('img');
    if (im) { im.src = src; im.className = ''; } else c.insertAdjacentHTML('beforeend', '<img decoding="async" src="' + esc(src) + '" onerror="this.className=\'rotta\'" alt="">');
  });
}
function copAlb(id, nome) {
  if (id.charAt(0) === 'v' && M.album[id]) { var al = M.album[id]; return copPer(al.brani.find(function (b) { return b.copB; }) || al.brani[0], true); }
  if (id === 'sciolti') return '<div class="cop" style="--c:' + coloreR('sciolti') + '"><span class="ini mus-sciolti">' + I('nota', 40, 1.6) + '</span></div>';
  var mia = M.copMia[id], src = mia && mia.src || M.cop[id];
  if (M.cop[id] === undefined) chiediCop(id);
  return '<div class="cop" data-alb="' + esc(id) + '" style="--c:' + coloreR(nome || '?') + '"><span class="ini">' + esc(iniziali(nome || '?')) + '</span>' +
    (src ? '<img decoding="async" loading="lazy" src="' + esc(src) + '" onerror="this.className=\'rotta\'" alt="">' : '') + '</div>';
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
  if (s && s.t === 'genere') return M.generi[s.v] ? M.generi[s.v].brani : [];
  if (s && s.t === 'playlist') return S.playlist[s.v] ? braniPl(S.playlist[s.v]) : [];
  if (M.f === 'cerca') return risultatiM();
  return braniOrdinati();
}
function nomeLista() {
  var s = sottoM();
  if (s && s.t === 'album') return M.album[s.v] ? M.album[s.v].nome : '';
  if (s && s.t === 'artista') return M.artisti[s.v] ? M.artisti[s.v].nome : '';
  if (s && s.t === 'cartella') return ultimaParte(s.v);
  if (s && s.t === 'genere') return M.generi[s.v] ? M.generi[s.v].nome : '';
  if (s && s.t === 'playlist') return S.playlist[s.v] ? S.playlist[s.v].nome : '';
  return M.f === 'cerca' ? M.q.trim() : T('Tutti i brani');
}
function ultimaParte(p) { var l = String(p || '').split('/').filter(Boolean); return l[l.length - 1] || T('Memoria del telefono'); }
function risultatiM() {
  var q = M.q.trim().toLowerCase(); if (!q || !M.brani) return [];
  return M.brani.filter(function (b) { return (b.titolo + ' ' + b.artista + ' ' + b.album).toLowerCase().indexOf(q) >= 0; });
}

/* ---------- riproduzione ---------- */
function infoB(b) { return { id: b.id, titolo: b.titolo, artista: b.artista, album: b.album, alb: b.alb, sciolto: b.sciolto, virt: b.virt, k0: b.k0, copB: b.copB }; }
function branoOra() { var mo = S.musicaOra; if (!mo) return null; var id = mo.ids[mo.i]; return M.perId[id] || (mo.att && mo.att.id === id ? mo.att : null); }
function suonaBrano(id) { var mo = S.musicaOra; return !!mo && mo.ids[mo.i] === id; }
function voceLettore(b) { return { id: b.id, url: b.url, titolo: b.titolo, artista: b.artista, album: b.album, img: fileCop(b) }; }
function suonaMusica(lista, i, opz) {
  opz = opz || {};
  if (!lista.length) return;
  var e = S.corrente && puntata(S.corrente);
  if (e && !altroOra()) salvaPuntata(e);
  S.radioOra = null; brano = ''; S.libroOra = null;
  if (V.timerEp) { V.timerEp = false; Lettore.timer(0, false); }
  var prima = S.musicaOra || {}, ripeti = prima.ripeti || 'no';
  var casuale = opz.casuale != null ? opz.casuale : S.imp.musRicordaCas !== false && !!prima.casuale;
  // casuale fatto dall'app: l'elenco viene rimescolato qui (brano scelto in testa), così la coda mostra l'ordine vero
  var orig = lista.slice(), l = lista.slice();
  if (opz.ordinata) { orig = opz.orig || null; }
  else if (casuale) {
    if (i == null) i = Math.floor(Math.random() * l.length);
    var cur = l[i], resto = l.slice(0, i).concat(l.slice(i + 1)); mescola(resto);
    l = [cur].concat(resto); i = 0; orig = orig.map(function (b) { return b.id; });
  } else { if (i == null) i = 0; orig = null; }
  var album = opz.album != null ? opz.album : !!(sottoM() && sottoM().t === 'album');
  S.musicaOra = { ids: l.map(function (b) { return b.id; }), orig: casuale ? orig : null, i: i, pos: opz.pos || 0, casuale: casuale, ripeti: ripeti, da: opz.da || nomeLista(), album: album, att: infoB(l[i]) };
  M.pos = opz.pos || 0; M.dur = l[i].dur || 0; M.nativo = false;
  playing = true; inCarica = true;
  salvaStato(); inviaOpzMusica();
  Lettore.caricaMusica({ elenco: l.map(voceLettore), indice: i, pos: opz.pos || 0, play: true, casuale: false, ripeti: ripeti })
    .then(function () { return Lettore.silenzi(false); })
    .catch(function (err) { playing = false; inCarica = false; aggiornaPlay(); toast(T('Riproduzione non riuscita')); console.error(err); });
  if (inMusica() && V.scheda === 'libreria' && !V.pila.length && !$('#lettore').classList.contains('aperto')) aggiornaMusica(); else render(); // elenchi lunghi: solo le righe cambiano
}
function mescola(l) { for (var k = l.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)), t = l[k]; l[k] = l[j]; l[j] = t; } return l; }
/* opzioni del lettore della musica (Altro → Musica), mandate alla parte nativa */
function inviaOpzMusica() {
  var rg = S.imp.musRg || 'no', mo = S.musicaOra;
  if (rg === 'dinamico') rg = mo && mo.album ? 'album' : 'brano'; // album se si ascolta un album intero
  Lettore.musicaOpzioni({ riavvolgi: S.imp.musRiavvolgi !== false, pausaRipeti: !!S.imp.musPausaRip, cuffie: !!S.imp.musCuffie, rg: rg, preamp: 0 });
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
    suonaMusica(lista, i, { pos: pos != null ? pos : mo.pos, da: mo.da, casuale: mo.casuale, ordinata: true, orig: mo.orig, album: mo.album });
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
  el.innerHTML = '<div class="mini' + (nuovo ? ' entra' : '') + '" data-a="apriLettore"><div class="c">' + copPer(b) + '</div><div class="t"><b>' + esc(b.titolo) + '</b><span>' + esc(nomeArtista(b)) + '</span></div>' +
    tastoMini() + '<button class="pp" data-a="pp" id="mini-pp">' + tastoPP(22) + '</button><i class="p" id="mini-p" style="width:' + (M.dur ? M.pos / M.dur * 100 : 0) + '%"></i></div>';
}
function tastoMini() { // tasto a scelta della mini barra (Auxio): successivo (predefinito), ripetizione o nessuno
  var a = S.imp.musMiniAz || 'succ', mo = S.musicaOra || {};
  if (a === 'succ') return '<button class="mini-az" data-a="musSucc">' + I('radioSucc', 26) + '</button>';
  if (a === 'ripeti') return '<button class="mini-az' + (mo.ripeti && mo.ripeti !== 'no' ? ' on' : '') + '" data-a="musRipeti">' + I(mo.ripeti === 'uno' ? 'ripeti1' : 'ripeti', 22) + '</button>';
  return '';
}
function lettoreMusica(el) {
  var b = branoOra(), mo = S.musicaOra;
  if (!b) { el.innerHTML = ''; return; }
  var perc = M.dur ? Math.min(100, M.pos / M.dur * 100) : 0, rip = mo.ripeti || 'no';
  var tm = V.timerFine ? Math.max(1, Math.ceil((V.timerFine - Date.now()) / 60000)) + '′' : '';
  el.innerHTML = '<button class="lt-giu" data-a="chiudiLettore">' + I('giu', 30, 2.2) + '</button>' +
    '<div class="lt-cop">' + copPer(b) + '</div>' +
    '<div class="lt-tit">' + esc(b.titolo) + '</div><div class="lt-pod" data-a="musApri" data-t="' + (b.sciolto ? 'artista' : 'album') + '" data-v="' + esc(b.sciolto ? b.kArt || kArtista(b.artista) : b.alb) + '">' + esc([nomeArtista(b), b.album].filter(Boolean).join(' · ')) + '</div>' +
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
  var ord = M.f !== 'cerca' && M.f !== 'preferiti' && !sottoM() && M.brani && M.brani.length; // i Preferiti hanno l'ordine scelto a mano
  return '<div class="testa"><button class="sw" data-a="sezioni">' + I('nota', 28, 1.8) + '<h1>' + T('Musica') + '</h1></button><span class="spazio"></span>' +
    (ord ? '<button class="tb" data-a="musOrdina">' + I('ordina', 22) + '</button>' : '') +
    '<button class="tb" data-a="musMenu">' + (M.car && M.brani ? '<div class="carica"></div>' : I('altro', 22)) + '</button></div>';
}

/* ---------- schede (nascondibili e riordinabili), ordinamento, lettere (modello Auxio) ---------- */
var SCHEDE_M = [['preferiti', 'Preferiti'], ['album', 'Album'], ['artisti', 'Artisti'], ['brani', 'Brani'], ['generi', 'Generi'], ['playlist', 'Playlist'], ['cartelle', 'Cartelle']];
function nomeSchedaM(k) { var x = SCHEDE_M.find(function (q) { return q[0] === k; }); return x ? T(x[1]) : k; }
function schedeM() { // [{k, on}] nell'ordine scelto
  var l = (S.imp.musSchede || []).filter(function (x) { return SCHEDE_M.some(function (q) { return q[0] === x.k; }); }).map(function (x) { return { k: x.k, on: x.on !== false }; });
  SCHEDE_M.forEach(function (q) { if (!l.some(function (x) { return x.k === q[0]; })) l.push({ k: q[0], on: true }); });
  return l;
}
function schedeVisibili() { // Preferiti solo se ce n'è almeno uno
  var l = schedeM().filter(function (x) { return x.on && (x.k !== 'preferiti' || S.ordineM.length); }).map(function (x) { return x.k; });
  return l.length ? l : ['album'];
}
function chipsMusica() {
  return '<div class="chips" id="chips-m">' + schedeVisibili().map(function (k) {
    return '<button class="chip' + (M.f === k && !M.pila.length ? ' on' : '') + '" data-a="musFiltro" data-v="' + k + '">' + nomeSchedaM(k) + '</button>';
  }).join('') + '</div>';
}
var ORD_M = {
  album: [['nome', 'Nome'], ['artista', 'Artista'], ['anno', 'Anno'], ['durata', 'Durata'], ['n', 'Numero di brani'], ['aggiunti', 'Data di aggiunta']],
  artisti: [['nome', 'Nome'], ['n', 'Numero di brani'], ['durata', 'Durata']],
  brani: [['nome', 'Titolo'], ['artista', 'Artista'], ['album', 'Album'], ['anno', 'Anno'], ['durata', 'Durata'], ['aggiunti', 'Data di aggiunta']],
  generi: [['nome', 'Nome'], ['n', 'Numero di brani'], ['durata', 'Durata']],
  playlist: [['nome', 'Nome'], ['n', 'Numero di brani']],
  cartelle: [['nome', 'Nome'], ['n', 'Numero di brani']]
};
function ordM(f) {
  var o = (S.imp.musOrd || {})[f] || {}, ok = (ORD_M[f] || []).some(function (x) { return x[0] === o.k; });
  return { k: ok ? o.k : 'nome', giu: !!o.giu };
}
/* ordinamento intelligente: senza articoli iniziali e simboli ("The Beatles" sotto B) */
var ARTICOLI = /^(the|an|il|lo|la|gli|le|el|los|las|les|der|die|das)\s+|^(l|dell|d)['’]\s*/i;
function chiaveNome(t) { t = String(t || '').trim(); if (S.imp.musIntell === false) return t; var c = t.replace(ARTICOLI, '').replace(/^[^\p{L}\p{N}]+/u, ''); return c || t; }
function valM(f, x, k) {
  if (k === 'nome') return f === 'brani' ? x.titolo : f === 'cartelle' ? ultimaParte(x.k) : x.nome;
  if (k === 'artista') return f === 'brani' ? nomeArtista(x) : x.artista;
  if (k === 'album') return x.album;
  if (k === 'anno') return x.anno || 0;
  if (k === 'durata') return x.dur || 0;
  if (k === 'n') return f === 'playlist' ? (M.brani ? braniPl(x).length : x.k.length) : x.brani.length;
  if (k === 'aggiunti') return x.agg || 0;
  return 0;
}
function ordinaM(l, f) {
  var o = ordM(f), testo = o.k === 'nome' || o.k === 'artista' || o.k === 'album', segno = o.giu ? -1 : 1;
  var v = l.map(function (x) { var y = valM(f, x, o.k); return { x: x, v: testo ? chiaveNome(y) : y, n: chiaveNome(valM(f, x, 'nome')) }; });
  v.sort(function (a, b) {
    var c = testo ? confr(a.v, b.v) : a.v - b.v;
    if (c) return c * segno;
    if (f === 'brani' && o.k === 'album') return perTraccia(a.x, b.x);
    return confr(a.n, b.n);
  });
  return v.map(function (q) { return q.x; });
}
function cache(f, fn) { // liste ordinate ricalcolate solo se cambiano libreria o ordinamento
  var o = ordM(f), firma = M.ver + '|' + o.k + '|' + o.giu + '|' + (S.imp.musIntell !== false);
  var c = M.cacheOrd[f]; if (c && c.firma === firma) return c.l;
  var l = fn(); M.cacheOrd[f] = { firma: firma, l: l }; return l;
}
function braniOrdinati() { return M.brani ? cache('brani', function () { return ordinaM(M.brani, 'brani'); }) : []; }
function lettera(f, x) { // per lo scorrimento veloce
  var k = ordM(f).k;
  if (k === 'anno') return String(valM(f, x, k) || '—');
  if (k !== 'nome' && k !== 'artista' && k !== 'album') return '';
  var c = chiaveNome(valM(f, x, k)).normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : /\d/.test(c) ? '#' : c || '#';
}
function dl(f, x) { var c = lettera(f, x); return c ? ' data-l="' + esc(c) + '"' : ''; }

function vuotoM(testo, tasti) { return '<div class="vuoto">' + I('nota', 48, 1.4) + '<span>' + testo + '</span>' + (tasti || '') + '</div>'; }
function pagMusica(m) {
  if (!M.avviata) { M.avviata = true; M.f = schedeVisibili()[0]; } // all'apertura: Preferiti se ce ne sono
  if (M.f !== 'cerca' && schedeVisibili().indexOf(M.f) < 0) M.f = schedeVisibili()[0];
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
  if (M.f === 'preferiti') return h + '<div class="griglia" id="griglia" data-trascina="libreria" style="grid-template-columns:repeat(' + m.n + ',1fr);grid-auto-rows:' + m.cw + 'px">' +
    S.ordineM.map(function (o) { return celVoce(o, m); }).join('') + '</div>';
  var fab = '<div class="fab-w"><button class="fab" data-a="musCasualeTutti" aria-label="' + T('Casuale') + '">' + I('mischia', 26, 2.2) + '</button></div>';
  if (M.f === 'album') return h + grigliaAlbum(cache('album', function () { // i brani senza album in fondo
    var l = ordinaM(Object.keys(M.album).map(function (k) { return M.album[k]; }), 'album');
    return l.filter(function (a) { return !a.sciolti; }).concat(l.filter(function (a) { return a.sciolti; }));
  }), m, true) + fab;
  if (M.f === 'artisti') return h + cache('artisti', function () { return ordinaM(Object.keys(M.artisti).map(function (k) { return M.artisti[k]; }), 'artisti'); }).map(rigaArtista).join('') + fab;
  if (M.f === 'generi') return h + cache('generi', function () { return ordinaM(Object.keys(M.generi).map(function (k) { return M.generi[k]; }), 'generi'); }).map(rigaGenere).join('') + fab;
  if (M.f === 'cartelle') return h + '<button class="voce cart-voce" data-a="cartPagina">' + I('cartella', 22) + '<span class="t">' + T('Cartelle della musica') + '</span><span class="v">' + (cartScelte() ? T('Scelte') : T('Tutte')) + '</span></button>' +
    cache('cartelle', function () { return ordinaM(Object.keys(M.cartelle).map(function (k) { return M.cartelle[k]; }), 'cartelle'); }).map(rigaCartella).join('') + fab;
  if (M.f === 'playlist') {
    var pl = ordinaM(elencoPl(), 'playlist');
    return h + (pl.length ? pl.map(rigaPl).join('') : vuotoM(T('Nessuna playlist'))) +
      '<button class="btn l" style="width:100%;margin-top:12px" data-a="musNuovaPl">' + I('piu', 20, 2.2) + ' ' + T('Nuova playlist') + '</button>' + fab;
  }
  var l = braniOrdinati();
  return h + righeBrani(l, '', true) + fab;
}
function tastiLista(n) {
  return n ? '<div class="mus-tasti"><button class="btn" data-a="musTutti">' + I('play', 18) + ' ' + T('Riproduci') + '</button><button class="btn l" data-a="musTutti" data-casuale="1">' + I('mischia', 18) + ' ' + T('Casuale') + '</button></div>' : '';
}
function righeBrani(l, modo, lettere) {
  var n = l.length; // sempre l'elenco completo (le righe fuori schermo non costano: content-visibility)
  return l.slice(0, n).map(function (b, i) { return rigaBrano(b, i, modo, lettere); }).join('') +
    (l.length > n ? '<button class="btn l" style="width:100%;margin-top:12px" data-a="musAltri">' + T('Altri') + ' ' + Math.min(300, l.length - n) + '</button>' : '');
}
function rigaBrano(b, i, modo, lettere) {
  var att = suonaBrano(b.id), sx = modo === 'album' && !b.sciolto ? '<span class="mus-n">' + (b.n || '') + '</span>' : '<div class="c">' + copPer(b) + '</div>';
  var sotto = modo === 'album' ? [b.artista] : modo === 'artista' ? [b.album] : [nomeArtista(b)];
  return '<div class="riga mus' + (att ? ' attuale' : '') + (att && playing ? ' inonda' : '') + '" data-a="musTocco" data-i="' + i + '" data-mid="' + b.id + '"' + (lettere ? dl('brani', b) : '') + '>' + sx +
    '<div class="t"><b>' + esc(b.titolo) + '</b><span>' + esc(sotto.concat([durata(b.dur)]).filter(Boolean).join(' · ')) + '</span></div>' + ONDE +
    '<button class="ib" data-a="musAltro" data-i="' + i + '">' + I('altro', 20) + '</button></div>';
}
function grigliaAlbum(l, m, lettere, oriz) {
  if (!l.length) return vuotoM(T('Nessun album'));
  return '<div class="mus-alb' + (oriz ? ' oriz' : '') + '"' + (oriz ? '' : ' style="grid-template-columns:repeat(' + Math.max(2, m.n - 1) + ',1fr)"') + '>' + l.map(function (a) {
    return '<div class="alb" data-a="musApri" data-t="album" data-v="' + esc(a.id) + '"' + (lettere ? dl('album', a) : '') + '><div class="c">' + copAlb(a.id, a.nome) + '</div>' +
      '<div class="alb-t"><div><b>' + esc(a.nome) + '</b><span>' + esc(a.artista) + '</span></div><button class="ib" data-a="musMenuEl" data-t="album" data-v="' + esc(a.id) + '">' + I('altro', 18) + '</button></div></div>';
  }).join('') + '</div>';
}
function contaBrani(n) { return n + ' ' + (n === 1 ? T('brano') : T('brani')); }
function rigaArtista(ar) {
  var na = Object.keys(ar.album).length;
  return '<div class="riga" data-a="musApri" data-t="artista" data-v="' + esc(ar.k) + '"' + dl('artisti', ar) + '><div class="c"><div class="mus-av" style="--c:' + coloreR(ar.nome) + '">' + esc(iniziali(ar.nome)) + '</div></div>' +
    '<div class="t"><b>' + esc(ar.nome) + '</b><span>' + na + ' ' + T('album') + ' · ' + contaBrani(ar.brani.length) + '</span></div>' +
    '<button class="ib" data-a="musMenuEl" data-t="artista" data-v="' + esc(ar.k) + '">' + I('altro', 20) + '</button></div>';
}
function rigaGenere(g) {
  return '<div class="riga" data-a="musApri" data-t="genere" data-v="' + esc(g.k) + '"' + dl('generi', g) + '><span class="mus-ic">' + I('nota', 24) + '</span>' +
    '<div class="t"><b>' + esc(g.nome) + '</b><span>' + contaBrani(g.brani.length) + ' · ' + durataBreve(g.dur) + '</span></div>' +
    '<button class="ib" data-a="musMenuEl" data-t="genere" data-v="' + esc(g.k) + '">' + I('altro', 20) + '</button></div>';
}
function rigaCartella(c) {
  var su = c.k.split('/').filter(Boolean).slice(0, -1).join('/');
  return '<div class="riga" data-a="musApri" data-t="cartella" data-v="' + esc(c.k) + '"' + dl('cartelle', c) + '><span class="mus-ic">' + I('cartella', 24) + '</span>' +
    '<div class="t"><b>' + esc(ultimaParte(c.k)) + '</b><span>' + esc([su, contaBrani(c.brani.length)].filter(Boolean).join(' · ')) + '</span></div>' +
    '<button class="ib" data-a="musMenuEl" data-t="cartella" data-v="' + esc(c.k) + '">' + I('altro', 20) + '</button></div>';
}
function rigaPl(p) {
  var n = M.brani ? braniPl(p).length : p.k.length;
  return '<div class="riga" data-a="musApri" data-t="playlist" data-v="' + esc(p.id) + '"' + dl('playlist', p) + '><span class="mus-ic">' + I('coda', 24) + '</span>' +
    '<div class="t"><b>' + esc(p.nome) + '</b><span>' + contaBrani(n) + '</span></div>' +
    '<button class="ib" data-a="musMenuEl" data-t="playlist" data-v="' + esc(p.id) + '">' + I('altro', 20) + '</button></div>';
}
/* pagina interna (album, artista, cartella, playlist…): testa con freccia e nome, come la pagina di un podcast */
function testaSottoM(nome, extra) {
  return '<div class="testa testa-sotto"><button class="indietro" data-a="musSu">' + I('indietroFreccia', 24, 2.2) + '</button><h1>' + esc(nome) + '</h1><span class="spazio"></span>' + (extra || '') + '</div>';
}
function menuTesta(t, v) { return '<button class="tb" data-a="musMenuEl" data-t="' + t + '" data-v="' + esc(v) + '">' + I('altro', 22) + '</button>'; }
function totale(l) { return durataBreve(l.reduce(function (q, b) { return q + (b.dur || 0); }, 0)); }
function pagSottoM(s, m) {
  if (s.t === 'controlla') return pagControlla();
  if (s.t === 'album') {
    var a = M.album[s.v]; if (!a) return testaSottoM(T('Album')) + vuotoM(T('Nessun brano'));
    var ka = kArtista(a.artista);
    return testaSottoM('', menuTesta('album', a.id)) + '<div class="mus-testa"><div class="c">' + copAlb(a.id, a.nome) + '</div><div class="t">' + (a.sciolti ? '' : '<small class="mus-tipo">' + nomeTipo(tipoAlbum(a)) + '</small>') + '<b>' + esc(a.nome) + '</b>' +
      (M.artisti[ka] ? '<span class="mus-art" data-a="musApri" data-t="artista" data-v="' + esc(ka) + '">' + esc(a.artista) + '</span>' : '<span>' + esc(a.artista) + '</span>') + '<span>' +
      esc([a.anno || '', contaBrani(a.brani.length), totale(a.brani)].filter(Boolean).join(' · ')) + '</span>' +
      (a.fix ? '<small class="mus-corr">' + I('spunta', 13, 2.6) + T('Dati corretti') + '</small>' : '') + '</div></div>' +
      tastiLista(a.brani.length) + righeAlbum(a);
  }
  if (s.t === 'artista') {
    var ar = M.artisti[s.v]; if (!ar) return testaSottoM(T('Artisti')) + vuotoM(T('Nessun brano'));
    var alb = Object.keys(ar.album).map(function (k) { return M.album[k]; }).filter(function (a) { return a && !a.sciolti; }).sort(function (x, y) { return (y.anno || 0) - (x.anno || 0) || confr(x.nome, y.nome); });
    // album dell'artista raggruppati per tipo (Album, EP, Singoli, Compilation, Live…), poi le collaborazioni, poi i brani
    var suoi = {}, ospite = [];
    alb.forEach(function (a) { if (kArtista(a.artista) === ar.k) (suoi[tipoAlbum(a)] || (suoi[tipoAlbum(a)] = [])).push(a); else ospite.push(a); });
    var gruppi = TIPI_M.filter(function (x) { return suoi[x[0]]; }).map(function (x) { return '<h3 class="sez">' + nomeTipo(x[0], suoi[x[0]].length > 1) + '</h3>' + grigliaAlbum(suoi[x[0]], m, false, true); }).join('') +
      (ospite.length ? '<h3 class="sez">' + T('Compare in') + '</h3>' + grigliaAlbum(ospite, m, false, true) : '');
    return testaSottoM(ar.nome, menuTesta('artista', ar.k)) + '<div class="sotto mus-info">' + esc(contaBrani(ar.brani.length) + ' · ' + durataBreve(ar.dur)) + '</div>' + tastiLista(ar.brani.length) +
      (gruppi ? gruppi + '<h3 class="sez">' + T('Brani') + '</h3>' : '') + righeBrani(ar.brani, 'artista');
  }
  if (s.t === 'genere') {
    var g = M.generi[s.v]; if (!g) return testaSottoM(T('Generi')) + vuotoM(T('Nessun brano'));
    return testaSottoM(g.nome, menuTesta('genere', g.k)) + '<div class="sotto mus-info">' + esc(contaBrani(g.brani.length) + ' · ' + durataBreve(g.dur)) + '</div>' + tastiLista(g.brani.length) + righeBrani(g.brani, '');
  }
  if (s.t === 'cartella') {
    var c = M.cartelle[s.v]; if (!c) return testaSottoM(T('Cartelle')) + vuotoM(T('Nessun brano'));
    return testaSottoM(ultimaParte(c.k), menuTesta('cartella', c.k)) + tastiLista(c.brani.length) + righeBrani(c.brani, '');
  }
  var p = S.playlist[s.v]; if (!p) return testaSottoM(T('Playlist')) + vuotoM(T('Playlist eliminata'));
  var l = braniPl(p);
  return testaSottoM(p.nome, menuTesta('playlist', s.v)) +
    (l.length ? tastiLista(l.length) + righeBrani(l, 'pl') : vuotoM(T('Playlist vuota')));
}
/* brani dell'album, divisi per disco quando ce n'è più di uno */
function righeAlbum(a) {
  var dischi = {}; a.brani.forEach(function (b) { dischi[b.disco] = 1; });
  if (Object.keys(dischi).length < 2) return righeBrani(a.brani, 'album');
  var html = '', prima = null;
  a.brani.forEach(function (b, i) {
    if (b.disco !== prima) { prima = b.disco; html += '<h3 class="sez mus-disco">' + I('nota', 16) + ' ' + T('Disco') + ' ' + (b.disco || 1) + '</h3>'; }
    html += rigaBrano(b, i, 'album');
  });
  return html;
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

/* brani di un album, artista, genere, cartella o playlist */
function braniDi(t, v) {
  if (t === 'album') return M.album[v] ? M.album[v].brani : null;
  if (t === 'artista') return M.artisti[v] ? M.artisti[v].brani : null;
  if (t === 'genere') return M.generi[v] ? M.generi[v].brani : null;
  if (t === 'cartella') return M.cartelle[v] ? M.cartelle[v].brani : null;
  if (t === 'playlist') return S.playlist[v] ? braniPl(S.playlist[v]) : null;
  return null;
}
function nomeDi(t, v) { var x = t === 'album' ? M.album[v] : t === 'artista' ? M.artisti[v] : t === 'genere' ? M.generi[v] : t === 'playlist' ? S.playlist[v] : null; return x ? x.nome : ultimaParte(v); }
/* "riproduci da…" (Auxio): toccando un brano nella scheda Brani o nella ricerca, oppure dentro album, artista, genere… */
function daDove(l, i, b) {
  var s = sottoM(), regola = s ? (S.imp.musDaDett || 'mostrato') : (S.imp.musDaLib || 'mostrato');
  var altro = regola === 'tutti' ? braniOrdinati() : regola === 'album' ? braniDi('album', b.alb) : regola === 'artista' ? braniDi('artista', b.kArt) : regola === 'genere' ? braniDi('genere', b.gen.toLowerCase()) : null;
  if (regola === 'solo') return { l: [b], i: 0, da: b.titolo };
  if (altro && altro.length) { var j = altro.indexOf(b); if (j >= 0) return { l: altro, i: j, da: regola === 'tutti' ? T('Tutti i brani') : nomeDi(regola, regola === 'album' ? b.alb : regola === 'artista' ? b.kArt : b.gen.toLowerCase()) }; }
  return { l: l, i: i, da: nomeLista() };
}
/* "Riproduci dopo" e "Aggiungi alla coda"; se non suona niente, l'elenco parte */
function mettiInCoda(l, dopo) {
  var mo = S.musicaOra;
  if (!mo || !M.nativo && NATIVO) { suonaMusica(l, 0); return; }
  Lettore.musicaAggiungi(l.map(voceLettore), dopo);
  var ids = l.map(function (b) { return b.id; });
  if (dopo) mo.ids.splice.apply(mo.ids, [mo.i + 1, 0].concat(ids)); else mo.ids = mo.ids.concat(ids);
  salvaStato();
  toast(dopo ? (l.length === 1 ? T('Dopo questo brano') : l.length + ' ' + T('brani dopo questo')) : (l.length === 1 ? T('Aggiunto alla coda') : l.length + ' ' + T('brani aggiunti alla coda')));
}

/* ---------- scorrimento veloce con la lettera (elenchi lunghi della libreria, come Auxio) ---------- */
var FS = { el: null, presa: false, voci: null, tNasc: 0 };
function creaFs() {
  var el = FS.el = document.createElement('div');
  el.id = 'fs'; el.innerHTML = '<i class="fs-pol"></i><b class="fs-bolla"></b>';
  $('#app').appendChild(el);
  function y(ev) { var t = ev.touches ? ev.touches[0] : ev; return t.clientY; }
  function vai(cy) {
    var r = el.getBoundingClientRect(), f = Math.max(0, Math.min(1, (cy - r.top) / r.height));
    var max = vista.scrollHeight - vista.clientHeight; vista.scrollTop = f * max;
    var top = vista.scrollTop + 90, l = FS.voci, lo = 0, hi = l.length - 1, k = 0;
    while (lo <= hi) { var mid = (lo + hi) >> 1; if (l[mid].y <= top) { k = mid; lo = mid + 1; } else hi = mid - 1; }
    var b = el.querySelector('.fs-bolla'); b.textContent = l[k] ? l[k].c : ''; b.style.top = (f * r.height) + 'px';
    polFs();
  }
  function inizio(ev) {
    ev.preventDefault(); ev.stopPropagation();
    var vr = vista.getBoundingClientRect();
    FS.voci = [].map.call(vista.querySelectorAll('[data-l]'), function (n) { return { y: n.getBoundingClientRect().top - vr.top + vista.scrollTop, c: n.dataset.l }; });
    FS.presa = true; el.classList.add('presa', 'vivo'); vai(y(ev));
  }
  function muovi(ev) { if (!FS.presa) return; ev.preventDefault(); ev.stopPropagation(); vai(y(ev)); }
  function fine(ev) { if (!FS.presa) return; if (ev) ev.stopPropagation(); FS.presa = false; el.classList.remove('presa'); nascondiFs(); }
  el.addEventListener('touchstart', inizio, { passive: false });
  el.addEventListener('touchmove', muovi, { passive: false });
  el.addEventListener('touchend', fine); el.addEventListener('touchcancel', fine);
  el.addEventListener('pointerdown', function (ev) { if (ev.pointerType === 'touch') { ev.stopPropagation(); return; } el.setPointerCapture(ev.pointerId); inizio(ev); });
  el.addEventListener('pointermove', function (ev) { if (ev.pointerType !== 'touch') muovi(ev); });
  el.addEventListener('pointerup', function (ev) { if (ev.pointerType !== 'touch') fine(ev); });
  vista.addEventListener('scroll', function () { if (!el.classList.contains('on')) return; polFs(); el.classList.add('vivo'); nascondiFs(); }, { passive: true });
}
function polFs() {
  var el = FS.el, h = el.clientHeight, max = vista.scrollHeight - vista.clientHeight;
  el.querySelector('.fs-pol').style.transform = 'translateY(' + (max > 0 ? vista.scrollTop / max * (h - 44) : 0) + 'px)';
}
function nascondiFs() { clearTimeout(FS.tNasc); FS.tNasc = setTimeout(function () { if (!FS.presa && FS.el) FS.el.classList.remove('vivo'); }, 1400); }
function aggiornaFs() {
  var on = inMusica() && V.scheda === 'libreria' && !V.pila.length && !M.pila.length && M.f !== 'cerca' && vista.querySelectorAll('[data-l]').length > 30 && vista.scrollHeight > vista.clientHeight * 3;
  if (!FS.el) { if (!on) return; creaFs(); }
  FS.el.classList.toggle('on', on);
  if (!on) return;
  var r = vista.getBoundingClientRect(), a = $('#app').getBoundingClientRect();
  FS.el.style.top = (r.top - a.top + 84) + 'px'; FS.el.style.height = Math.max(120, r.height - 110) + 'px';
  polFs();
}

/* ---------- Preferiti: griglia personale come quella dei podcast (ordine libero, dimensioni, cartelle) ---------- */
function chiavePref(t, v) { if (t === 'album') return M.album[v] ? M.album[v].k0 : null; return v == null ? null : String(v); } // chiave stabile dopo una nuova lettura ('' = genere sconosciuto)
function idPref(t, k) { return 'M' + t.charAt(0) + hash(t + '|' + k); }
function inPref(t, v) { var k = chiavePref(t, v); return k !== null && !!S.prefM[idPref(t, k)]; }
function aggiungiPref(t, v) {
  var k = chiavePref(t, v); if (k === null) return false;
  var id = idPref(t, k); if (S.prefM[id]) return false;
  S.prefM[id] = { t: t, k: k, nome: nomeDi(t, v) };
  S.ordineM.push({ t: 'p', id: id, dim: '1' });
  salvaStato(); return true;
}
function togliPref(id) {
  delete S.prefM[id];
  S.ordineM = S.ordineM.filter(function (o) { return !(o.t === 'p' && o.id === id); });
  var c = cartellaDi(id); if (c) S.cartelle[c].pids = S.cartelle[c].pids.filter(function (x) { return x !== id; });
  salvaStato();
}
function prefMusica() { var l = []; S.ordineM.forEach(function (o) { if (o.t === 'p') l.push(o.id); else if (S.cartelle[o.id]) l = l.concat(S.cartelle[o.id].pids); }); return l.filter(function (id) { return S.prefM[id]; }); }
function valPref(id) { // {t, v, x} nella libreria di adesso, o null
  var p = S.prefM[id]; if (!p || !M.brani) return null;
  if (p.t === 'album') { var a = M.albK[p.k]; return a ? { t: 'album', v: a.id, x: a } : null; }
  var x = p.t === 'artista' ? M.artisti[p.k] : p.t === 'genere' ? M.generi[p.k] : p.t === 'playlist' ? S.playlist[p.k] : p.t === 'cartella' ? M.cartelle[p.k] : null;
  return x ? { t: p.t, v: p.k, x: x } : null;
}
function copPref(id, senzaNome) {
  var p = S.prefM[id], r = valPref(id), dentro;
  if (r && r.t === 'album') dentro = copAlb(r.v, r.x.nome);
  else { var l = r ? braniDi(r.t, r.v) || [] : []; dentro = l[0] ? copPer(l[0]) : '<div class="cop" style="--c:' + coloreR(p.nome) + '"><span class="ini">' + esc(iniziali(p.nome)) + '</span></div>'; }
  if (senzaNome) return dentro; // 2×2 e 2×1: copertina come quella dei podcast, il nome è nel testo accanto
  var nome = p.t === 'album' ? '' : '<span class="pref-n">' + I(p.t === 'artista' ? 'mic' : p.t === 'genere' ? 'nota' : p.t === 'playlist' ? 'coda' : 'cartella', 12, 2.4) + '<b>' + esc(p.nome) + '</b></span>';
  return '<div class="pref-c pref-' + p.t + '">' + dentro + nome + '</div>';
}
function celPref(o, m, k) {
  var p = S.prefM[o.id], r = valPref(o.id), fs = 'font-size:' + Math.round(m.cw / 5) + 'px';
  var base = '" data-k="' + k + '" data-lp="voce" data-a="musPrefApri" data-id="' + o.id + '">';
  var sotto = !r ? (M.brani ? T('Non trovato') : '') : r.t === 'album' ? r.x.artista : contaBrani((braniDi(r.t, r.v) || []).length);
  if (o.dim === '2' && m.n > 2) return '<div class="cel pod2" style="grid-column:span 2;grid-row:span 2;' + fs + base + copPref(o.id, true) + '<div class="vel"></div>' +
    '<div class="tx"><small>' + esc(String(sotto).toUpperCase()) + '</small><b>' + esc(p.nome) + '</b></div><button class="play-t" data-a="musPrefPlay" data-id="' + o.id + '">' + I('play', 22) + '</button></div>';
  if (o.dim === '21' && m.n > 2) return '<div class="cel" style="grid-column:span 2;' + fs + base + '<div class="pod21">' + copPref(o.id, true) + '<div class="tx"><b>' + esc(p.nome) + '</b><span>' + esc(sotto) + '</span></div></div></div>';
  return '<div class="cel" style="' + fs + base + copPref(o.id) + '</div>';
}

/* ---------- coda (modello Auxio): brani passati sbiaditi, maniglia per spostare, scorrimento di lato per togliere ---------- */
function htmlCoda() {
  var mo = S.musicaOra;
  return '<h2>' + T('Coda') + '</h2><div class="sotto" id="coda-sotto">' + testoCoda() + '</div><div class="coda-m" id="coda-m">' + righeCoda() + '</div>';
}
function testoCoda() { var mo = S.musicaOra; return esc([mo.da || '', mo.casuale ? T('casuale') : '', contaBrani(mo.ids.length)].filter(Boolean).join(' · ')); }
function righeCoda() {
  var mo = S.musicaOra;
  return mo.ids.map(function (id, i) {
    var b = M.perId[id] || (mo.att && mo.att.id === id ? mo.att : { id: id, titolo: '?', artista: '', alb: '' });
    var ora = i === mo.i;
    return '<div class="cq' + (i < mo.i ? ' prima' : '') + (ora ? ' ora' : '') + '" data-i="' + i + '"><div class="c">' + copPer(b) + '</div>' +
      '<button class="t" data-a="musVaiI" data-i="' + i + '"><b>' + esc(b.titolo) + '</b><span>' + esc(nomeArtista(b)) + '</span></button>' +
      (ora ? '<span class="man">' + ONDE + '</span>' : '<span class="man" data-man="' + i + '">' + I('maniglia', 22) + '</span>') + '</div>';
  }).join('');
}
function aggiornaCoda() { var c = $('#coda-m'); if (!c) return; var f = $('#foglio'), sc = f.scrollTop; c.innerHTML = righeCoda(); $('#coda-sotto').textContent = testoCoda().replace(/&amp;/g, '&'); f.scrollTop = sc; }
function spostaInCoda(da, a) {
  var mo = S.musicaOra; if (da === a) return;
  var cur = mo.ids[mo.i], x = mo.ids.splice(da, 1)[0]; mo.ids.splice(a, 0, x);
  mo.i = mo.ids.indexOf(cur); if (mo.i < 0) mo.i = 0;
  if (M.nativo) Lettore.musicaSposta(da, a);
  salvaStato(); aggiornaCoda();
}
function togliDaCoda(i) {
  var mo = S.musicaOra; if (i === mo.i) return;
  var id = mo.ids.splice(i, 1)[0]; if (i < mo.i) mo.i--;
  if (M.nativo) Lettore.musicaTogli(i);
  salvaStato(); aggiornaCoda();
  toastAzione(T('Tolto dalla coda'), T('Annulla'), function () {
    var b = M.perId[id]; if (!b || !S.musicaOra) return;
    var j = Math.min(i, mo.ids.length); mo.ids.splice(j, 0, id); if (j <= mo.i) mo.i++;
    if (M.nativo) Lettore.musicaAggiungi([voceLettore(b)], false, j);
    salvaStato(); aggiornaCoda();
  });
}
function collegaCoda(f) {
  var c = $('#coda-m', f), g = null;
  c.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) return;
    var t = e.touches[0], riga = e.target.closest('.cq'); if (!riga) return;
    var man = e.target.closest('[data-man]');
    g = { riga: riga, i: +riga.dataset.i, x0: t.clientX, y0: t.clientY, man: !!man, modo: man ? 'sposta' : '', h: riga.offsetHeight };
    if (man) { e.stopPropagation(); riga.classList.add('presa'); g.righe = [].slice.call(c.querySelectorAll('.cq')); }
  }, { passive: true });
  c.addEventListener('touchmove', function (e) {
    if (!g) return;
    var t = e.touches[0], dx = t.clientX - g.x0, dy = t.clientY - g.y0;
    if (g.modo === 'sposta') {
      e.preventDefault(); e.stopPropagation();
      g.riga.style.transform = 'translateY(' + dy + 'px)';
      var a = Math.max(0, Math.min(g.righe.length - 1, g.i + Math.round(dy / g.h)));
      g.a = a;
      g.righe.forEach(function (r, k) { if (r === g.riga) return; r.style.transform = k > g.i && k <= a ? 'translateY(' + -g.h + 'px)' : k < g.i && k >= a ? 'translateY(' + g.h + 'px)' : ''; });
      return;
    }
    if (!g.modo) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5 && !g.riga.classList.contains('ora')) g.modo = 'togli'; else if (Math.abs(dy) > 10) { g = null; return; } }
    if (g.modo === 'togli') { e.preventDefault(); e.stopPropagation(); g.riga.style.transform = 'translateX(' + dx + 'px)'; g.riga.style.opacity = String(Math.max(.3, 1 - Math.abs(dx) / 300)); g.dx = dx; }
  }, { passive: false });
  function fine() {
    if (!g) return; var x = g; g = null;
    if (x.modo) M.codaTocco = Date.now() + 350;
    if (x.modo === 'sposta') { x.riga.classList.remove('presa'); x.righe.forEach(function (r) { r.style.transform = ''; }); if (x.a != null && x.a !== x.i) spostaInCoda(x.i, x.a); return; }
    if (x.modo === 'togli') { if (Math.abs(x.dx || 0) > 110) togliDaCoda(x.i); else { x.riga.style.transform = ''; x.riga.style.opacity = ''; } }
  }
  c.addEventListener('touchend', fine); c.addEventListener('touchcancel', fine);
}

/* ---------- impostazioni della Musica (Altro) ---------- */
var RG_M = [['no', 'Spenta'], ['brano', 'Per brano'], ['album', 'Per album'], ['dinamico', 'Per album se si ascolta un album']];
var DA_M = [['mostrato', 'Dall\'elenco mostrato'], ['tutti', 'Da tutti i brani'], ['album', 'Dall\'album'], ['artista', 'Dall\'artista'], ['genere', 'Dal genere'], ['solo', 'Solo il brano']];
function nomeDa(v) { var x = DA_M.find(function (q) { return q[0] === (v || 'mostrato'); }); return T(x ? x[1] : DA_M[0][1]); }
function righeImpMusica() {
  return '<button class="voce" data-a="musSchede">' + I('griglia', 22) + '<span class="t">' + T('Schede della libreria') + '</span><span class="v">' + schedeVisibili().length + '</span></button>' +
    '<button class="voce" data-a="musSepScelta">' + I('mic', 22) + '<span class="t">' + T('Separatori degli artisti') + '<small>' + esc(sepScelti().map(function (k) { return SEP_M.find(function (x) { return x[0] === k; })[1]; }).join('  ') || T('Nessuno')) + '</small></span>' + I('giu', 16, 2.2) + '</button>' +
    '<button class="voce" data-a="musIntell">' + I('ordina', 22) + '<span class="t">' + T('Ordinamento intelligente') + '</span><span class="int' + (S.imp.musIntell !== false ? ' on' : '') + '"></span></button>' +
    '<button class="voce" data-a="musDa" data-k="musDaLib">' + I('play', 22) + '<span class="t">' + T('Brano toccato nella libreria') + '<small>' + nomeDa(S.imp.musDaLib) + '</small></span>' + I('giu', 16, 2.2) + '</button>' +
    '<button class="voce" data-a="musDa" data-k="musDaDett">' + I('play', 22) + '<span class="t">' + T('Brano toccato in album, artista o genere') + '<small>' + nomeDa(S.imp.musDaDett) + '</small></span>' + I('giu', 16, 2.2) + '</button>';
}
function righeAudioMusica() {
  var int = function (k, on, ic, t) { return '<button class="voce" data-a="musOpz" data-k="' + k + '">' + I(ic, 22) + '<span class="t">' + T(t) + '</span><span class="int' + (on ? ' on' : '') + '"></span></button>'; };
  var rg = RG_M.find(function (x) { return x[0] === (S.imp.musRg || 'no'); });
  return '<h3 class="sez">' + T('Riproduzione della musica') + '</h3><div class="lista">' +
    '<button class="voce" data-a="musMiniScelta">' + I('radioSucc', 22) + '<span class="t">' + T('Tasto della mini barra') + '<small>' + T({ succ: 'Successivo', ripeti: 'Ripeti', nessuno: 'Nessuno' }[S.imp.musMiniAz || 'succ']) + '</small></span>' + I('giu', 16, 2.2) + '</button>' +
    int('musRicordaCas', S.imp.musRicordaCas !== false, 'mischia', 'Ricorda il casuale') +
    int('musRiavvolgi', S.imp.musRiavvolgi !== false, 'radioPrec', 'Riavvolgi prima di tornare indietro') +
    int('musPausaRip', !!S.imp.musPausaRip, 'ripeti1', 'Pausa alla ripetizione') +
    int('musCuffie', !!S.imp.musCuffie, 'volume', 'Avvio con le cuffie') +
    '<button class="voce" data-a="musRgScelta">' + I('volume', 22) + '<span class="t">' + T('Normalizzazione del volume') + '<small>' + T(rg[1]) + '</small></span>' + I('giu', 16, 2.2) + '</button></div>';
}
function foglioSchede() {
  var l = schedeM();
  apriFoglio('<h2>' + T('Schede della libreria') + '</h2><div class="menu-v schede-m">' + l.map(function (x, i) {
    return '<div class="sch-r"><button class="sch-t" data-a="musSchedaOn" data-k="' + x.k + '"><span class="int' + (x.on ? ' on' : '') + '"></span><span>' + nomeSchedaM(x.k) + '</span></button>' +
      '<button class="ib" data-a="musSchedaSu" data-i="' + i + '"' + (i ? '' : ' disabled') + '>' + I('su', 20, 2.2) + '</button>' +
      '<button class="ib" data-a="musSchedaGiu" data-i="' + i + '"' + (i < l.length - 1 ? '' : ' disabled') + '>' + I('giu', 20, 2.2) + '</button></div>';
  }).join('') + '</div>');
}

/* ---------- azioni (aggiunte ad AZ da app.js) ---------- */
var AZM = {
  musArtisti: function () { // brano con più artisti: si sceglie quale aprire (Auxio)
    var x = window._musB; if (!x) return;
    chiudiFoglio().then(function () {
      apriFoglio('<h2>' + T('Artisti') + '</h2><div class="menu-v">' + x.b.artisti.map(function (n) {
        var k = n.toLowerCase(), ar = M.artisti[k];
        return '<button data-a="musApri" data-t="artista" data-v="' + esc(k) + '">' + I('mic', 22) + '<span>' + esc(n) + '<small>' + (ar ? contaBrani(ar.brani.length) : '') + '</small></span></button>';
      }).join('') + '</div>');
    });
  },
  musProprieta: function () {
    var x = window._musB; if (!x) return; var b = x.b;
    chiudiFoglio().then(function () {
      apriFoglio('<h2>' + T('Proprietà') + '</h2><div class="sotto">' + esc(b.titolo) + '</div><div class="lista prop-m" id="prop-m"><div class="vuoto"><div class="carica"></div></div></div>');
      Musica.proprieta(+b.id.slice(1)).then(function (p) {
        var el = $('#prop-m'); if (!el) return;
        var r = function (t, v) { return v ? '<div class="voce"><span class="t">' + T(t) + '<small>' + esc(v) + '</small></span></div>' : ''; };
        var kb = p.bitrate ? Math.round(p.bitrate / 1000) + ' kbps' : '', hz = p.frequenza ? (p.frequenza / 1000).toLocaleString(LINGUA) + ' kHz' : '';
        el.innerHTML = r('Percorso', p.percorso) + r('Formato', p.formato) + r('Dimensione', p.byte ? (p.byte / 1048576).toLocaleString(LINGUA, { maximumFractionDigits: 1 }) + ' MB' : '') +
          r('Bitrate', kb) + r('Frequenza di campionamento', hz) + r('Durata', durata(b.dur)) + r('Genere', b.gen) + r('Aggiunto il', b.agg ? new Date(b.agg * 1000).toLocaleDateString(LINGUA) : '') +
          r('Album', b.album) + r('Artista', b.artista) + r('Anno', b.anno ? String(b.anno) : '') + r('Traccia', b.n ? String(b.n) + (b.disco > 1 ? ' · ' + T('Disco') + ' ' + b.disco : '') : '');
      }, function () { var el = $('#prop-m'); if (el) el.innerHTML = vuotoM(T('Non disponibile')); });
    });
  },
  musCondividi: function () { var x = window._musB; if (!x) return; chiudiFoglio().then(function () { Musica.condividi(+x.b.id.slice(1), x.b.titolo).catch(function () { toast(T('Non disponibile')); }); }); },
  musSepScelta: function () {
    var sc = sepScelti();
    apriFoglio('<h2>' + T('Separatori degli artisti') + '</h2><div class="menu-v">' + SEP_M.map(function (x) {
      return '<button data-a="musSepV" data-v="' + esc(x[0]) + '"><span>' + esc(x[1]) + '</span>' + (sc.indexOf(x[0]) >= 0 ? '<span class="dx">' + I('spunta', 22, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
  },
  musSepV: function (el) {
    var sc = sepScelti().slice(), v = el.dataset.v, i = sc.indexOf(v);
    if (i >= 0) sc.splice(i, 1); else sc.push(v);
    S.imp.musSep = sc; salvaStato(); if (M.grezzi) indicizza(braniScelti(M.grezzi));
    AZM.musSepScelta();
  },
  musPref: function (el) {
    var t = el.dataset.t, v = el.dataset.v, k = chiavePref(t, v); if (k === null) return;
    var id = idPref(t, k), via = !!S.prefM[id];
    chiudiFoglio().then(function () {
      if (via) togliPref(id); else aggiungiPref(t, v);
      toast(via ? T('Tolto dai Preferiti') : T('Aggiunto ai Preferiti'));
      render();
    });
  },
  musPrefApri: function (el) {
    var r = valPref(el.dataset.id);
    var go = function () { if (!r) { toast(T('Non trovato nella libreria')); return; } apriM(r.t, r.v); };
    if (V.cartella) chiudiStrato('cartella').then(go); else go();
  },
  musPrefPlay: function (el) { var r = valPref(el.dataset.id), l = r && braniDi(r.t, r.v); if (l && l.length) suonaMusica(l, 0, { da: S.prefM[el.dataset.id].nome }); },
  musSchede: function () { foglioSchede(); },
  musSchedaOn: function (el) {
    var l = schedeM(), x = l.find(function (q) { return q.k === el.dataset.k; });
    if (x.on && l.filter(function (q) { return q.on; }).length === 1) return; // almeno una
    x.on = !x.on; S.imp.musSchede = l; salvaStato(); foglioSchede(); render();
  },
  musSchedaSu: function (el) { var l = schedeM(), i = +el.dataset.i; if (i < 1) return; l.splice(i - 1, 0, l.splice(i, 1)[0]); S.imp.musSchede = l; salvaStato(); foglioSchede(); render(); },
  musSchedaGiu: function (el) { var l = schedeM(), i = +el.dataset.i; if (i >= l.length - 1) return; l.splice(i + 1, 0, l.splice(i, 1)[0]); S.imp.musSchede = l; salvaStato(); foglioSchede(); render(); },
  musIntell: function () { S.imp.musIntell = S.imp.musIntell === false; salvaStato(); render(); },
  musDa: function (el) {
    var k = el.dataset.k, att = S.imp[k] || 'mostrato';
    apriFoglio('<h2>' + (k === 'musDaLib' ? T('Brano toccato nella libreria') : T('Brano toccato in album, artista o genere')) + '</h2><div class="menu-v">' + DA_M.map(function (x) {
      return '<button data-a="musDaV" data-k="' + k + '" data-v="' + x[0] + '"><span>' + T(x[1]) + '</span>' + (att === x[0] ? '<span class="dx">' + I('spunta', 22, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
  },
  musDaV: function (el) { S.imp[el.dataset.k] = el.dataset.v; salvaStato(); chiudiFoglio().then(render); },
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
    if (foglioAperto && el.closest('#foglio')) { chiudiFoglio().then(function () { AZM.musTocco({ dataset: { i: el.dataset.i } }); }); return; }
    var l = listaAttuale(), i = +el.dataset.i, b = l[i]; if (!b) return;
    var x = daDove(l, i, b);
    if (suonaBrano(b.id) && S.musicaOra.ids.length === x.l.length) { ppMusica(); return; }
    suonaMusica(x.l, x.i, { da: x.da });
  },
  musCasualeTutti: function () { var l = braniOrdinati(); if (l.length) suonaMusica(l, null, { casuale: true, da: T('Tutti i brani') }); },
  musOrdina: function () {
    var f = M.f, o = ordM(f);
    apriFoglio('<h2>' + T('Ordina') + '</h2><div class="sotto">' + nomeSchedaM(f) + '</div><div class="menu-v">' + (ORD_M[f] || []).map(function (x) {
      return '<button data-a="musOrdV" data-k="' + x[0] + '">' + '<span>' + T(x[1]) + '</span>' + (o.k === x[0] ? '<span class="dx">' + I('spunta', 22, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '</div>' + seg('musOrdDir', [['su', T('Crescente')], ['giu', T('Decrescente')]], o.giu ? 'giu' : 'su'));
  },
  musOrdV: function (el) { var m = S.imp.musOrd || (S.imp.musOrd = {}), o = ordM(M.f); m[M.f] = { k: el.dataset.k, giu: o.giu }; salvaStato(); chiudiFoglio().then(function () { render(); vista.scrollTop = 0; }); },
  musOrdDir: function (el) { var m = S.imp.musOrd || (S.imp.musOrd = {}), o = ordM(M.f); m[M.f] = { k: o.k, giu: el.dataset.v === 'giu' }; salvaStato(); chiudiFoglio().then(function () { render(); vista.scrollTop = 0; }); },
  /* menu uguale per album, artisti, generi, cartelle e playlist (come Auxio) */
  musMenuEl: function (el) {
    var t = el.dataset.t, v = el.dataset.v, l = braniDi(t, v); if (!l) return;
    window._musEl = { t: t, v: v };
    var nome = t === 'album' ? M.album[v].nome : t === 'artista' ? M.artisti[v].nome : t === 'genere' ? M.generi[v].nome : t === 'cartella' ? ultimaParte(v) : S.playlist[v].nome;
    var sotto = t === 'album' ? M.album[v].artista : contaBrani(l.length);
    var a = t === 'album' ? M.album[v] : null, artK = a && M.artisti[kArtista(a.artista)] ? kArtista(a.artista) : '';
    var dentro = sottoM() && sottoM().t === t && sottoM().v === v;
    apriFoglio('<h2>' + esc(nome) + '</h2><div class="sotto">' + esc(sotto) + '</div><div class="menu-v">' +
      '<button data-a="musElPlay">' + I('play', 22) + T('Riproduci') + '</button>' +
      '<button data-a="musElPlay" data-casuale="1">' + I('mischia', 22) + T('Casuale') + '</button>' +
      (S.musicaOra ? '<button data-a="musElCoda" data-dopo="1">' + I('coda', 22) + T('Riproduci dopo') + '</button><button data-a="musElCoda">' + I('coda', 22) + T('Aggiungi alla coda') + '</button>' : '') +
      (t !== 'playlist' ? '<button data-a="musElPl">' + I('piu', 22) + T('Aggiungi a una playlist') + '</button>' : '') +
      (inPref(t, v) ? '<button data-a="musPref" data-t="' + t + '" data-v="' + esc(v) + '">' + I('x', 22) + T('Togli dai Preferiti') + '</button>'
        : '<button data-a="musPref" data-t="' + t + '" data-v="' + esc(v) + '">' + I('segnalibro', 22) + T('Aggiungi ai Preferiti') + '</button>') +
      (dentro ? '' : '<button data-a="musApri" data-t="' + t + '" data-v="' + esc(v) + '">' + I('podcast', 22) + T('Apri') + '</button>') +
      (artK ? '<button data-a="musApri" data-t="artista" data-v="' + esc(artK) + '">' + I('mic', 22) + T('Vai all\'artista') + '</button>' : '') +
      (a && a.sciolti ? '<button data-a="metaSciolti">' + I('cerca', 22) + T('Cerca dati e copertine dei brani') + '</button>' : a && !a.virt && window.metaAlbVoci ? metaAlbVoci(a) : '') +
      (t === 'playlist' ? '<button data-a="musPlRinominaV" data-id="' + esc(v) + '">' + I('matita', 22) + T('Rinomina') + '</button><button class="rosso" data-a="musPlEliminaV" data-id="' + esc(v) + '">' + I('cestino', 22) + T('Elimina playlist') + '</button>' : '') +
      '</div>');
  },
  musElPlay: function (el) {
    var x = window._musEl, l = x && braniDi(x.t, x.v); if (!l || !l.length) return;
    var cas = !!el.dataset.casuale;
    chiudiFoglio().then(function () { suonaMusica(l, null, { casuale: cas, da: nomeDi(x.t, x.v) }); });
  },
  musElCoda: function (el) {
    var x = window._musEl, l = x && braniDi(x.t, x.v); if (!l || !l.length) return;
    var dopo = !!el.dataset.dopo;
    chiudiFoglio().then(function () { mettiInCoda(l, dopo); });
  },
  musElPl: function () { var x = window._musEl, l = x && braniDi(x.t, x.v); if (!l) return; chiudiFoglio().then(function () { foglioPl(l); }); },
  musPlRinominaV: function (el) { window._musPl = el.dataset.id; AZM.musPlRinomina(); },
  musPlEliminaV: function (el) { window._musPl = el.dataset.id; AZM.musPlElimina(); },
  musTutti: function (el) { var l = listaAttuale(); if (l.length) suonaMusica(l, null, { casuale: !!el.dataset.casuale }); },
  musAltro: function (el) {
    var i = +el.dataset.i, b = listaAttuale()[i]; if (!b) return;
    var s = sottoM(), inPl = s && s.t === 'playlist';
    window._musB = { b: b, i: i, pl: inPl ? s.v : null, ki: inPl ? M.plIdx[i] : -1 };
    apriFoglio('<h2>' + esc(b.titolo) + '</h2><div class="sotto">' + esc(nomeArtista(b)) + '</div><div class="menu-v">' +
      '<button data-a="musTocco" data-i="' + i + '">' + I('play', 22) + T('Riproduci') + '</button>' +
      (S.musicaOra && !suonaBrano(b.id) ? '<button data-a="musDopo">' + I('coda', 22) + T('Riproduci dopo') + '</button><button data-a="musInCoda">' + I('coda', 22) + T('Aggiungi alla coda') + '</button>' : '') +
      '<button data-a="musInPl">' + I('piu', 22) + T('Aggiungi a una playlist') + '</button>' +
      (s && s.t === 'album' ? '' : '<button data-a="musApri" data-t="album" data-v="' + esc(b.alb) + '">' + I('nota', 22) + T('Vai all\'album') + '</button>') +
      (s && s.t === 'artista' && (b.artisti || []).length < 2 ? '' : (b.artisti || []).length > 1 ? '<button data-a="musArtisti">' + I('mic', 22) + T('Vai all\'artista') + '</button>'
        : '<button data-a="musApri" data-t="artista" data-v="' + esc(b.kArt || '') + '">' + I('mic', 22) + T('Vai all\'artista') + '</button>') +
      '<button data-a="musProprieta">' + I('info', 22) + T('Proprietà') + '</button>' +
      '<button data-a="musCondividi">' + I('condividi', 22) + T('Condividi') + '</button>' +
      '<button data-a="metaModifica">' + I('matita', 22) + T('Modifica dati') + '</button>' +
      (b.sciolto || b.virt ? '<button data-a="metaCopBrano">' + I('cerca', 22) + T('Cerca dati e copertina') + '</button>' : '') +
      (b.fix ? '<button data-a="metaOrigBrano">' + I('indietroBase', 22) + T('Dati originali') + '</button>' : '') +
      (inPl ? '<button class="rosso" data-a="musTogliPl">' + I('cestino', 22) + T('Togli dalla playlist') + '</button>' : '') + '</div>');
  },
  musDopo: function () { var x = window._musB; if (!x) return; chiudiFoglio().then(function () { mettiInCoda([x.b], true); }); },
  musInCoda: function () { var x = window._musB; if (!x) return; chiudiFoglio().then(function () { mettiInCoda([x.b], false); }); },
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
    caricaLib().then(function () {
      var cur = mo.ids[mo.i], prima, dopo;
      if (!mo.casuale) { // acceso: gli altri brani (anche quelli già passati) rimescolati dopo quello in ascolto
        dopo = mescola(mo.ids.slice(mo.i + 1).concat(mo.ids.slice(0, mo.i))); prima = [];
        mo.orig = mo.ids.slice(); mo.ids = [cur].concat(dopo); mo.i = 0; mo.casuale = true;
      } else { // spento: si torna all'ordine di partenza dal brano in ascolto; quelli aggiunti nel frattempo restano dopo
        var o = mo.orig && mo.orig.indexOf(cur) >= 0 ? mo.orig : mo.ids, j = o.indexOf(cur);
        var extra = mo.ids.filter(function (id) { return o.indexOf(id) < 0; });
        prima = o.slice(0, j); dopo = o.slice(j + 1).concat(extra);
        mo.ids = prima.concat([cur], dopo); mo.i = j; mo.casuale = false; mo.orig = null;
      }
      var v = function (ids) { return ids.map(function (id) { return M.perId[id]; }).filter(Boolean).map(voceLettore); };
      if (M.nativo) Lettore.musicaRimpiazza(v(prima), v(dopo));
      salvaStato(); renderLettore();
      if (foglioAperto && $('#coda-m')) aggiornaCoda();
      toast(mo.casuale ? T('Casuale') : T('In ordine'));
    });
  },
  musRipeti: function () {
    var mo = S.musicaOra; if (!mo) return;
    mo.ripeti = { no: 'tutti', tutti: 'uno', uno: 'no' }[mo.ripeti || 'no']; salvaStato(); Lettore.musicaModo(false, mo.ripeti); renderLettore(); renderMini();
    toast({ no: T('Ripetizione spenta'), tutti: T('Ripeti tutto'), uno: T('Ripeti il brano') }[mo.ripeti]);
  },
  musPrec: function () { if (M.nativo) Lettore.musicaPasso(-1); else riprendiMusica(0); },
  musSucc: function () { if (M.nativo) Lettore.musicaPasso(1); else riprendiMusica(0); },
  musInAscolto: function () {
    var mo = S.musicaOra; if (!mo) return;
    caricaLib().then(function () { apriFoglio(htmlCoda(), function (f) { collegaCoda(f); var o = $('.cq.ora', f); if (o) setTimeout(function () { o.scrollIntoView({ block: 'center' }); }, 30); }); });
  },
  musVaiI: function (el) {
    var i = +el.dataset.i;
    if (Date.now() < (M.codaTocco || 0)) return; // fine di un trascinamento o di uno scorrimento
    chiudiFoglio().then(function () { if (M.nativo) Lettore.musicaVai(i); else { S.musicaOra.i = i; riprendiMusica(0); } });
  },
  musMiniScelta: function () {
    var att = S.imp.musMiniAz || 'succ';
    apriFoglio('<h2>' + T('Tasto della mini barra') + '</h2><div class="menu-v">' + [['succ', 'Successivo', 'radioSucc'], ['ripeti', 'Ripeti', 'ripeti'], ['nessuno', 'Nessuno', 'x']].map(function (x) {
      return '<button data-a="musMiniAz" data-v="' + x[0] + '">' + I(x[2], 22) + '<span>' + T(x[1]) + '</span>' + (att === x[0] ? '<span class="dx">' + I('spunta', 22, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
  },
  musMiniAz: function (el) { S.imp.musMiniAz = el.dataset.v; salvaStato(); chiudiFoglio().then(render); },
  musOpz: function (el) { var k = el.dataset.k; S.imp[k] = k === 'musRiavvolgi' || k === 'musRicordaCas' ? S.imp[k] === false : !S.imp[k]; salvaStato(); inviaOpzMusica(); render(); },
  musRgScelta: function () {
    var att = S.imp.musRg || 'no';
    apriFoglio('<h2>' + T('Normalizzazione del volume') + '</h2><div class="menu-v">' + RG_M.map(function (x) {
      return '<button data-a="musRgV" data-v="' + x[0] + '"><span>' + T(x[1]) + '</span>' + (att === x[0] ? '<span class="dx">' + I('spunta', 22, 2.4) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
  },
  musRgV: function (el) { S.imp.musRg = el.dataset.v; salvaStato(); inviaOpzMusica(); chiudiFoglio().then(render); }
};
