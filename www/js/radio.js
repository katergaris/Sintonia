/* Sezione Radio: catalogo radio-browser.info, preferite nella griglia, lettore in diretta, brani ascoltati. */
'use strict';

/* ---------- catalogo ----------
   Come chiede radio-browser: server presi dall'elenco e in ordine casuale, il successivo se uno non risponde. */
var RB = { server: null, riserva: ['de1.api.radio-browser.info', 'de2.api.radio-browser.info', 'fi1.api.radio-browser.info'] };
function rbLeggi(url) {
  var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 10000);
  return fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'Sintonia/1.0' } }).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function (j) { clearTimeout(t); return j; }, function (e) { clearTimeout(t); throw e; });
}
function rbServer() {
  if (RB.server) return Promise.resolve(RB.server);
  return rbLeggi('https://all.api.radio-browser.info/json/servers').then(function (l) {
    var n = {};
    l.forEach(function (x) { if (x.name) n[x.name] = 1; });
    return Object.keys(n);
  }).catch(function () { return []; }).then(function (l) {
    l.sort(function () { return Math.random() - .5; });
    RB.riserva.forEach(function (s) { if (l.indexOf(s) < 0) l.push(s); });
    return RB.server = l;
  });
}
function rb(percorso) {
  return rbServer().then(function (l) {
    return l.reduce(function (p, s) {
      return p.catch(function () { return rbLeggi('https://' + s + '/json/' + percorso); });
    }, Promise.reject(new Error('nessun server')));
  });
}
function rbStazione(x) {
  return { id: 'r' + hash(x.stationuuid), uuid: x.stationuuid, titolo: (x.name || '').trim() || T('Radio'), url: x.url_resolved || x.url, img: x.favicon || '', sito: x.homepage || '',
    genere: (x.tags || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 2).join(', '), paese: x.countrycode || '', codec: x.codec || '', bit: x.bitrate || 0, hls: !!x.hls };
}
var R_QUANTE = 60;
function rbCerca(filtri, da) {
  var q = Object.keys(filtri).map(function (k) { return k + '=' + encodeURIComponent(filtri[k]); }).join('&');
  return rb('stations/search?' + q + '&hidebroken=true&order=clickcount&reverse=true&limit=' + R_QUANTE + '&offset=' + (da || 0)).then(function (l) {
    return { piene: l.length >= R_QUANTE, r: l.filter(function (x) { return /^https?:/i.test(x.url_resolved || x.url || ''); }).map(rbStazione) };
  });
}
var GENERI = [['Pop', 'pop'], ['Rock', 'rock'], ['Dance', 'dance'], [T('Elettronica'), 'electronic'], ['House', 'house'], ['Hip hop', 'hip hop'], ['R&B', 'rnb'], ['Jazz', 'jazz'], ['Blues', 'blues'], ['Soul', 'soul'], [T('Classica'), 'classical'], ['Lounge', 'lounge'], ['Chillout', 'chillout'], ['Ambient', 'ambient'], ['Metal', 'metal'], ['Indie', 'indie'], ['Reggae', 'reggae'], ['Country', 'country'], [T('Latina'), 'latin'], [T('Anni 60'), '60s'], [T('Anni 70'), '70s'], [T('Anni 80'), '80s'], [T('Anni 90'), '90s'], ['Oldies', 'oldies'], [T('Notizie'), 'news'], [T('Parlato'), 'talk'], [T('Sport'), 'sports'], [T('Cultura'), 'culture'], [T('Religione'), 'christian']];
function nomePaese(cc) {
  try { return new Intl.DisplayNames([LINGUA], { type: 'region' }).of(cc) || cc; } catch (e) { return cc; }
}
function bandiera(cc) { return /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(127397 + cc.charCodeAt(0), 127397 + cc.charCodeAt(1)) : ''; }

/* ---------- modello ---------- */
function inRadio() { return S.imp.sezione === 'radio'; }
/* qualcosa che non è una puntata è caricato nel lettore: radio, musica o audiolibro */
function altroOra() { return !!(S.radioOra || S.musicaOra || S.libroOra); }
function suonaEp(eid) { return playing && !altroOra() && eid === S.corrente; }
function radioOra() { return S.radioOra ? S.radio[S.radioOra] : null; }
function preferita(id) { return !!S.ordineR.find(function (o) { return o.t === 'p' && o.id === id; }) || !!cartellaDi(id); }
function radioPreferite() { // nell'ordine della griglia, cartelle comprese
  var l = [];
  S.ordineR.forEach(function (o) { if (o.t === 'p') l.push(o.id); else if (S.cartelle[o.id]) l = l.concat(S.cartelle[o.id].pids); });
  return l.filter(function (id) { return S.radio[id]; });
}
function aggiungiPreferita(r) {
  if (!S.radio[r.id]) S.radio[r.id] = r;
  if (!preferita(r.id)) S.ordineR.push({ t: 'p', id: r.id, dim: '1' });
  salvaStato();
}
function togliPreferita(id) {
  S.ordineR = S.ordineR.filter(function (o) { return !(o.t === 'p' && o.id === id); });
  Object.keys(S.cartelle).forEach(function (c) { S.cartelle[c].pids = S.cartelle[c].pids.filter(function (x) { return x !== id; }); });
  pulisciRadio(); salvaStato();
}
function pulisciRadio() { // restano preferite, recenti e quella in ascolto
  S.recentiR = S.recentiR.filter(function (id) { return S.radio[id]; }).slice(0, 30);
  Object.keys(S.radio).forEach(function (id) { if (id !== S.radioOra && S.recentiR.indexOf(id) < 0 && !preferita(id)) delete S.radio[id]; });
}

/* ---------- riproduzione ---------- */
var brano = '', radioDa = 0, radioKo = false;
function perLettore(r) { return { id: r.id, url: r.url, titolo: r.titolo, autore: '', img: r.img || '', hls: !!r.hls }; }
function elencoVicine(r) { // quelle raggiungibili con avanti e indietro
  var l = radioPreferite();
  if (l.indexOf(r.id) < 0) l.unshift(r.id);
  return l.map(function (id) { return perLettore(S.radio[id] || r); });
}
function segnaRecente(id) {
  S.recentiR = [id].concat(S.recentiR.filter(function (x) { return x !== id; }));
  pulisciRadio(); salvaStato();
  var r = S.radio[id];
  if (r && r.uuid) rb('url/' + r.uuid).catch(function () {}); // conteggio degli ascolti chiesto dal catalogo
}
function suonaRadio(r) {
  var e = S.corrente && puntata(S.corrente);
  if (e && !altroOra()) salvaPuntata(e);
  if (!S.radio[r.id]) S.radio[r.id] = r;
  r = S.radio[r.id];
  S.musicaOra = null;
  S.radioOra = r.id; brano = ''; radioKo = false; radioDa = Date.now(); S.libroOra = null;
  playing = true; inCarica = true;
  if (V.timerEp) { V.timerEp = false; Lettore.timer(0, false); }
  segnaRecente(r.id);
  var o = perLettore(r);
  o.radio = true; o.pos = 0; o.vel = 1; o.play = true; o.elenco = elencoVicine(r);
  Lettore.carica(o).then(function () { voceForte(); return Lettore.silenzi(false); }).catch(function (err) { radioErrore(); console.error(err); });
  render();
}
function radioErrore() {
  playing = false; inCarica = false; radioKo = true;
  aggiornaRadio(); toast(T('Radio non raggiungibile'));
}
function ppRadio() {
  var r = radioOra(); if (!r) return;
  if (playing) { Lettore.pausa(); return; }
  Lettore.stato().then(function (st) {
    if (NATIVO && st && st.id === r.id && !radioKo) Lettore.play(); // la parte nativa riparte dalla diretta
    else suonaRadio(r);
  });
}
function cambiaRadio(verso) {
  var l = radioPreferite(), r = radioOra(); if (!r || !l.length) return;
  var i = l.indexOf(r.id), n = i < 0 ? (verso > 0 ? 0 : l.length - 1) : (i + verso + l.length) % l.length;
  if (l[n] !== r.id) suonaRadio(S.radio[l[n]]);
}
/* stato del lettore quando suona una radio; true = gestito */
function radioStato(d) {
  if (!S.radioOra) return !!(d.id && d.id.charAt(0) === 'r'); // evento in ritardo di una radio appena lasciata
  if (!d.id || d.id.charAt(0) !== 'r') return true;           // evento in ritardo di una puntata appena lasciata
  if (d.id !== S.radioOra) {
    if (!S.radio[d.id] || Date.now() - radioDa < 2500) return true;
    S.radioOra = d.id; brano = ''; radioKo = false; segnaRecente(d.id); // avanti/indietro dalle cuffie o dalla notifica
  }
  var p = d.vuole != null ? !!d.vuole : !!d.playing, c = !!d.caricamento && p, cambiato = p !== playing || c !== inCarica || d.id !== aggiornaRadio.ultima;
  playing = p; inCarica = c;
  if (d.playing && radioKo) { radioKo = false; cambiato = true; }
  var b = (d.brano || '').trim();
  if (b !== brano) {
    brano = b; cambiato = true;
    if (b) {
      S.brani = S.brani.filter(function (x) { return x.t !== b || x.id !== S.radioOra; });
      S.brani.unshift({ t: b, id: S.radioOra, nome: radioOra().titolo, quando: Date.now() });
      S.brani = S.brani.slice(0, 200); salvaStato();
    }
  }
  if (cambiato) aggiornaRadio();
  return true;
}
/* ridisegna solo ciò che cambia con l'ascolto: durante un gesto la griglia non si tocca */
function aggiornaRadio() {
  aggiornaRadio.ultima = S.radioOra;
  renderMini();
  if ($('#lettore').classList.contains('aperto')) renderLettore();
  document.querySelectorAll('[data-radio]').forEach(function (el) { el.classList.toggle('inonda', el.dataset.radio === S.radioOra && playing); });
  document.querySelectorAll('[data-brano]').forEach(function (el) { el.textContent = el.dataset.brano === S.radioOra ? brano : ''; });
}
function sottoRadio() { return inCarica && playing ? T('Connessione…') : radioKo ? T('Non raggiungibile') : brano || T('In diretta'); }
function tastoPP(misura) { return inCarica && playing ? '<div class="carica" style="border-color:#ffffff55;border-top-color:#fff"></div>' : I(playing ? 'pausa' : 'play', misura); }
function miniRadio(el) {
  var r = radioOra(), nuovo = !el.firstChild, b = brano && !inCarica && !radioKo;
  el.innerHTML = '<div class="mini' + (nuovo ? ' entra' : '') + '" data-a="apriLettore"><div class="c">' + copR(r) + '</div><div class="t"><b>' + esc(b ? brano : r.titolo) + '</b><span>' + esc(b ? r.titolo + ' · ' + T('in diretta') : sottoRadio()) + '</span></div>' +
    '<button class="pp" data-a="pp" id="mini-pp">' + tastoPP(22) + '</button></div>';
}
function lettoreRadio(el) {
  var r = radioOra(), pref = preferita(r.id), altre = radioPreferite().some(function (x) { return x !== r.id; });
  var tm = V.timerFine ? Math.max(1, Math.ceil((V.timerFine - Date.now()) / 60000)) + '′' : '', dis = altre ? '' : ' disabled style="visibility:hidden"';
  el.innerHTML = '<button class="lt-giu" data-a="chiudiLettore">' + I('giu', 30, 2.2) + '</button>' +
    '<div class="lt-cop">' + copR(r) + '</div>' +
    '<div class="lt-tit">' + esc(r.titolo) + '</div><div class="lt-pod">' + esc(sottoRadio()) + '</div>' +
    '<div class="lt-diretta">' + [r.genere, r.paese && nomePaese(r.paese), infoBit(r)].filter(Boolean).map(esc).join(' · ') + '</div>' +
    '<div class="lt-ctrl"><button class="s" data-a="radioPrec"' + dis + '>' + I('radioPrec', 34) + '</button><button class="g" data-a="pp" id="lt-pp">' + tastoPP(36) + '</button><button class="s" data-a="radioSucc"' + dis + '>' + I('radioSucc', 34) + '</button></div>' +
    '<div class="lt-extra"><button class="' + (pref ? 'on' : '') + '" data-a="radioCuore" data-id="' + r.id + '"><b>' + I(pref ? 'cuorePieno' : 'cuore', 22) + '</b>' + T('Preferita') + '</button>' +
    '<button class="' + (tm ? 'on' : '') + '" data-a="fTimer"><b id="lt-timer">' + (tm || I('luna', 22)) + '</b>' + T('Timer') + '</button>' +
    '<button data-a="radioBrani"><b>' + I('nota', 22) + '</b>' + T('Brani') + '</button></div>';
  el.classList.toggle('ferma', !playing);
  colora(el, $('#lettore .lt-cop img'), null);
}

/* ---------- viste ---------- */
ICONE.cuore = '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>';
ICONE.cuorePieno = '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" fill="currentColor"/>';
ICONE.radioPrec = '<path d="M18 5.5v13L8 12z" fill="currentColor"/><path d="M6 5.5v13"/>';
ICONE.radioSucc = '<path d="M6 5.5v13L16 12z" fill="currentColor"/><path d="M18 5.5v13"/>';
var ONDE = '<span class="onde">' + [10, 22, 14, 26, 8, 18, 12].map(function (h) { return '<i style="height:' + h + 'px"></i>'; }).join('') + '</span>';
function infoBit(r) { return r.bit ? r.bit + ' kbps' : ''; }
function coloreR(s) { var h = parseInt(hash(s || '?'), 36) % 300; return 'hsl(' + (h < 150 ? h : h + 60) + ',36%,40%)'; } // senza i verdi acqua (150–210)
function copR(r) {
  return '<div class="cop cop-r" style="--c:' + coloreR(r.titolo) + '"><span class="nr">' + esc(r.titolo) + '</span>' +
    (r.img ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(r.img) + '" onload="this.parentNode.classList.add(\'logo\')" onerror="this.className=\'rotta\'" alt="">' : '') + '</div>';
}
function copEl(id) { return S.prefM[id] ? copPref(id) : S.radio[id] ? copR(S.radio[id]) : cop(S.podcast[id]); } // podcast o radio, per cartelle ed elenchi
function apriEl(id) { return S.prefM[id] ? 'musPrefApri' : S.radio[id] ? 'radioTocco' : 'apriPod'; }
function titoloEl(id) { if (S.prefM[id]) return S.prefM[id].nome; var x = S.podcast[id] || S.radio[id]; return x ? x.titolo : ''; }
function attrRadio(id) { return S.radio[id] ? ' data-radio="' + id + '"' : ''; }
function celRadio(o, m, k) {
  var r = S.radio[o.id], on = r.id === S.radioOra && playing, fs = 'font-size:' + Math.round(m.cw / 5) + 'px';
  var base = '" data-k="' + k + '" data-lp="voce" data-a="radioTocco" data-radio="' + r.id + '" data-id="' + r.id + '">', live = '<span class="live"><i></i>' + T('IN ONDA') + '</span>';
  if (o.dim === '2' && m.n > 2) return '<div class="cel pod2 radio2' + (on ? ' inonda' : '') + '" style="grid-column:span 2;grid-row:span 2;' + fs + base + copR(r) + '<div class="vel"></div>' + live +
    '<div class="tx"><b>' + esc(r.titolo) + '</b><span data-brano="' + r.id + '">' + esc(on ? brano : '') + '</span></div>' + ONDE + '</div>';
  if (o.dim === '21' && m.n > 2) return '<div class="cel' + (on ? ' inonda' : '') + '" style="grid-column:span 2;' + fs + base + '<div class="pod21">' + copR(r) + '<div class="tx"><b>' + esc(r.titolo) + '</b><span>' + esc(r.genere || '') + '</span></div></div>' + live + '</div>';
  return '<div class="cel' + (on ? ' inonda' : '') + '" style="' + fs + base + copR(r) + live + '</div>';
}
var VR = { f: 'pref', sotto: null, q: '', liste: {} }; // sezione Radio: filtro, genere o paese aperto, ricerca, risultati
function chipsRadio() {
  return '<div class="chips" id="chips-r">' + [['pref', T('Preferite')], ['cerca', I('cerca', 15, 2.2) + ' ' + T('Cerca')], ['italia', nomePaese(paeseLocale())], ['generi', T('Generi')], ['paesi', T('Paesi')], ['recenti', T('Recenti')], ['brani', T('Brani')]].map(function (c) {
    return '<button class="chip' + (VR.f === c[0] ? ' on' : '') + '" data-a="radioFiltro" data-v="' + c[0] + '">' + c[1] + '</button>';
  }).join('') + '</div>';
}
function pagRadio(m) {
  var h = chipsRadio();
  if (VR.f === 'pref') {
    return h + '<div class="griglia" id="griglia" data-trascina="libreria" style="grid-template-columns:repeat(' + m.n + ',1fr);grid-auto-rows:' + m.cw + 'px">' +
      S.ordineR.map(function (o) { return celVoce(o, m); }).join('') +
      (V.sel ? '' : '<div class="cel"><button class="nuova-cel" style="width:100%" data-a="radioFiltro" data-v="cerca">' + I('piu', 26) + '</button></div>') + '</div>';
  }
  if (VR.f === 'cerca') return h + '<input class="campo" id="campo-radio" type="search" enterkeyhint="search" placeholder="' + T('Nome della radio') + '" value="' + esc(VR.q) + '"><div id="ris-r" style="margin-top:8px">' + listaRadio() + '</div>';
  if (VR.f === 'recenti') return h + righeRadio(S.recentiR.map(function (id) { return S.radio[id]; }).filter(Boolean));
  if (VR.f === 'brani') return h + (S.brani.length ? S.brani.map(function (b, i) {
    return '<div class="riga" data-a="branoCopia" data-i="' + i + '"><div class="t"><b>' + esc(b.t) + '</b><span>' + esc(b.nome) + ' · ' + dataBreve(b.quando) + ' ' + new Date(b.quando).toTimeString().slice(0, 5) + '</span></div></div>';
  }).join('') + '<button class="btn l" style="width:100%;margin-top:12px" data-a="braniSvuota">' + T('Svuota') + '</button>' : '<div class="vuoto">' + I('nota', 48, 1.4) + '<span>' + T('Nessun brano') + '</span></div>');
  if (VR.f === 'generi' && !VR.sotto) return h + '<div class="menu-v">' + GENERI.map(function (g) { return '<button data-a="radioSotto" data-v="' + g[1] + '" data-n="' + esc(g[0]) + '">' + esc(g[0]) + '</button>'; }).join('') + '</div>';
  if (VR.f === 'paesi' && !VR.sotto) {
    if (VR.paesi) return h + '<div class="menu-v">' + VR.paesi.map(function (p) { return '<button data-a="radioSotto" data-v="' + p.cc + '" data-n="' + esc(p.nome) + '"><span>' + bandiera(p.cc) + '</span>' + esc(p.nome) + '<span class="dx" style="color:var(--ink2);font-weight:500">' + p.n + '</span></button>'; }).join('') + '</div>';
    if (VR.paesiKo) return h + nonRiuscita();
    if (!VR.paesiCar) {
      VR.paesiCar = true;
      rb('countries?order=stationcount&reverse=true&hidebroken=true').then(function (l) {
        VR.paesi = l.filter(function (x) { return /^[A-Z]{2}$/.test(x.iso_3166_1 || '') && +x.stationcount > 0; }).map(function (x) { return { cc: x.iso_3166_1, n: +x.stationcount, nome: nomePaese(x.iso_3166_1) }; })
          .sort(function (a, b) { return a.nome.localeCompare(b.nome, LINGUA); });
      }, function () { VR.paesiKo = true; }).then(function () { VR.paesiCar = false; if (inRadio() && VR.f === 'paesi') render(); });
    }
    return h + '<div class="vuoto"><div class="carica"></div></div>';
  }
  return h + (VR.sotto ? '<h3 class="sez" style="margin-top:4px"><button data-a="radioSu" style="display:flex;align-items:center;gap:6px;min-height:36px">' + I('indietroFreccia', 18, 2.2) + esc(VR.sotto.nome) + '</button></h3>' : '') + '<div id="ris-r">' + listaRadio() + '</div>';
}
function nonRiuscita() { return '<div class="vuoto">' + I('radio', 48, 1.4) + '<span>' + T('Catalogo non raggiungibile') + '</span><button class="btn l" data-a="radioRiprova">' + T('Riprova') + '</button></div>'; }
function chiaveLista() {
  if (VR.f === 'cerca') return VR.q.trim() ? 'q:' + VR.q.trim().toLowerCase() : '';
  if (VR.f === 'italia') return 'cc:' + paeseLocale();
  return VR.sotto ? (VR.f === 'generi' ? 'tag:' : 'cc:') + VR.sotto.v : '';
}
function filtriLista(k) {
  var v = k.slice(k.indexOf(':') + 1);
  return k.indexOf('q:') === 0 ? { name: v } : k.indexOf('cc:') === 0 ? { countrycode: v } : { tag: v, tagExact: true };
}
function listaRadio() {
  var k = chiaveLista(); if (!k) return '';
  if (!VR.liste[k]) caricaLista(k);
  var l = VR.liste[k];
  if (l.ko && !l.r.length) return nonRiuscita();
  if (l.car && !l.r.length) return '<div class="vuoto"><div class="carica"></div></div>';
  return righeRadio(l.r) + (l.altre ? '<button class="btn l" style="width:100%;margin-top:12px" data-a="radioAltre">' + (l.car ? '<div class="carica"></div>' : T('Altre')) + '</button>' : '');
}
function caricaLista(k) {
  var l = VR.liste[k] || (VR.liste[k] = { r: [], da: 0, altre: false });
  if (l.car) return;
  l.car = true; l.ko = false;
  rbCerca(filtriLista(k), l.da).then(function (x) {
    var gia = {}; l.r.forEach(function (s) { gia[s.id] = 1; });
    l.r = l.r.concat(x.r.filter(function (s) { return !gia[s.id]; }));
    l.da += R_QUANTE; l.altre = x.piene;
  }, function () { l.ko = true; if (l.r.length) toast(T('Catalogo non raggiungibile')); }).then(function () {
    l.car = false;
    var c = $('#ris-r'); if (c && chiaveLista() === k) c.innerHTML = listaRadio();
  });
}
var righeR = {}; // stazioni mostrate, per id
function righeRadio(l) {
  if (!l.length) return '<div class="vuoto">' + I('radio', 48, 1.4) + '<span>' + T('Nessuna radio') + '</span></div>';
  return l.map(function (r) {
    righeR[r.id] = r;
    var p = preferita(r.id);
    return '<div class="riga' + (r.id === S.radioOra && playing ? ' inonda' : '') + '" data-a="radioTocco" data-radio="' + r.id + '" data-id="' + r.id + '"><div class="c">' + copR(r) + '</div><div class="t"><b>' + esc(r.titolo) + '</b><span>' + esc([r.genere, VR.f === 'italia' ? '' : r.paese && nomePaese(r.paese), infoBit(r)].filter(Boolean).join(' · ')) + '</span></div>' +
      ONDE + '<button class="ib' + (p ? ' ok' : '') + '" data-a="radioCuore" data-id="' + r.id + '">' + I(p ? 'cuorePieno' : 'cuore', 22) + '</button></div>';
  }).join('');
}
var cercaRadioRimbalzo = rimbalzo(function () { var c = $('#ris-r'); if (c && VR.f === 'cerca') c.innerHTML = listaRadio(); }, 550);
function collegaRadio(fuoco) { // dopo il disegno della pagina
  var c = $('#campo-radio'); if (!c) return;
  c.addEventListener('input', function () { VR.q = c.value; cercaRadioRimbalzo(); });
  c.addEventListener('keydown', function (e) { if (e.key === 'Enter') c.blur(); });
  if (fuoco) setTimeout(function () { c.focus(); }, 60);
}
function radioIndietro() { // tasto indietro di Android; true = gestito
  if (!inRadio() || V.scheda !== 'libreria') return false;
  var t = 0;
  if (VR.sotto) { t = VR.sotto.torna || 0; VR.sotto = null; }
  else if (VR.f !== 'pref') VR.f = 'pref';
  else return false;
  render(); vista.scrollTop = t;
  return true;
}
function indirizzoRadio(u) { // i file .pls e .m3u contengono l'indirizzo vero
  if (!/\.(pls|m3u)(\?|$)/i.test(u)) return Promise.resolve(u);
  return fetch(u, { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (t) {
    var m = t.match(/https?:\/\/[^\s"'<>]+/i);
    if (!m) throw new Error('vuoto');
    return m[0];
  });
}
function foglioRadio(r, nuova) {
  window._radioMod = r; window._radioNuova = !!nuova;
  apriFoglio('<h2>' + (nuova ? T('Nuova radio') : T('Modifica')) + '</h2><input class="campo" id="campo-rn" placeholder="' + T('Nome') + '" value="' + esc(r.titolo) + '" style="margin:12px 0 10px">' +
    '<input class="campo" id="campo-ru" type="url" placeholder="' + T('Indirizzo (http, m3u, pls)') + '" value="' + esc(r.url) + '" style="margin-bottom:10px">' +
    '<input class="campo" id="campo-ri" type="url" placeholder="' + T('Immagine') + '" value="' + esc(r.img || '') + '" style="margin-bottom:12px"><button class="btn" style="width:100%" data-a="radioSalva">' + T('Salva') + '</button>');
}

/* ---------- azioni (aggiunte ad AZ da app.js) ---------- */
var AZR = {
  vaiSezione: function (el) {
    var v = el.dataset.v;
    chiudiFoglio().then(function () {
      if (v === S.imp.sezione) return;
      S.imp.sezione = v; salvaStato(); V.sel = null; VR.f = 'pref'; VR.sotto = null; M.pila = [];
      vaiScheda('libreria');
    });
  },
  radioFiltro: function (el) {
    VR.f = el.dataset.v; VR.sotto = null; if (V.sel) V.sel = null;
    var c = $('#chips-r'), sc = c ? c.scrollLeft : 0;
    render(); vista.scrollTop = 0;
    c = $('#chips-r'); if (c) c.scrollLeft = sc;
  },
  radioCerca: function () { chiudiFoglio().then(function () { VR.f = 'cerca'; VR.sotto = null; render(); vista.scrollTop = 0; }); },
  radioSotto: function (el) { VR.sotto = { v: el.dataset.v, nome: el.dataset.n, torna: vista.scrollTop }; render(); vista.scrollTop = 0; },
  radioSu: function () { var t = VR.sotto && VR.sotto.torna || 0; VR.sotto = null; render(); vista.scrollTop = t; },
  radioAltre: function () { caricaLista(chiaveLista()); var c = $('#ris-r'); if (c) c.innerHTML = listaRadio(); },
  radioRiprova: function () { RB.server = null; VR.paesiKo = false; delete VR.liste[chiaveLista()]; render(); },
  radioTocco: function (el) {
    var id = el.dataset.id, r = S.radio[id] || righeR[id]; if (!r) return;
    if (id === S.radioOra) ppRadio(); else suonaRadio(r);
  },
  radioCuore: function (el) {
    var id = el.dataset.id, r = S.radio[id] || righeR[id]; if (!r) return;
    if (preferita(id)) {
      var o = S.ordineR.find(function (x) { return x.t === 'p' && x.id === id; }), cid = cartellaDi(id);
      togliPreferita(id);
      toastAzione(T('Tolta dalle preferite'), T('Annulla'), function () { aggiungiPreferita(r); if (o) voce('p', id).dim = o.dim; if (cid && S.cartelle[cid]) spostaIn(id, cid); salvaStato(); render(); });
    } else { aggiungiPreferita(r); toast(T('Aggiunta alle preferite')); }
    render();
  },
  radioPrec: function () { cambiaRadio(-1); },
  radioSucc: function () { cambiaRadio(1); },
  radioBrani: function () { chiudiStrato('lettore').then(function () { S.imp.sezione = 'radio'; VR.f = 'brani'; VR.sotto = null; salvaStato(); vaiScheda('libreria'); }); },
  branoCopia: function (el) {
    var b = S.brani[+el.dataset.i]; if (!b || !navigator.clipboard) return;
    navigator.clipboard.writeText(b.t).then(function () { toast(T('Copiato')); }, function () {});
  },
  braniSvuota: function () { conferma(T('Svuotare i brani?'), T('Svuota'), true).then(function (si) { if (si) { S.brani = []; salvaStato(); render(); } }); },
  radioNuova: function () { foglioRadio({ titolo: '', url: '', img: '' }, true); },
  selModificaR: function () { var k = Object.keys(V.sel.ids)[0], r = k && S.radio[k.slice(2)]; if (r) foglioRadio(r); },
  radioSalva: function () {
    var n = $('#campo-rn').value.trim(), u = $('#campo-ru').value.trim(), im = $('#campo-ri').value.trim(), r = window._radioMod, nuova = window._radioNuova;
    if (!/^https?:\/\/.+/i.test(u)) { toast(T('Indirizzo non valido')); return; }
    indirizzoRadio(u).then(function (vero) {
      var hls = /\.m3u8(\?|$)/i.test(vero);
      if (nuova) aggiungiPreferita({ id: 'r' + hash(vero), titolo: n || vero.replace(/^https?:\/\//i, '').split('/')[0], url: vero, img: im, genere: '', paese: '', hls: hls });
      else {
        r.titolo = n || r.titolo; r.img = im;
        if (vero !== r.url) { r.url = vero; r.hls = hls; }
        salvaStato();
      }
      chiudiFoglio().then(function () { if (V.sel) fineSel(); else render(); });
    }, function () { toast(T('Indirizzo non leggibile')); });
  }
};
