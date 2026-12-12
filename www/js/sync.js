/* Sincronizzazione tra telefoni tramite la cartella nascosta dell'app nel Google Drive dell'utente.
   Un solo file (sintonia-sync.json). Ogni voce (podcast, stato di una puntata, blocco della libreria) ha l'ora
   dell'ultima modifica: in un'unione vince la più recente. Le modifiche locali si trovano confrontando lo stato di
   adesso con quello dell'ultima sincronizzazione (S.syncBase in IndexedDB), così non serve segnare l'ora in ogni
   punto dell'app che cambia qualcosa. */
'use strict';

var SYNC_FILE = 'sintonia-sync.json';
var SYNC_BLOCCHI = ['ordine', 'cartelle', 'coda', 'segnalibri', 'imp', 'radio', 'ordineR'];
var SYNC_IMP_LOCALI = { sezione: 1, ultimoAgg: 1, sistemaNuove1: 1, sync: 1, syncEmail: 1, syncUltima: 1, zavorra: 1 };
var syncInCorso = null, syncErrore = '', syncAccensione = false;
/* rotellina accanto a "Google Drive" mentre sincronizza, anche nei giri automatici: si aggiorna solo il segno, senza ridisegnare */
function syncSegno() {
  var el = document.querySelector('.sync-segno');
  // durante l'accensione la rotellina sta già al posto dell'interruttore: una sola
  if (el) el.classList.toggle('on', !!syncInCorso && !syncAccensione);
}

/* ---------- Drive (REST) ---------- */
var Remoto = {
  _id: null,
  _chiama: function (url, opz, giro) {
    return Drive.token(false).then(function (r) {
      opz = opz || {}; opz.headers = Object.assign({ Authorization: 'Bearer ' + r.token }, opz.headers || {});
      return fetch(url, opz).then(function (res) {
        if (res.status === 401 && !giro) return Drive.scaduto(r.token).then(function () { return Remoto._chiama(url, opz, true); });
        if (!res.ok) throw new Error('Drive ' + res.status);
        return res;
      });
    });
  },
  leggi: function () {
    var q = encodeURIComponent("name='" + SYNC_FILE + "'");
    return Remoto._chiama('https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,modifiedTime)&q=' + q)
      .then(function (r) { return r.json(); })
      .then(function (l) {
        var f = l.files && l.files[0];
        Remoto._id = f ? f.id : null;
        if (!f) return null;
        return Remoto._chiama('https://www.googleapis.com/drive/v3/files/' + f.id + '?alt=media').then(function (r) { return r.json(); });
      });
  },
  elimina: function () {
    return Remoto.leggi().then(function () {
      if (!Remoto._id) return;
      return Remoto._chiama('https://www.googleapis.com/drive/v3/files/' + Remoto._id, { method: 'DELETE' }).then(function () { Remoto._id = null; });
    });
  },
  scrivi: function (dati) {
    var meta = Remoto._id ? {} : { name: SYNC_FILE, parents: ['appDataFolder'] };
    var confine = 'sintonia' + Date.now();
    var corpo = '--' + confine + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) +
      '\r\n--' + confine + '\r\nContent-Type: application/json\r\n\r\n' + JSON.stringify(dati) + '\r\n--' + confine + '--';
    var url = Remoto._id ? 'https://www.googleapis.com/upload/drive/v3/files/' + Remoto._id + '?uploadType=multipart'
      : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
    return Remoto._chiama(url, { method: Remoto._id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + confine }, body: corpo })
      .then(function (r) { return r.json(); }).then(function (f) { if (f && f.id) Remoto._id = f.id; });
  }
};

/* ---------- stato locale in forma confrontabile ---------- */
function syncFoto() {
  var f = { pod: {}, ep: {}, blocchi: {} };
  Object.keys(S.podcast).forEach(function (pid) {
    var p = S.podcast[pid];
    f.pod[pid] = { url: p.url, imp: p.imp || {}, avvisi: !!(p.imp && p.imp.avvisi), via: false, titolo: p.titolo, img: p.img || '', aggiunto: p.aggiunto || 0 };
  });
  Object.keys(S.ep).forEach(function (pid) {
    S.ep[pid].forEach(function (e) {
      if (e.pos > 0 || e.ascoltata || e.archiviata) f.ep[e.id] = { pid: pid, guid: e.guid, pos: Math.round(e.pos || 0), a: !!e.ascoltata, r: !!e.archiviata };
    });
  });
  var imp = {}; Object.keys(S.imp).forEach(function (k) { if (!SYNC_IMP_LOCALI[k]) imp[k] = S.imp[k]; });
  f.blocchi = { ordine: S.ordine, cartelle: S.cartelle, coda: S.coda, segnalibri: S.segnalibri, imp: imp, radio: syncRadio(), ordineR: S.ordineR };
  return f;
}
function syncRadio() { // solo le preferite: recenti e in ascolto restano del telefono
  var o = {}; S.ordineR.forEach(function (x) { if (x.t === 'p' && S.radio[x.id]) o[x.id] = S.radio[x.id]; });
  Object.keys(S.cartelle).forEach(function (c) { S.cartelle[c].pids.forEach(function (id) { if (S.radio[id]) o[id] = S.radio[id]; }); });
  return o;
}
var syncChiavePod = function (v) { return JSON.stringify([v.url, v.imp, v.via]); };
var syncChiaveEp = function (v) { return JSON.stringify([v.pos, v.a, v.r]); };

/* Voci con l'ora: quelle cambiate rispetto all'ultima sincronizzazione prendono l'ora di adesso. */
function syncLocale(base, ora) {
  var f = syncFoto(), out = { pod: {}, ep: {}, blocchi: {} };
  // prima sincronizzazione di questo telefono: quello che c'è già vale meno di quello che è già su Drive
  if (!base) ora = 1;
  base = base || { pod: {}, ep: {}, blocchi: {} };
  Object.keys(f.pod).forEach(function (k) {
    var b = base.pod[k], v = f.pod[k];
    v.t = b && syncChiavePod(b) === syncChiavePod(v) ? b.t : ora; out.pod[k] = v;
  });
  Object.keys(base.pod).forEach(function (k) { // tolto da questo telefono
    if (out.pod[k]) return;
    var b = base.pod[k];
    out.pod[k] = b.via ? b : { url: b.url, imp: {}, via: true, t: ora };
  });
  Object.keys(f.ep).forEach(function (k) {
    var b = base.ep[k], v = f.ep[k];
    v.t = b && syncChiaveEp(b) === syncChiaveEp(v) ? b.t : ora; out.ep[k] = v;
  });
  Object.keys(base.ep).forEach(function (k) {
    if (out.ep[k]) return;
    var b = base.ep[k];
    // tornata allo stato iniziale qui, oppure la puntata non c'è (podcast non ancora letto): nel secondo caso resta com'era
    if (idx[k] && (b.pos || b.a || b.r)) out.ep[k] = { pid: b.pid, guid: b.guid, pos: 0, a: false, r: false, t: ora };
    else out.ep[k] = b;
  });
  SYNC_BLOCCHI.forEach(function (n) {
    var b = base.blocchi[n], v = f.blocchi[n];
    out.blocchi[n] = { v: v, t: b && JSON.stringify(b.v) === JSON.stringify(v) ? b.t : ora };
  });
  return out;
}

function syncUnisci(a, b) { // vince l'ora più recente; a parità b (il remoto)
  var out = { pod: {}, ep: {}, blocchi: {} };
  ['pod', 'ep', 'blocchi'].forEach(function (g) {
    var ka = (a && a[g]) || {}, kb = (b && b[g]) || {};
    Object.keys(ka).concat(Object.keys(kb)).forEach(function (k) {
      var x = ka[k], y = kb[k];
      out[g][k] = !x ? y : !y ? x : (x.t || 0) > (y.t || 0) ? x : y;
    });
  });
  return out;
}

/* ---------- applicazione al telefono ---------- */
function syncApplica(unito, locale) {
  var cambiati = {}, nuovi = [];
  Object.keys(unito.pod).forEach(function (pid) {
    var u = unito.pod[pid], p = S.podcast[pid];
    if (u.via) { if (p) disiscrivi(pid); return; }
    if (!p) { nuovi.push(u); return; }
    if (JSON.stringify(p.imp || {}) !== JSON.stringify(u.imp || {})) { p.imp = u.imp || {}; cambiati[pid] = 1; }
  });
  return Promise.all(nuovi.map(function (u) {
    return iscrivi(u.url).then(function (pid) { if (S.podcast[pid]) { S.podcast[pid].imp = u.imp || {}; if (u.aggiunto) S.podcast[pid].aggiunto = u.aggiunto; cambiati[pid] = 1; } }, function () {});
  })).then(function () {
    Object.keys(unito.ep).forEach(function (eid) {
      var u = unito.ep[eid], e = idx[eid];
      if (!e) return;
      var pos = u.pos || 0;
      if (Math.round(e.pos || 0) === pos && !!e.ascoltata === !!u.a && !!e.archiviata === !!u.r) return;
      if (S.corrente === eid && playing) return; // non si sposta quello che si sta ascoltando
      e.pos = pos; e.ascoltata = !!u.a; e.archiviata = !!u.r;
      if (e.ascoltata || e.archiviata) e.nuova = false;
      cambiati[e.pid] = 1;
    });
    var bl = unito.blocchi, lo = locale.blocchi, struttura = false;
    SYNC_BLOCCHI.forEach(function (n) {
      if (!bl[n] || bl[n] === lo[n]) return; // nell'unione ha vinto la versione di questo telefono
      var v = JSON.parse(JSON.stringify(bl[n].v));
      if (n === 'imp') { for (var k in v) if (!SYNC_IMP_LOCALI[k]) S.imp[k] = v[k]; }
      else if (n === 'radio') { for (var r in v) S.radio[r] = Object.assign(S.radio[r] || {}, v[r]); }
      else S[n] = v;
      struttura = true;
    });
    if (struttura) syncSistema();
    Object.keys(cambiati).forEach(function (pid) { salvaPodcast(pid); });
    salvaStato();
    return Object.keys(cambiati).length > 0 || struttura || nuovi.length > 0;
  });
}
function syncSistema() { // ordine e cartelle coerenti con i podcast presenti su questo telefono
  S.cartelle = S.cartelle || {};
  Object.keys(S.cartelle).forEach(function (c) { S.cartelle[c].pids = (S.cartelle[c].pids || []).filter(function (p) { return S.podcast[p] || S.radio[p]; }); });
  S.ordine = (S.ordine || []).filter(function (o) { return o.t === 'c' ? S.cartelle[o.id] : S.podcast[o.id]; });
  S.ordineR = (S.ordineR || []).filter(function (o) { return o.t === 'c' ? S.cartelle[o.id] : S.radio[o.id]; });
  var presenti = {};
  S.ordine.forEach(function (o) { if (o.t === 'p') presenti[o.id] = 1; else S.cartelle[o.id].pids.forEach(function (p) { presenti[p] = 1; }); });
  Object.keys(S.podcast).forEach(function (pid) { if (!presenti[pid]) S.ordine.push({ t: 'p', id: pid, dim: '1' }); });
  S.coda = (S.coda || []).filter(function (e) { return idx[e]; });
  S.segnalibri = S.segnalibri || [];
}

/* ---------- giro completo ---------- */
function sincronizza(motivo) {
  if (!S.imp.sync) return Promise.resolve(false);
  if (syncInCorso) return syncInCorso;
  var ora = Date.now(), base;
  syncInCorso = DB.leggi('syncBase').then(function (b) {
    base = b;
    return Remoto.leggi();
  }).then(function (remoto) {
    if (remoto && remoto.app !== 'sintonia') remoto = null;
    var locale = syncLocale(base, ora);
    var unito = syncUnisci(locale, remoto);
    return syncApplica(unito, locale).then(function (cambiato) {
      // dopo l'applicazione si rifà la foto: dentro ci sono anche i podcast appena iscritti
      var finale = syncUnisci(syncLocale(unito, ora), unito);
      finale.app = 'sintonia'; finale.formato = 1; finale.agg = ora;
      var uguale = remoto && JSON.stringify(syncSenzaAgg(remoto)) === JSON.stringify(syncSenzaAgg(finale));
      return (uguale ? Promise.resolve() : Remoto.scrivi(finale)).then(function () {
        return DB.scrivi('syncBase', finale);
      }).then(function () { return cambiato; });
    });
  }).then(function (cambiato) {
    syncErrore = ''; S.imp.syncUltima = Date.now(); salvaStato();
    if (cambiato) { rifaiIndice(); render(); }
    else if (V.scheda === 'altro' && !V.pila.length) render();
    return cambiato;
  }, function (e) {
    syncErrore = String(e && (e.message || e.code) || e);
    if (V.scheda === 'altro' && !V.pila.length) render();
    throw e;
  }).finally(function () { syncInCorso = null; syncSegno(); });
  syncSegno();
  return syncInCorso;
}
function syncSenzaAgg(d) { var c = {}; for (var k in d) if (k !== 'agg') c[k] = d[k]; return c; }

/* accensione dall'interfaccia: chiede l'account Google (una volta) e fa il primo giro */
function syncAccendi() {
  return Drive.token(true).then(function (r) {
    S.imp.sync = true; S.imp.syncEmail = r.email || ''; salvaStato();
    return sincronizza('accensione');
  });
}
function syncSpegni() { S.imp.sync = false; S.imp.syncEmail = ''; Remoto._id = null; salvaStato(); return Drive.esci().then(function () { return DB.scrivi('syncBase', null); }); }

/* quando: all'avvio, quando si torna nell'app, quando si esce e ogni 10 minuti con l'app aperta */
var syncTimer = null;
function syncPianifica() {
  clearInterval(syncTimer);
  syncTimer = setInterval(function () { if (document.visibilityState === 'visible') sincronizza('timer').catch(function () {}); }, 10 * 60000);
}
document.addEventListener('visibilitychange', function () { if (S.imp.sync) sincronizza(document.visibilityState).catch(function () {}); });

/* ---------- interfaccia (Altro) ---------- */
function syncRighe() {
  var on = !!S.imp.sync, quando = S.imp.syncUltima ? dataBreve(S.imp.syncUltima) + ' ' + new Date(S.imp.syncUltima).toTimeString().slice(0, 5) : T('Mai');
  return '<h3 class="sez">' + T('Sincronizzazione') + '</h3><div class="lista">' +
    '<button class="voce" data-a="syncInt">' + I('nuvola', 22) + '<span class="t">Google Drive' + (on && S.imp.syncEmail ? '<small>' + esc(S.imp.syncEmail) + '</small>' : '') + '</span>' +
    '<span class="sync-segno' + (syncInCorso && !syncAccensione ? ' on' : '') + '"><span class="carica"></span></span>' +
    (syncAccensione ? '<span class="int-attesa"><span class="carica"></span></span>' : '<span class="int' + (on ? ' on' : '') + '"></span>') + '</button>' +
    (on ? '<button class="voce" data-a="syncOra">' + I('aggiorna', 22) + '<span class="t">' + T('Sincronizza ora') + '</span><span class="v">' +
      (syncInCorso ? '…' : syncErrore ? T('Non riuscita') : quando) + '</span></button>' : '') + '</div>';
}
function syncMessaggio(e) {
  var c = e && (e.code || e.message) ? (e.code || '') + ' ' + (e.message || '') : String(e);
  if (/consenso/.test(c)) return;
  // il codice tra parentesi serve a capire il motivo (10 = pacchetto o impronta SHA-1 non registrati nel progetto Google)
  var cod = (/google (\d+)/.exec(c) || [])[1] || (/google /.test(c) ? '?' : '');
  if (/annullato/.test(c)) { var dett = c.replace(/^.*annullato\s*/, '').trim(); toast(T('Accesso a Google annullato') + (dett ? ' (' + dett + ')' : '')); return; }
  // dopo il codice c'è il messaggio di Google: serve a capire il motivo, si mostra per intero
  var dett = cod ? c.replace(/^.*?google\s*/, '').trim() : '';
  toast((cod || /nondisponibile|google/.test(c) ? T('Accesso a Google non disponibile') : T('Sincronizzazione non riuscita')) + (dett ? ' (' + dett + ')' : ''));
}
AZ.syncInt = function () {
  if (S.imp.sync) {
    conferma(T('Eliminare anche i dati su Google Drive?'), T('Elimina'), true).then(function (si) {
      (si ? Remoto.elimina().catch(function () { toast(T('Sincronizzazione non riuscita')); }) : Promise.resolve()).then(syncSpegni).then(render);
    });
    return;
  }
  if (syncAccensione) return;
  // dal tocco alla risposta l'interruttore mostra la rotellina: dopo la scelta dell'account non sembra bloccato
  syncAccensione = true; render();
  syncAccendi().then(function () { syncAccensione = false; toast(T('Sincronizzazione attiva')); render(); },
    function (e) { syncAccensione = false; S.imp.sync = false; salvaStato(); syncMessaggio(e); render(); });
};
AZ.syncOra = function () { var p = sincronizza('manuale'); render(); p.then(function () { render(); }, function (e) { syncMessaggio(e); render(); }); };
