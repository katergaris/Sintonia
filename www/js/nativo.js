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
  var asc = { stato: [], fine: [], errore: [], timer: [] };
  function emetti(t, d) { asc[t].forEach(function (f) { f(d); }); }

  if (Plug) {
    ['stato', 'fine', 'errore', 'timer'].forEach(function (t) {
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
      capitoli: function (id) { return Plug.leggiCapitoli({ id: id }); },
      salti: function (i, a) { return Plug.salti({ indietro: i, avanti: a }); },
      timer: function (min, fine) { return Plug.timer({ minuti: min || 0, fine: !!fine }); },
      ferma: function () { return Plug.ferma(); },
      stato: function () { return Plug.leggiStato(); }
    };
  }

  // browser: <audio>
  var a = new Audio(), idCorr = null, tTimer = null, fineEp = false;
  a.preload = 'auto';
  function st() {
    return { pronto: true, id: idCorr, pos: a.currentTime || 0, dur: isFinite(a.duration) ? a.duration : 0, playing: !a.paused, caricamento: a.readyState < 3 && !a.paused, vel: a.playbackRate };
  }
  ['timeupdate', 'play', 'pause', 'loadedmetadata', 'waiting', 'playing'].forEach(function (e) {
    a.addEventListener(e, function () { emetti('stato', st()); });
  });
  a.addEventListener('ended', function () { emetti('fine', { id: idCorr }); });
  a.addEventListener('error', function () { emetti('errore', { errore: 'audio' }); });
  return {
    on: function (t, f) { asc[t].push(f); },
    carica: function (o) {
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
    capitoli: function () { return Promise.resolve({ capitoli: window._capFile || [] }); },
    salti: function () { return Promise.resolve(); },
    timer: function (min, fine) {
      clearTimeout(tTimer); fineEp = !!fine;
      if (min) tTimer = setTimeout(function () { a.pause(); emetti('timer', {}); }, min * 60000);
      return Promise.resolve();
    },
    ferma: function () { a.pause(); a.removeAttribute('src'); idCorr = null; return Promise.resolve(); },
    stato: function () { return Promise.resolve(st()); },
    _fineEpisodio: function () { return fineEp; }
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
      testi: function (o) { return Plug.testi(o).catch(function () {}); }
    };
  }
  return {
    onIndietro: function (f) { asc.push(f); window._indietro = function () { asc.forEach(function (g) { g(); }); }; }, esci: function () { return Promise.resolve(); },
    onAvviso: function (f) { window._avviso = f; }, leggiAvviso: function () { return Promise.resolve(null); },
    permessoNotifiche: function () { return Promise.resolve(true); },
    impostaAvvisi: function (o) { window._ultimiAvvisi = o; return Promise.resolve(); }, controllaOra: function () { return Promise.resolve(); },
    temaSistema: function () { return Promise.resolve({}); }, barre: function (s) { window._barre = s; return Promise.resolve(); }, testi: function (o) { window._testi = o; return Promise.resolve(); }
  };
})();

/* Accesso a Google Drive (solo la cartella nascosta dell'app) per la sincronizzazione. */
var Drive = {
  token: function (interattivo) {
    if (!(NATIVO && Plug)) return Promise.reject({ code: 'nondisponibile', message: 'nondisponibile' });
    return Plug.driveToken({ interattivo: !!interattivo });
  },
  scaduto: function (t) { return NATIVO && Plug ? Plug.driveTokenScaduto({ token: t }) : Promise.resolve(); }
};
