/* Lettore e download: plugin nativo SintoniaPlayer sul telefono, <audio> e download simulati nel browser. */
'use strict';

var NATIVO = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
var Plug = null, erroreNativo = '';
if (NATIVO) {
  // registerPlugin arriva da js/capacitor.js (copiato da @capacitor/core durante la build)
  try {
    var reg = (window.capacitorExports && capacitorExports.registerPlugin) || Capacitor.registerPlugin;
    Plug = reg('SintoniaPlayer');
  } catch (e) { Plug = null; erroreNativo = String(e && e.message || e); }
}

var Lettore = (function () {
  var asc = { stato: [], fine: [], errore: [], timer: [], timerProlungato: [] };
  function emetti(t, d) { asc[t].forEach(function (f) { f(d); }); }

  if (Plug) {
    ['stato', 'fine', 'errore', 'timer', 'timerProlungato'].forEach(function (t) {
      try { Promise.resolve(Plug.addListener(t, function (d) { emetti(t, d); })).catch(function (e) { erroreNativo = String(e && e.message || e); }); }
      catch (e) { erroreNativo = String(e && e.message || e); }
    });
    return {
      on: function (t, f) { asc[t].push(f); },
      carica: function (o) { return Plug.carica(o); },
      play: function () { return Plug.play(); },
      pausa: function () { return Plug.pausa(); },
      vai: function (pos) { return Plug.vai({ pos: pos }); },
      salta: function (sec) { return Plug.salta({ sec: sec }); },
      velocita: function (v) { return Plug.velocita({ vel: v }); },
      silenzi: function (on) { return Plug.silenzi({ on: on }); },
      voce: function (on) { return Plug.voce({ on: on }); },
      elaborazione: function (ch, un) { return Plug.elaborazione({ chiara: !!ch, uniforme: !!un }).catch(function () {}); },
      capitoli: function (id) { return Plug.leggiCapitoli({ id: id }); },
      salti: function (i, a) { return Plug.salti({ indietro: i, avanti: a }); },
      timer: function (min, fine, finoA) { return Plug.timer({ minuti: min || 0, fine: !!fine, finoA: finoA != null ? finoA : -1, scuoti: S.imp.scuoti !== false }); },
      ferma: function () { return Plug.ferma(); },
      stato: function () { return Plug.leggiStato(); },
      // posizioni delle puntate salvate dal servizio (anche ad app chiusa o uccisa dal sistema)
      statistiche: function () { return Plug.statistiche().then(function (r) { return r && r.lista || []; }, function () { return []; }); },
      posizioni: function () { return Plug.posizioni().then(function (r) { return r && r.lista || []; }, function () { return []; }); },
      posizioniLette: function (fatti) { return Plug.posizioniLette({ fatti: fatti }).catch(function () {}); },
      // musica: elenco gestito da Media3
      caricaMusica: function (o) { return Plug.caricaMusica(o); },
      // audiolibri: un libro è un elenco di file (capitoli), id "<idLibro>:<indice>"
      caricaLibro: function (o) { return Plug.caricaLibro(o); },
      libroVai: function (i, pos) { return Plug.libroVai({ indice: i, pos: pos || 0 }); },
      absToken: function (url, token) { return Plug.absToken({ url: url || '', token: token || '' }).catch(function () {}); },
      musicaModo: function (casuale, ripeti) { return Plug.musicaModo({ casuale: !!casuale, ripeti: ripeti || 'no' }); },
      musicaVai: function (i) { return Plug.musicaVai({ indice: i }); },
      musicaPasso: function (verso) { return Plug.musicaPasso({ verso: verso }); },
      musicaAggiungi: function (elenco, dopo, indice) { return Plug.musicaAggiungi({ elenco: elenco, dopo: dopo !== false, indice: indice != null ? indice : -1 }); },
      musicaSposta: function (da, a) { return Plug.musicaSposta({ da: da, a: a }); },
      musicaTogli: function (i) { return Plug.musicaTogli({ i: i }); },
      musicaRimpiazza: function (prima, dopo) { return Plug.musicaRimpiazza({ prima: prima, dopo: dopo }); },
      musicaOpzioni: function (o) { return Plug.musicaOpzioni(o).catch(function () {}); }
    };
  }

  // browser: <audio>; la musica simula l'elenco di Media3 (casuale, ripetizione)
  var a = new Audio(), idCorr = null, tTimer = null, tFino = null, fineEp = false, mus = null; // mus = { l, i, casuale, ripeti, ordine }
  a.preload = 'auto';
  function st() {
    var o = { pronto: true, id: idCorr, pos: a.currentTime || 0, dur: isFinite(a.duration) ? a.duration : 0, playing: !a.paused, caricamento: a.readyState < 3 && !a.paused, vel: a.playbackRate };
    if (mus) { o.indice = mus.i; o.casuale = mus.casuale; o.ripeti = mus.ripeti; }
    return o;
  }
  ['timeupdate', 'play', 'pause', 'loadedmetadata', 'waiting', 'playing'].forEach(function (e) {
    a.addEventListener(e, function () { emetti('stato', st()); });
  });
  function musOrdine() {
    var n = mus.l.length, o = [];
    for (var k = 0; k < n; k++) o.push(k);
    if (mus.casuale) { o.splice(o.indexOf(mus.i), 1); o.sort(function () { return Math.random() - .5; }); o.unshift(mus.i); }
    mus.ordine = o;
  }
  function musSuona(i, pos, play) {
    mus.i = i; idCorr = mus.l[i].id; a.src = mus.l[i].url;
    if (pos) a.addEventListener('loadedmetadata', function x() { a.removeEventListener('loadedmetadata', x); a.currentTime = pos; });
    if (play !== false) a.play().catch(function () {});
    emetti('stato', st());
  }
  function musVicino(verso) { // indice seguente nell'ordine; -1 = fine
    var k = mus.ordine.indexOf(mus.i) + verso;
    if (k >= mus.ordine.length) return mus.ripeti === 'tutti' ? mus.ordine[0] : -1;
    if (k < 0) return mus.ripeti === 'tutti' ? mus.ordine[mus.ordine.length - 1] : 0;
    return mus.ordine[k];
  }
  a.addEventListener('ended', function () {
    if (mus) {
      if (fineEp) { emetti('stato', st()); return; }
      if (mus.ripeti === 'uno') { a.currentTime = 0; a.play(); return; }
      var n = musVicino(1);
      if (n >= 0) musSuona(n, 0, true); else { emetti('stato', st()); emetti('fine', { id: idCorr }); }
      return;
    }
    emetti('fine', { id: idCorr });
  });
  a.addEventListener('error', function () { emetti('errore', { errore: 'audio' }); });
  return {
    _emetti: emetti, // solo nel browser: le prove simulano gli stati del lettore nativo
    on: function (t, f) { asc[t].push(f); },
    carica: function (o) {
      mus = null;
      idCorr = o.id; a.src = o.url; a.playbackRate = o.vel || 1;
      a.addEventListener('loadedmetadata', function x() { a.removeEventListener('loadedmetadata', x); if (o.pos) a.currentTime = o.pos; a.playbackRate = o.vel || 1; }, false);
      if (o.play !== false) a.play().catch(function () {});
      return Promise.resolve();
    },
    play: function () { return a.play().catch(function () {}); },
    pausa: function () { a.pause(); return Promise.resolve(); },
    vai: function (pos) { a.currentTime = pos; return Promise.resolve(); },
    salta: function (sec) { a.currentTime = Math.max(0, a.currentTime + sec); return Promise.resolve(); },
    velocita: function (v) { a.playbackRate = v; return Promise.resolve(); },
    silenzi: function () { return Promise.resolve(); },
    voce: function (on) { window._voce = on; return Promise.resolve(); },
    elaborazione: function (ch, un) { window._elab = { chiara: !!ch, uniforme: !!un }; return Promise.resolve(); },
    capitoli: function () { return Promise.resolve({ capitoli: window._capFile || [] }); },
    salti: function () { return Promise.resolve(); },
    timer: function (min, fine, finoA) {
      clearTimeout(tTimer); clearInterval(tFino); fineEp = !!fine; window._timer = { min: min || 0, fine: !!fine, finoA: finoA != null ? finoA : -1 };
      if (min) tTimer = setTimeout(function () { a.pause(); emetti('timer', {}); }, min * 60000);
      if (finoA != null && finoA >= 0) tFino = setInterval(function () { if (a.currentTime >= finoA - .25) { clearInterval(tFino); a.pause(); emetti('timer', {}); } }, 200);
      return Promise.resolve();
    },
    ferma: function () { a.pause(); a.removeAttribute('src'); idCorr = null; mus = null; return Promise.resolve(); },
    stato: function () { return Promise.resolve(st()); },
    statistiche: function () { var l = window._statNative || []; window._statNative = []; return Promise.resolve(l); },
    posizioni: function () { return Promise.resolve(window._posNative || []); },
    posizioniLette: function (fatti) { window._posLette = fatti; window._posNative = []; return Promise.resolve(); },
    caricaLibro: function (o) {
      mus = { l: o.elenco.slice(), i: o.indice || 0, casuale: false, ripeti: 'no' };
      window._libroCaricato = o;
      a.playbackRate = o.vel || 1; musOrdine(); musSuona(mus.i, o.pos, o.play);
      return Promise.resolve();
    },
    libroVai: function (i, pos) { if (mus && mus.l[i]) musSuona(i, pos || 0, !a.paused); return Promise.resolve(); },
    absToken: function (url, token) { window._absToken = { url: url, token: token }; return Promise.resolve(); },
    caricaMusica: function (o) {
      mus = { l: o.elenco.slice(), i: o.indice || 0, casuale: !!o.casuale, ripeti: o.ripeti || 'no' };
      window._musCaricata = o;
      a.playbackRate = 1; musOrdine(); musSuona(mus.i, o.pos, o.play);
      return Promise.resolve();
    },
    musicaModo: function (casuale, ripeti) { if (mus) { mus.casuale = !!casuale; mus.ripeti = ripeti || 'no'; musOrdine(); emetti('stato', st()); } return Promise.resolve(); },
    musicaVai: function (i) { if (mus && mus.l[i]) musSuona(i, 0, true); return Promise.resolve(); },
    musicaPasso: function (verso) {
      if (!mus) return Promise.resolve();
      if (verso < 0 && a.currentTime > 3) { a.currentTime = 0; return Promise.resolve(); }
      var n = musVicino(verso); if (n >= 0) musSuona(n, 0, true);
      return Promise.resolve();
    },
    musicaSposta: function (da, b) {
      if (!mus || da === b) return Promise.resolve();
      var cur = mus.l[mus.i], x = mus.l.splice(da, 1)[0]; mus.l.splice(b, 0, x); mus.i = mus.l.indexOf(cur); musOrdine(); emetti('stato', st());
      return Promise.resolve();
    },
    musicaTogli: function (i) {
      if (!mus || i === mus.i) return Promise.resolve();
      mus.l.splice(i, 1); if (i < mus.i) mus.i--; musOrdine(); emetti('stato', st());
      return Promise.resolve();
    },
    musicaRimpiazza: function (prima, dopo) {
      if (!mus) return Promise.resolve();
      var cur = mus.l[mus.i]; mus.l = prima.concat([cur], dopo); mus.i = prima.length; mus.casuale = false; musOrdine(); emetti('stato', st());
      return Promise.resolve();
    },
    musicaOpzioni: function (o) { window._musOpz = o; return Promise.resolve(); },
    musicaAggiungi: function (elenco, dopo, indice) {
      if (!mus) return Promise.resolve();
      var at = indice != null && indice >= 0 ? indice : dopo !== false ? mus.i + 1 : mus.l.length;
      mus.l.splice.apply(mus.l, [at, 0].concat(elenco));
      if (at <= mus.i) mus.i += elenco.length;
      var o = mus.ordine.map(function (k) { return k >= at ? k + elenco.length : k; }), p = o.indexOf(mus.i) + 1;
      var nuovi = elenco.map(function (x, j) { return at + j; });
      o.splice.apply(o, [dopo !== false ? p : o.length, 0].concat(nuovi));
      mus.ordine = o;
      return Promise.resolve();
    },
    _fineEpisodio: function () { return fineEp; }
  };
})();

/* audiolibri sul telefono: cartelle scelte con la selezione di Android, scansione e dati dei file (Libri.java) */
var LibriN = (function () {
  if (Plug) return {
    cartella: function () { return Plug.libriCartella(); },
    file: function () { return Plug.libriFile(); },
    immagine: function (nome) { return Plug.libriImmagine({ nome: nome }).then(function (r) { return r && r.cop || ''; }); },
    permessi: function () { return Plug.libriPermessi().then(function (r) { return r && r.uri || []; }, function () { return null; }); },
    togli: function (uri) { return Plug.libriTogliCartella({ uri: uri }).catch(function () {}); },
    scansiona: function (uri) { return Plug.libriScansiona({ uri: uri }); },
    dati: function (voci) { return Plug.libriDati({ voci: voci }).then(function (r) { return r && r.dati || {}; }); },
    copertina: function (uri, nome) { return Plug.libriCopertina({ uri: uri, nome: nome }).then(function (r) { return r && r.cop || ''; }, function () { return ''; }); }
  };
  // browser: cartelle e file finti dati dalle prove (window._libriFinti = { uri: { voci, immagini, dati } })
  var F = function () { return window._libriFinti || {}; };
  return {
    cartella: function () { return window._cartellaScelta ? Promise.resolve(window._cartellaScelta) : Promise.reject(new Error('annullato')); },
    file: function () { return window._fileScelto ? Promise.resolve(window._fileScelto) : Promise.reject(new Error('annullato')); },
    immagine: function () { return window._immagineScelta ? Promise.resolve(window._immagineScelta) : Promise.reject(new Error('annullato')); },
    permessi: function () { return Promise.resolve(Object.keys(F())); },
    togli: function (uri) { window._cartellaTolta = uri; return Promise.resolve(); },
    scansiona: function (uri) { var c = F()[uri]; return c ? Promise.resolve({ voci: c.voci, immagini: c.immagini || [] }) : Promise.reject(new Error('permesso')); },
    dati: function (voci) {
      var r = {};
      voci.forEach(function (v) { var x = null; Object.keys(F()).forEach(function (k) { var d = F()[k].dati || {}; if (d[v.uri]) x = d[v.uri]; }); r[v.uri] = x || { dur: 600 }; });
      return Promise.resolve(r);
    },
    copertina: function (uri) { return Promise.resolve(uri); }
  };
})();

var Scarichi = (function () {
  var asc = [];
  function emetti(d) { asc.forEach(function (f) { f(d); }); }
  if (Plug) {
    try { Promise.resolve(Plug.addListener('download', emetti)).catch(function () {}); } catch (e) { erroreNativo = String(e && e.message || e); }
    return {
      on: function (f) { asc.push(f); },
      scarica: function (id, url, tipo, titolo, wifi) { return Plug.scarica({ id: id, url: url, tipo: tipo || '', titolo: titolo || '', wifi: !!wifi }); },
      stato: function () { return Plug.statoDownload(); },
      registrato: function (id) { return Plug.downloadRegistrato({ id: id }); },
      annulla: function (id) { return Plug.annullaDownload({ id: id }); },
      elimina: function (file) { return Plug.elimina({ file: file }); },
      spazio: function () { return Plug.spazio(); },
      mancanti: function (file) { return Plug.fileMancanti({ file: file }).then(function (r) { return r.mancanti || []; }); },
      salvaFile: function (nome, mime, testo) { // il contenuto va prima, da solo (vedi preparaFile nel plugin)
        return Plug.preparaFile({ testo: testo }).then(function () { return Plug.salvaInDownload({ nome: nome, mime: mime }); }).then(function (r) {
          if (r && r.nonDisponibile) return Plug.preparaFile({ testo: testo }).then(function () { return Plug.salvaFile({ nome: nome, mime: mime }); });
          return r;
        });
      },
      rete: function () { return Plug.rete(); },
      copertina: function (id, url, forza) { return Plug.copertina({ id: id, url: url, lato: 360, forza: !!forza }); }
    };
  }
  // browser: download simulato (il file resta l'indirizzo originale)
  var attivi = {};
  return {
    on: function (f) { asc.push(f); },
    scarica: function (id, url) {
      var tot = 30e6, letti = 0;
      attivi[id] = setInterval(function () {
        letti += 4e6;
        if (letti >= tot) { clearInterval(attivi[id]); delete attivi[id]; emetti({ id: id, fatto: true, file: url, bytes: tot }); }
        else emetti({ id: id, letti: letti, totale: tot });
      }, 300);
      return Promise.resolve();
    },
    stato: function () { return Promise.resolve(window._dlStato || {}); },
    registrato: function (id) { (window._registrati = window._registrati || []).push(id); return Promise.resolve(); },
    annulla: function (id) { clearInterval(attivi[id]); delete attivi[id]; emetti({ id: id, annullato: true }); return Promise.resolve(); },
    elimina: function () { return Promise.resolve({ ok: true }); },
    spazio: function () { return Promise.resolve({ usati: 0, liberi: 20e9 }); },
    rete: function () { return Promise.resolve({ wifi: true }); },
    copertina: function () { return Promise.resolve({ file: null }); },
    mancanti: function () { return Promise.resolve([]); },
    salvaFile: function (nome, mime, testo) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([testo], { type: mime }));
      a.download = nome; a.click();
      return Promise.resolve({ salvato: true });
    }
  };
})();

/* Musica salvata sul telefono (MediaStore). Nel browser: brani finti per le prove (window._musicaFinta). */
var Musica = (function () {
  if (Plug) return {
    permesso: function (chiedi) { return Plug.musicaPermesso({ chiedi: chiedi !== false }).then(function (r) { return !!(r && r.concesso); }, function () { return false; }); },
    brani: function () { return Plug.musicaBrani().then(function (r) { return (r && r.brani) || []; }); },
    proprieta: function (id) { return Plug.musicaProprieta({ id: id }); },
    condividi: function (id, titolo) { return Plug.musicaCondividi({ id: id, titolo: titolo || '' }); },
    copertine: function (ids, brani, perBrano) { return Plug.musicaCopertine({ ids: ids, brani: brani || [], perBrano: !!perBrano }).then(function (r) { return (r && r.cop) || {}; }); },
    impostazioni: function () { return Plug.apriImpostazioniApp().catch(function () {}); },
    scriviTag: function (voci, cop, albumId) { return Plug.musicaScriviTag({ voci: voci, cop: cop || '', albumId: String(albumId || '') }); }
  };
  var permesso = window._musicaPermesso != null ? window._musicaPermesso : true;
  return {
    permesso: function (chiedi) { if (chiedi !== false && window._musicaConcedi !== false) permesso = true; return Promise.resolve(permesso); },
    brani: function () {
      if (window._musicaFinta) return Promise.resolve(window._musicaFinta);
      var art = ['Artista A', 'Artista B', 'Gruppo C'], alb = [['Primo album', 0], ['Secondo album', 0], ['Dal vivo', 1], ['Raccolta', 2]], l = [], id = 1;
      alb.forEach(function (al, ai) {
        for (var t = 1; t <= 5; t++) l.push({ id: id, titolo: al[0] + ' ' + t, artista: art[al[1]], album: al[0], albumId: 100 + ai, dur: 4, traccia: t, anno: 2020 + ai, cartella: ai < 3 ? 'Music/' + art[al[1]] + '/' : 'Download/', aggiunto: id++ });
      });
      return Promise.resolve(l);
    },
    proprieta: function (id) { return Promise.resolve({ percorso: 'Music/prova/' + id + '.mp3', formato: 'MP3', byte: 4200000, bitrate: 320000, frequenza: 44100 }); },
    condividi: function (id) { window._condiviso = id; return Promise.resolve(); },
    copertine: function (ids, brani, perBrano) { var r = {}; (perBrano ? (brani || []).map(function (i) { return 'b' + i; }) : ids).forEach(function (i) { r[i] = ''; }); return Promise.resolve(r); },
    impostazioni: function () { window._impostazioniAperte = true; return Promise.resolve(); },
    scriviTag: function (voci, cop) { // modifica i brani finti come farebbe la scansione dopo la scrittura
      if (window._scritturaNegata) return Promise.resolve({ annullato: true });
      var l = window._musicaFinta; window._tagScritti = { voci: voci, cop: cop };
      if (l) voci.forEach(function (v) { var b = l.find(function (x) { return x.id === v.id; }); if (b) { b.titolo = v.titolo; b.artista = v.artista; b.album = v.album; if (v.anno) b.anno = v.anno; if (v.n) b.traccia = v.n; } });
      return Promise.resolve({ scritti: voci.length, ok: voci.map(function (v) { return v.id; }), errori: [] });
    }
  };
})();

/* tasto indietro di Android e uscita in secondo piano */
var Sistema = (function () {
  var asc = [];
  if (Plug) {
    try { Promise.resolve(Plug.addListener('indietro', function () { asc.forEach(function (f) { f(); }); })).catch(function () {}); } catch (e) {}
    var avv = [];
    try { Promise.resolve(Plug.addListener('avviso', function (a) { avv.forEach(function (f) { f(a); }); })).catch(function () {}); } catch (e) {}
    return {
      onIndietro: function (f) { asc.push(f); }, esci: function () { return Plug.esci(); },
      onAvviso: function (f) { avv.push(f); },
      leggiAvviso: function () { return Plug.leggiAvviso().then(function (r) { return r && r.avviso; }, function () { return null; }); },
      permessoNotifiche: function () { return Plug.permessoNotifiche().then(function (r) { return !!(r && r.concesso); }, function () { return false; }); },
      impostaAvvisi: function (o) { return Plug.impostaAvvisi(o).catch(function () {}); },
      controllaOra: function () { return Plug.controllaOra(); },
      temaSistema: function () { return Plug.temaSistema(); },
      barre: function (scuro) { return Plug.barre({ scuro: scuro }).catch(function () {}); },
      testi: function (o) { return Plug.testi(o).catch(function () {}); },
      scorciatoie: function (voci) { return Plug.scorciatoie({ voci: voci }).catch(function () {}); },
      autoLibreria: function (json) { return Plug.autoLibreria({ json: json }).catch(function () {}); },
      sfondo: function () { return Plug.sfondo().catch(function () { return { xiaomi: false, batteriaLibera: true }; }); },
      apriSfondo: function (tipo) { return Plug.apriSfondo({ tipo: tipo }).catch(function () {}); }
    };
  }
  return {
    onIndietro: function (f) { asc.push(f); window._indietro = function () { asc.forEach(function (g) { g(); }); }; }, esci: function () { return Promise.resolve(); },
    onAvviso: function (f) { window._avviso = f; }, leggiAvviso: function () { return Promise.resolve(null); },
    permessoNotifiche: function () { return Promise.resolve(true); },
    impostaAvvisi: function (o) { window._ultimiAvvisi = o; return Promise.resolve(); }, controllaOra: function () { return Promise.resolve(); },
    temaSistema: function () { return Promise.resolve({}); }, barre: function (s) { window._barre = s; return Promise.resolve(); }, testi: function (o) { window._testi = o; return Promise.resolve(); },
    scorciatoie: function (voci) { window._scorciatoie = voci; return Promise.resolve(); },
    autoLibreria: function (json) { window._auto = JSON.parse(json); return Promise.resolve(); },
    sfondo: function () { return Promise.resolve(window._sfondo || { xiaomi: false, batteriaLibera: true }); },
    apriSfondo: function (tipo) { window._sfondoAperto = tipo; return Promise.resolve(); }
  };
})();

/* Accesso a Google Drive (solo la cartella nascosta dell'app) per la sincronizzazione. */
var Drive = {
  token: function (interattivo) {
    if (!(NATIVO && Plug)) return Promise.reject({ code: 'nondisponibile', message: 'nondisponibile' });
    return Plug.driveToken({ interattivo: !!interattivo });
  },
  esci: function () { return NATIVO && Plug ? Plug.driveEsci({}).catch(function () {}) : Promise.resolve(); },
  scaduto: function (t) { return NATIVO && Plug ? Plug.driveTokenScaduto({ token: t }) : Promise.resolve(); }
};

/* Mance con Google Play Billing (solo versione del Play Store). Nel browser: prodotti finti per le prove. */
var Donazioni = (function () {
  var asc = [];
  if (Plug) {
    try { Promise.resolve(Plug.addListener('donazione', function (d) { asc.forEach(function (f) { f(d); }); })).catch(function () {}); } catch (e) {}
    return {
      prodotti: function () { return Plug.donazioniProdotti().then(function (r) { return r && r.prodotti || []; }, function () { return []; }); },
      compra: function (id) { return Plug.donazioneCompra({ id: id }); },
      on: function (f) { asc.push(f); }
    };
  }
  return {
    prodotti: function () { return Promise.resolve(window._donProdotti || [{ id: 'mancia_piccola', prezzo: '1,99 €' }, { id: 'mancia_grande', prezzo: '4,99 €' }]); },
    compra: function (id) { window._donComprato = id; setTimeout(function () { asc.forEach(function (f) { f({ esito: window._donEsito || 'grazie', id: id }); }); }, 50); return Promise.resolve(); },
    on: function (f) { asc.push(f); }
  };
})();
