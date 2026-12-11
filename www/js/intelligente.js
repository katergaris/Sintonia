/* Riproduzione intelligente (richiesta di un utente, 2026-12-11): finita la coda, parte la puntata che l'utente
   ascolterebbe di solito. Niente AI né servizi: l'app conta sul telefono cosa si ascolta, quando e dopo cosa.
   S.abitudini = { a: [{p: podcast, h: ora, f: 1 festivo, da: podcast precedente, q: quando}], fin: {pid: n},
                   via: {pid: n} (abbandonate a metà), no: {pid: n} (scelte automatiche interrotte subito) }
   Finché gli ascolti scelti a mano sono meno di MIN_ABITUDINI: prossima non ascoltata dello stesso podcast,
   altrimenti la più recente non ascoltata. */
'use strict';

var MIN_ABITUDINI = 8, MAX_ASCOLTI = 600;
var VI = { auto: null };   // { eid, q }: ultima puntata scelta in automatico

function abitudini() { return S.abitudini || (S.abitudini = { a: [], fin: {}, via: {}, no: {} }); }
function festivo(d) { var g = d.getDay(); return g === 0 || g === 6 ? 1 : 0; }

/* ---------- registrazione ---------- */
function registraAscolto(e, prima) { // una puntata scelta a mano
  var ab = abitudini(), d = new Date();
  ab.a.push({ p: e.pid, h: d.getHours(), f: festivo(d), da: prima || '', q: Date.now() });
  if (ab.a.length > MAX_ASCOLTI) ab.a.splice(0, ab.a.length - MAX_ASCOLTI);
}
function registraFine(e) { var ab = abitudini(); ab.fin[e.pid] = (ab.fin[e.pid] || 0) + 1; }
/* la puntata lasciata per un'altra: abbandonata a metà (segnale debole) o scelta automatica sbagliata (forte) */
function registraCambio(vec) {
  if (!vec) return;
  var ab = abitudini();
  if (VI.auto && VI.auto.eid === vec.id && Date.now() - VI.auto.q < 90000) ab.no[vec.pid] = (ab.no[vec.pid] || 0) + 1;
  else if (!vec.ascoltata && vec.pos > 30 && vec.dur && vec.pos < vec.dur * 0.5) ab.via[vec.pid] = (ab.via[vec.pid] || 0) + 1;
  VI.auto = null;
}
function ultimoPodcast() { // podcast dell'ultimo ascolto se recente (stessa sessione d'ascolto)
  var a = abitudini().a, x = a[a.length - 1];
  return x && Date.now() - x.q < 3 * 36e5 ? x.p : '';
}

/* ---------- candidati: la prossima puntata giusta di ogni podcast ---------- */
function candidati(esclusa) {
  var l = [];
  Object.keys(S.podcast).forEach(function (pid) {
    var ord = puntateOrdinate(pid), e = null;
    for (var i = 0; i < ord.length; i++) {
      var x = ord[i];
      if (x.ascoltata || x.archiviata || x.id === esclusa || S.coda.indexOf(x.id) >= 0) continue;
      if (x.dur && x.pos > x.dur - 30) continue;
      e = x; break;
    }
    if (e) l.push(e);
  });
  return l;
}

/* ---------- scelta ---------- */
function punteggio(e, prima, ab, ora) {
  var a = ab.a, h = ora.getHours(), f = festivo(ora), p = e.pid;
  var dopoPrima = a.filter(function (x) { return x.da === prima; });
  var tr = prima ? dopoPrima.filter(function (x) { return x.p === p; }).length / (dopoPrima.length + 2) : 0;
  var vicini = a.filter(function (x) { var dh = Math.abs(x.h - h); return Math.min(dh, 24 - dh) <= 2; });
  var fascia = vicini.filter(function (x) { return x.p === p; }).length / (vicini.length + 3);
  var stessi = a.filter(function (x) { return x.f === f; });
  var giorno = stessi.filter(function (x) { return x.p === p; }).length / (stessi.length + 3);
  var tot = a.filter(function (x) { return x.p === p; }).length, pref = tot / (a.length + 5);
  var fiducia = ((ab.fin[p] || 0) + 1) / ((ab.fin[p] || 0) + (ab.via[p] || 0) + 2 * (ab.no[p] || 0) + 2);
  var eta = (Date.now() - (e.data || 0)) / 864e5, fresca = Math.exp(-Math.max(0, eta) / 14);
  var s = (3 * tr + 2 * fascia + giorno + 1.5 * pref + 0.4 * fresca) * fiducia;
  if (e.pos > 30) s *= 1.2;                     // già iniziata: si riprende volentieri
  if (!e.file && !reteWifi && S.imp.soloWifi) s *= 0.3; // senza Wi-Fi meglio quelle scaricate
  return { s: s, perche: tr >= Math.max(fascia, giorno, pref) && tr > 0 ? 'dopo' : fascia >= Math.max(giorno, pref) && fascia > 0 ? 'ora' : pref > 0 ? 'spesso' : 'nuova' };
}
function sceltaIntelligente(finita) {
  var ab = abitudini(), manuali = ab.a.length, cand = candidati(finita && finita.id);
  if (!cand.length) return null;
  if (manuali < MIN_ABITUDINI) {
    // finché l'app impara: la prossima dello stesso podcast, altrimenti la più recente non ascoltata
    var stesso = finita && prossimaDelPodcast(finita);
    if (stesso && !stesso.archiviata && S.coda.indexOf(stesso.id) < 0) return { e: stesso, perche: 'stesso' };
    cand.sort(function (a, b) { return (b.data || 0) - (a.data || 0); });
    return { e: cand[0], perche: 'nuova' };
  }
  var prima = finita ? finita.pid : ultimoPodcast(), ora = new Date(), migliore = null;
  cand.forEach(function (e) {
    var x = punteggio(e, prima, ab, ora);
    if (!migliore || x.s > migliore.s) migliore = { e: e, s: x.s, perche: x.perche };
  });
  return migliore;
}
function testoPerche(x) {
  return { dopo: T('Di solito la ascolti dopo questa'), ora: T('Di solito a quest\'ora'), spesso: T('Tra le più ascoltate'), stesso: T('Prossima dello stesso podcast'), nuova: T('La più recente') }[x.perche] || '';
}

/* ---------- Coda: cosa partirà dopo ---------- */
function htmlPoi() {
  if (S.imp.fineCoda !== 'intelligente' || S.coda.length || !S.corrente || altroOra()) return '';
  var cor = puntata(S.corrente), x = cor && sceltaIntelligente(cor);
  if (!x) return '';
  return '<h3 class="sez"><span>' + T('Poi, in automatico') + '</span></h3><div class="poi-perche">' + esc(testoPerche(x)) + '</div>' +
    rigaEp(x.e, true).replace(/<\/div>$/, '') + '<button class="ib" data-a="poiInCoda" data-id="' + x.e.id + '">' + I('piu', 18, 2.2) + '</button></div>';
}
AZ.poiInCoda = function (el) { if (S.coda.indexOf(el.dataset.id) < 0) S.coda.push(el.dataset.id); salvaStato(); render(); };
