/* Android Auto: l'app scrive la libreria (files/auto.json, letto da AutoLibreria.java) quando cambia;
   tornando nell'app dopo aver scelto qualcosa in auto, l'app adotta quello che sta suonando. */
'use strict';

function datiAuto() {
  var ep = {}, limita = function (l, n) { return l.filter(Boolean).slice(0, n); };
  function metti(e) {
    if (!e || ep[e.id]) return e && e.id;
    var p = S.podcast[e.pid] || {}, img = e.img || p.img || '';
    ep[e.id] = { t: e.titolo, p: p.titolo || '', img: /^https?:/.test(img) ? img : '', url: e.file || e.url, pos: Math.round(e.pos || 0), dur: Math.round(e.dur || 0) };
    return e.id;
  }
  var coda = limita([S.corrente].concat(S.coda).map(puntata), 60).map(metti);
  var novita = limita(tutteNuove(), 50).map(metti);
  var scar = limita(scaricate().sort(function (a, b) { return (b.fileData || 0) - (a.fileData || 0); }), 50).map(metti);
  var podcast = (window.ordinePodcast ? ordinePodcast() : Object.keys(S.podcast)).map(function (pid) {
    var p = S.podcast[pid];
    return { id: pid, t: p.titolo, img: /^https?:/.test(p.img || '') ? p.img : '', ep: limita(puntateOrdinate(pid).filter(function (e) { return !e.archiviata; }), 25).map(metti) };
  });
  var radio = (window.radioPreferite ? radioPreferite() : []).map(function (id) { var r = S.radio[id]; return { id: id, t: r.titolo, url: r.url, img: /^https?:/.test(r.img || '') ? r.img : '', hls: !!r.hls }; });
  var libri = (window.libriVisibili ? libriVisibili() : []).filter(function (l) { return l.file && l.file.length; })
    .sort(function (a, b) { return (b.ultimo || 0) - (a.ultimo || 0); }).slice(0, 30).map(function (l) {
      return { id: l.id, t: l.titolo, a: l.autore || '', img: /^https?:/.test(l.cop || '') ? l.cop : '', file: l.file.map(function (f) { return { url: f.loc || f.uri, t: f.tit || f.nome }; }), i: l.pos.i, pos: l.pos.t || 0 };
    });
  return { t: { coda: T('Coda'), novita: T('Novità'), scaricate: T('Scaricate'), podcast: T('Podcast'), radio: T('Radio'), libri: T('Audiolibri') },
    ep: ep, coda: coda, novita: novita, scaricate: scar, podcast: podcast, radio: radio, libri: libri };
}
var autoUltimo = '', tAuto = null;
function scriviAutoOra() {
  clearTimeout(tAuto); tAuto = null;
  try {
    var j = JSON.stringify(datiAuto());
    if (j === autoUltimo) return;
    autoUltimo = j; Sistema.autoLibreria(j);
  } catch (e) { console.warn('auto', e); }
}
/* al massimo una scrittura ogni 20 s (lo stato si salva spesso durante l'ascolto); subito quando l'app va in secondo piano */
function scriviAuto() { if (!tAuto) tAuto = setTimeout(scriviAutoOra, 20000); }
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') scriviAutoOra(); });

/* al ritorno nell'app: se in auto (o da un'altra app) è partito altro, l'app lo prende come suo */
function adottaNativo(st) {
  if (!st || !st.pronto || !st.id || !(st.vuole || st.playing)) return false;
  var id = String(st.id);
  if (id.charAt(0) === 'e' && puntata(id) && (altroOra() || S.corrente !== id)) {
    S.radioOra = null; brano = ''; S.musicaOra = null; S.libroOra = null;
    S.corrente = id; S.coda = S.coda.filter(function (x) { return x !== id; });
    var e = puntata(id); if (st.pos) e.pos = st.pos; playing = true;
  } else if (id.charAt(0) === 'r' && S.radio[id] && S.radioOra !== id) {
    S.musicaOra = null; S.libroOra = null; S.radioOra = id; playing = true;
  } else if (id.charAt(0) === 'b' && id.indexOf(':') > 0 && S.libri && S.libri[id.split(':')[0]] && S.libroOra !== id.split(':')[0]) {
    S.radioOra = null; brano = ''; S.musicaOra = null; S.libroOra = id.split(':')[0]; playing = true;
    if (window.libroStato) libroStato(st);
  } else return false;
  salvaStato(); renderMini(); aggiornaPlay(); render();
  return true;
}
setTimeout(scriviAutoOra, 4000);
