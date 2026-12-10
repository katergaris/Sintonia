/* Statistiche d'ascolto (Altro → Statistiche): il servizio nativo conta il tempo vero e il tempo dell'audio
   ogni 5 s di ascolto (anche a schermo spento); qui si raccolgono e si sommano in S.stat.
   S.stat = { dal, g: {giorno: {a, v}}, p: {pid: {a, v}}, s: {podcast|radio|musica: {a, v}} }   (a = audio, v = vero, in secondi) */
'use strict';

function statVuote() { return { dal: Date.now(), g: {}, p: {}, s: {} }; }
function somma(o, k, a, v) { var x = o[k] || (o[k] = { a: 0, v: 0 }); x.a += a; x.v += v; }
function sezioneDi(id) { return id.charAt(0) === 'r' ? 'radio' : id.charAt(0) === 'm' ? 'musica' : id.charAt(0) === 'b' ? 'audiolibri' : 'podcast'; }

function raccogliStatistiche() {
  return Lettore.statistiche().then(function (l) {
    if (!l.length) return false;
    if (!S.stat) S.stat = statVuote();
    l.forEach(function (x) {
      var a = Math.max(0, +x.audio || 0), v = Math.max(0, +x.vero || 0), sez = sezioneDi(x.id);
      somma(S.stat.g, x.giorno, a, v);
      somma(S.stat.s, sez, a, v);
      if (sez === 'podcast') { var e = puntata(x.id); if (e) somma(S.stat.p, e.pid, a, v); }
    });
    // giorni più vecchi di due anni: non servono al riepilogo
    var limite = giornoDi(Date.now() - 730 * 864e5);
    Object.keys(S.stat.g).forEach(function (g) { if (g < limite) delete S.stat.g[g]; });
    salvaStato();
    return true;
  }, function () { return false; });
}
function giornoDi(ms) { var d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function oreTesto(sec) { return sec >= 60 ? durataBreve(sec) : sec > 0 ? '< 1 min' : '0 min'; }
function totaleDal(ms) {
  var da = giornoDi(ms), t = { a: 0, v: 0 };
  Object.keys((S.stat || {}).g || {}).forEach(function (g) { if (g >= da) { t.a += S.stat.g[g].a; t.v += S.stat.g[g].v; } });
  return t;
}
function totaleStat() {
  var t = { a: 0, v: 0 };
  Object.keys((S.stat || {}).s || {}).forEach(function (k) { t.a += S.stat.s[k].a; t.v += S.stat.s[k].v; });
  return t;
}

function pagStatistiche() {
  var st = S.stat || statVuote(), tot = totaleStat(), pod = st.s.podcast || { a: 0, v: 0 };
  var oggi = new Date(), lun = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - (oggi.getDay() + 6) % 7), mese = new Date(oggi.getFullYear(), oggi.getMonth(), 1);
  var set = totaleDal(lun.getTime()), mes = totaleDal(mese.getTime());
  // ultimi 7 giorni
  var giorni = [];
  for (var i = 6; i >= 0; i--) { var d = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - i), g = st.g[giornoDi(d.getTime())]; giorni.push({ d: d, v: g ? g.v : 0 }); }
  var max = Math.max.apply(null, giorni.map(function (x) { return x.v; }).concat([60]));
  var top = Object.keys(st.p).filter(function (pid) { return S.podcast[pid]; }).sort(function (a, b) { return st.p[b].v - st.p[a].v; }).slice(0, 5);
  var h = testa(T('Statistiche'), '', true) +
    '<div class="stat-big"><b>' + oreTesto(tot.v) + '</b><span>' + T('di ascolto dal') + ' ' + new Date(st.dal).toLocaleDateString(LINGUA, { day: 'numeric', month: 'long', year: 'numeric' }) + '</span></div>' +
    '<div class="stat-due"><div><b>' + oreTesto(set.v) + '</b><span>' + T('Questa settimana') + '</span></div><div><b>' + oreTesto(mes.v) + '</b><span>' + T('Questo mese') + '</span></div></div>' +
    '<div class="stat-barre">' + giorni.map(function (x) {
      return '<div class="b"><i style="height:' + Math.max(x.v ? 4 : 0, x.v / max * 100) + '%"></i><span>' + x.d.toLocaleDateString(LINGUA, { weekday: 'narrow' }) + '</span></div>';
    }).join('') + '</div>' +
    '<h3 class="sez">' + T('Tempo risparmiato') + '</h3><div class="lista">' +
    '<div class="voce"><span class="t">' + T('Velocità e silenzi') + '</span><span class="v">' + oreTesto(Math.max(0, pod.a - pod.v)) + '</span></div></div>' +
    '<h3 class="sez">' + T('Per sezione') + '</h3><div class="lista">' +
    [['podcast', 'mic', T('Podcast')], ['audiolibri', 'libro', T('Audiolibri')], ['radio', 'radio', T('Radio')], ['musica', 'nota', T('Musica')]].map(function (x) {
      return '<div class="voce">' + I(x[1], 22) + '<span class="t">' + x[2] + '</span><span class="v">' + oreTesto((st.s[x[0]] || { v: 0 }).v) + '</span></div>';
    }).join('') + '</div>';
  if (top.length) h += '<h3 class="sez">' + T('Podcast più ascoltati') + '</h3>' + top.map(function (pid, i) {
    var p = S.podcast[pid];
    return '<div class="riga" data-a="apriPod" data-id="' + pid + '"><span class="pos-top">' + (i + 1) + '</span><div class="c">' + cop(p) + '</div><div class="t"><b>' + esc(p.titolo) + '</b><span>' + oreTesto(st.p[pid].v) + '</span></div></div>';
  }).join('');
  return h;
}
function rigaStatistiche() {
  return '<button class="voce" data-a="statistiche">' + I('grafico', 22) + '<span class="t">' + T('Statistiche') + '</span><span class="v">' + oreTesto(totaleStat().v) + '</span></button>';
}
AZ.statistiche = function () { raccogliStatistiche().then(function () { apri({ tipo: 'statistiche' }); }); };
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') raccogliStatistiche().then(function (c) { if (c && V.pila.length && V.pila[V.pila.length - 1].tipo === 'statistiche') render(); }); });
setTimeout(raccogliStatistiche, 3000);
