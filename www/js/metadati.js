/* Musica: controllo dei dati (titolo, artista, album, anno, numero) e delle copertine con MusicBrainz e Cover Art Archive
   (iTunes come riserva per le copertine). Le correzioni stanno nell'app (S.musicaFix, S.musicaAlb): i file cambiano solo
   con "Scrivi nei file". Si applicano da sole solo quando l'album combacia quasi per intero; le altre vanno controllate. */
'use strict';

var META = {
  mb: 'https://musicbrainz.org/ws/2/', caa: 'https://coverartarchive.org/', itunes: 'https://itunes.apple.com/search', deezer: 'https://api.deezer.com/search/album',
  coda: Promise.resolve(), ultima: 0
};
var VER = { attiva: false, ferma: false, coda: [], fatti: 0, tot: 0, ora: '', corrette: 0, dubbie: 0 };

/* ---------- confronto dei testi ---------- */
function normT(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s[-–]\s.*(remaster|version|versione|live|edit|mix|mono|stereo).*$/i, '')
    .replace(/[([][^)\]]*(remaster|version|versione|bonus|deluxe|edit|mix|mono|stereo|explicit)[^)\]]*[)\]]/gi, '')
    .replace(/\b(feat|ft|featuring)\.?\s.*$/, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}
function distanza(a, b) {
  if (a === b) return 0;
  var v = [], i, j;
  for (j = 0; j <= b.length; j++) v[j] = j;
  for (i = 1; i <= a.length; i++) {
    var p = v[0]; v[0] = i;
    for (j = 1; j <= b.length; j++) { var t = v[j]; v[j] = Math.min(v[j] + 1, v[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; }
  }
  return v[b.length];
}
function somiglia(a, b) { // 0..1
  a = normT(a); b = normT(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length > 3 && b.length > 3 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0)) return 0.9;
  return 1 - distanza(a, b) / Math.max(a.length, b.length);
}
function crediti(ac) { return (ac || []).map(function (c) { return (c.name || (c.artist && c.artist.name) || '') + (c.joinphrase || ''); }).join('').trim(); }
function annoDa(s) { var m = /^(\d{4})/.exec(s || ''); return m ? +m[1] : 0; }
function lucene(s) { return String(s || '').replace(/["\\]/g, ' ').trim(); }

/* ---------- MusicBrainz: al massimo una richiesta al secondo, con un nome dell'app riconoscibile ---------- */
function mbChiedi(percorso, tentativo) {
  tentativo = tentativo || 0;
  var p = META.coda.then(function () {
    var att = Math.max(0, META.ultima + 1100 - Date.now());
    return new Promise(function (ok) { setTimeout(ok, att); });
  }).then(function () {
    META.ultima = Date.now();
    return fetch(META.mb + percorso + (percorso.indexOf('?') < 0 ? '?' : '&') + 'fmt=json', { headers: { 'User-Agent': 'Sintonia/' + VERSIONE + ' ( https://github.com/katergaris/Sintonia )', 'Accept': 'application/json' } });
  }).then(function (r) {
    if (r.status === 503 || r.status === 429) { META.ultima = Date.now() + 2000 * (tentativo + 1); throw new Error('occupato'); }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  });
  META.coda = p.catch(function () {});
  // MusicBrainz occupato (una richiesta al secondo per indirizzo, anche col controllo in corso): si riprova con attese crescenti
  return p.catch(function (e) {
    if (e && e.message === 'occupato' && tentativo < 4) return mbChiedi(percorso, tentativo + 1);
    throw e;
  });
}
function jsonDa(url) { return fetch(url, { headers: { 'Accept': 'application/json' } }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }

/* ---------- copertine ---------- */
function copCAA(rel, rg) { // indirizzo della copertina anteriore 500 px, o ''
  function da(j) { var im = (j.images || []).find(function (x) { return x.front; }); return im ? (im.thumbnails && (im.thumbnails['500'] || im.thumbnails.large)) || im.image || '' : ''; }
  return jsonDa(META.caa + 'release/' + rel).then(da, function () { return ''; }).then(function (u) {
    if (u || !rg) return u;
    return jsonDa(META.caa + 'release-group/' + rg).then(da, function () { return ''; });
  }).then(function (u) { return String(u || '').replace(/^http:(\/\/[\w.-]*archive\.org\/)/, 'https:$1'); }); // senza https Android non le scarica
}
/* ---------- ricerca delle copertine con i nomi "sporchi" dei file ----------
   Nei tag ci sono spesso aggiunte che nessun catalogo conosce: "(Remastered 2011)", "[CD1]", "320kbps", "Artista - Album",
   "01 - ". Per cercare si tiene solo il nome dell'album; per confrontare i risultati si usa lo stesso nome pulito. */
var SPORCO = /\b(remaster(ed)?|rimasterizzat[oa]|deluxe|edition|edizione|expanded|anniversary|bonus( tracks?)?|special|speciale|limited|explicit|clean|version|versione|ost|soundtrack|colonna sonora|ep|lp|album|single|compilation|reissue|mono|stereo|hd|hq|hi[- ]?res|web|webrip|cdrip|rip|vinyl|vinile|mp3|flac|aac|m4a|ogg|wav|alac|vbr|cbr|\d{2,3}\s*k(bps)?)\b/gi;
function pulisciAlbum(album, artista) {
  var s = String(album || '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim(), orig = s;
  var ar = pulisciArtista(artista);
  if (ar) { // "Artista - Album"
    var l = s.toLowerCase(), al = ar.toLowerCase();
    if (l.indexOf(al) === 0 && /^\s*[-–—:|]\s*/.test(s.slice(ar.length))) s = s.slice(ar.length).replace(/^\s*[-–—:|]\s*/, '');
  }
  s = s.replace(/[([{][^)\]}]*[)\]}]/g, ' ')                 // tutto quello tra parentesi
    .replace(/\b(cd|disc|disco|disk|vol(ume)?\.?)\s*\d+\b/gi, function (m) { return /^vol/i.test(m) ? m : ' '; })
    .replace(/^\s*\d{1,3}\s*[-.)]\s+/, '')                     // "01 - "
    .replace(SPORCO, ' ')
    .replace(/\s[-–—|:]\s*((19|20)\d\d)?\s*$/, ' ')            // " - 2005" in fondo
    .replace(/[-–—|:,.\s]+$/, '').replace(/^[-–—|:,.\s]+/, '').replace(/\s+/g, ' ').trim();
  return s.length > 1 ? s : orig.replace(/[([{][^)\]}]*[)\]}]/g, ' ').trim() || orig;
}
function pulisciArtista(artista) {
  var s = String(artista || '').trim();
  if (!s || /^<?unknown>?$|artist[ai]? (vari|sconosciut)|various/i.test(s)) return '';
  return s.replace(/\s*[([].*$/, '').replace(/\s+(feat\.?|ft\.?|featuring|con|with|x|vs\.?|&|and|e)\s.*$/i, '').split(/\s*[;\/,&]\s*/)[0].trim() || s;
}
function simile(a, b) { // come somiglia, ma senza il "contiene" (Live ≠ Live in Roma)
  a = normT(a); b = normT(b);
  if (!a || !b) return 0;
  return a === b ? 1 : 1 - distanza(a, b) / Math.max(a.length, b.length);
}
function punteggio(album, artista, xAlbum, xArtista) {
  var pa = simile(pulisciAlbum(album, artista), pulisciAlbum(xAlbum, xArtista));
  var pr = artista ? Math.max(simile(pulisciArtista(artista), pulisciArtista(xArtista)), simile(artista, xArtista)) : 0.6;
  return pa * 0.7 + pr * 0.3;
}
function copDeezer(q, album, artista) { // [{url, album, artista, p}]
  return jsonDa(META.deezer + '?limit=15&q=' + encodeURIComponent(q)).then(function (j) {
    return (j.data || []).map(function (x) {
      var ar = x.artist && x.artist.name || '';
      return { url: x.cover_xl || x.cover_big || '', album: x.title, artista: ar, p: punteggio(album, artista, x.title, ar), da: 'deezer' };
    }).filter(function (x) { return x.url && !/\/cover\/\/|\/images\/cover\/\//.test(x.url); });
  }, function () { return []; });
}
function copItunesQ(q, album, artista) {
  return jsonDa(META.itunes + '?media=music&entity=album&limit=15&term=' + encodeURIComponent(q)).then(function (j) {
    return (j.results || []).map(function (x) {
      return { url: String(x.artworkUrl100 || '').replace(/100x100bb/, '600x600bb'), album: x.collectionName, artista: x.artistName, p: punteggio(album, artista, x.collectionName, x.artistName), da: 'itunes' };
    }).filter(function (x) { return x.url; });
  }, function () { return []; });
}
/* più tentativi, dal più preciso al più largo, finché non si trova qualcosa di somigliante */
function cercaCopertine(album, artista) {
  var al = pulisciAlbum(album, artista), ar = pulisciArtista(artista), tutti = [];
  var giri = [
    function () { return Promise.all([ar ? copDeezer('artist:"' + ar + '" album:"' + al + '"', album, artista) : [], copItunesQ((ar ? ar + ' ' : '') + al, album, artista)]); },
    function () { return Promise.all([copDeezer((ar ? ar + ' ' : '') + al, album, artista), ar ? copItunesQ(al, album, artista) : []]); },
    function () { return Promise.all([copDeezer(al, album, artista)]); }
  ];
  function giro(i) {
    if (i >= giri.length) return Promise.resolve();
    return giri[i]().then(function (r) {
      r.forEach(function (l) { tutti = tutti.concat(l); });
      if (tutti.some(function (x) { return x.p >= 0.85; })) return;
      return giro(i + 1);
    });
  }
  return giro(0).then(function () { return ordinaCopie(tutti); });
}
function ordinaCopie(l) {
  var visti = {};
  return l.sort(function (a, b) { return b.p - a.p; }).filter(function (x) { if (visti[x.url]) return false; visti[x.url] = 1; return true; });
}
/* ricerca libera, scritta a mano nel foglio "Cambia copertina" */
function cercaCopertineTesto(q, album, artista) {
  return Promise.all([copDeezer(q, album, artista), copItunesQ(q, album, artista)]).then(function (r) { return ordinaCopie(r[0].concat(r[1])); });
}
function copItunes(album, artista, quante) { // compatibilità: ora cerca anche su Deezer
  return cercaCopertine(album, artista).then(function (l) { return l.slice(0, quante || 8); });
}
function haCopertina(a) { // copertina dentro i file (o nella cartella dell'album)
  if (M.cop[a.id] !== undefined && M.cop[a.id] !== '') return Promise.resolve(true);
  return Musica.copertine([+a.id], [a.brani[0] ? +a.brani[0].id.slice(1) : -1]).then(function (r) { return !!r[a.id]; }, function () { return false; });
}

/* ---------- riconoscimento di un album ---------- */
function datiFile(a) {
  return { album: a.oAlbum, artista: a.oArtista, brani: a.brani.map(function (b) { return { k0: b.k0, titolo: b.o.titolo, artista: b.o.artista, dur: b.dur, n: b.o.n }; }) };
}
function valuta(o, rel) {
  var mt = [];
  (rel.media || []).forEach(function (md) {
    (md.tracks || []).forEach(function (t) {
      var r = t.recording || {};
      mt.push({ titolo: t.title || r.title || '', dur: (t.length || r.length || 0) / 1000, n: t.position || parseInt(t.number, 10) || 0, disco: md.position || 1, artista: crediti(t['artist-credit'] || r['artist-credit']) || crediti(rel['artist-credit']) });
    });
  });
  var usati = {}, abb = [];
  o.brani.forEach(function (b) {
    var mig = -1, mp = 0;
    mt.forEach(function (t, i) {
      if (usati[i]) return;
      var s = Math.max(somiglia(b.titolo, t.titolo), simTitolo(analizzaTitolo(b.titolo, '').titolo, t.titolo));
      if (b.dur && t.dur) { var d = Math.abs(b.dur - t.dur); if (d > 7 || d > 4 && s < 0.95) s -= 0.5; }
      if (s > mp) { mp = s; mig = i; }
    });
    if (mig >= 0 && mp >= 0.8) { usati[mig] = 1; abb.push({ b: b, t: mt[mig], s: mp }); }
  });
  var artRel = crediti(rel['artist-credit']), frac = o.brani.length ? abb.length / o.brani.length : 0;
  var sa = Math.max(somiglia(o.album, rel.title), simile(pulisciAlbum(o.album, o.artista), pulisciAlbum(rel.title, artRel))), sr = o.artista ? Math.max(somiglia(o.artista, artRel), /various|vari/i.test(artRel) && o.brani.length > 2 ? 0.7 : 0) : 0.7;
  return { rel: rel, mt: mt, abb: abb, frac: frac, sa: sa, sr: sr, punti: frac * 0.6 + sa * 0.25 + sr * 0.15 };
}
function sicura(o, v) {
  return v.frac >= 0.9 && v.sa >= 0.75 && v.sr >= 0.7 && o.brani.length <= v.mt.length &&
    (o.brani.length >= 2 || v.sa >= 0.95 && v.abb[0] && v.abb[0].s >= 0.95);
}
function propostaDa(a, o, v) {
  var rg = v.rel['release-group'] || {};
  return {
    k: a.k0, album: v.rel.title, artista: crediti(v.rel['artist-credit']), anno: annoDa(rg['first-release-date']) || annoDa(v.rel.date),
    mb: v.rel.id, rg: rg.id || '', punti: Math.round(v.punti * 100), totale: o.brani.length, tipo: v.rel.tipo || tipoMb(rg),
    brani: v.abb.map(function (x) { return { k0: x.b.k0, titolo: x.t.titolo, artista: x.t.artista, n: x.t.n }; })
  };
}
/* Deezer e iTunes nello stesso formato di MusicBrainz, così il confronto (valuta) è uno solo */
/* tipo dell'album (Auxio): MusicBrainz primary/secondary type, Deezer record_type, iTunes " - Single"/" - EP" */
function tipoMb(rg) {
  var sec = (rg && rg['secondary-types'] || []).map(function (x) { return String(x).toLowerCase(); }), pri = String(rg && rg['primary-type'] || '').toLowerCase();
  if (sec.indexOf('compilation') >= 0) return 'compilation';
  if (sec.indexOf('soundtrack') >= 0) return 'colonna';
  if (sec.indexOf('live') >= 0) return 'live';
  if (sec.indexOf('remix') >= 0) return 'remix';
  if (sec.indexOf('dj-mix') >= 0) return 'djmix';
  if (sec.indexOf('mixtape/street') >= 0) return 'mixtape';
  if (sec.indexOf('demo') >= 0) return 'demo';
  return pri === 'single' ? 'singolo' : pri === 'ep' ? 'ep' : pri === 'album' ? 'album' : '';
}
function relDeezer(al, brani) {
  var dischi = {};
  brani.forEach(function (t) { var d = t.disk_number || 1; (dischi[d] || (dischi[d] = [])).push({ title: t.title, length: (t.duration || 0) * 1000, position: t.track_position || 0, 'artist-credit': [{ name: t.artist && t.artist.name || '' }] }); });
  return { id: 'dz' + al.id, title: al.title, date: al.release_date || '', 'artist-credit': [{ name: al.artist && al.artist.name || '' }], 'release-group': {}, cop: al.cover_xl || al.cover_big || '',
    tipo: { album: 'album', ep: 'ep', single: 'singolo', compile: 'compilation' }[al.record_type] || '',
    media: Object.keys(dischi).map(function (d) { return { position: +d, tracks: dischi[d] }; }) };
}
function relItunes(al, brani) {
  var dischi = {};
  brani.forEach(function (t) { var d = t.discNumber || 1; (dischi[d] || (dischi[d] = [])).push({ title: t.trackName, length: t.trackTimeMillis || 0, position: t.trackNumber || 0, 'artist-credit': [{ name: t.artistName || '' }] }); });
  return { id: 'it' + al.collectionId, title: String(al.collectionName || '').replace(/ - (Single|EP)$/, ''), date: al.releaseDate || '', 'artist-credit': [{ name: al.artistName || '' }], 'release-group': {}, cop: String(al.artworkUrl100 || '').replace(/100x100bb/, '600x600bb'),
    tipo: / - Single$/.test(al.collectionName) ? 'singolo' : / - EP$/.test(al.collectionName) ? 'ep' : '',
    media: Object.keys(dischi).map(function (d) { return { position: +d, tracks: dischi[d] }; }) };
}
function albumAltrove(o) { // [rel] da Deezer e iTunes per gli album che MusicBrainz non conosce
  var al = pulisciAlbum(o.album, o.artista), ar = pulisciArtista(o.artista), q = (ar ? ar + ' ' : '') + al;
  var dz = jsonDa(META.deezer + '?limit=5&q=' + encodeURIComponent(ar ? 'artist:"' + ar + '" album:"' + al + '"' : 'album:"' + al + '"')).then(function (j) {
    var c = (j.data || []).filter(function (x) { return punteggio(o.album, o.artista, x.title, x.artist && x.artist.name) >= 0.7; }).slice(0, 2);
    return Promise.all(c.map(function (x) { return jsonDa('https://api.deezer.com/album/' + x.id + '/tracks?limit=200').then(function (t) { return relDeezer(x, t.data || []); }, function () { return null; }); }));
  }, function () { return []; });
  var it = jsonDa(META.itunes + '?media=music&entity=album&limit=5&term=' + encodeURIComponent(q)).then(function (j) {
    var c = (j.results || []).filter(function (x) { return punteggio(o.album, o.artista, x.collectionName, x.artistName) >= 0.7; }).slice(0, 2);
    return Promise.all(c.map(function (x) { return jsonDa('https://itunes.apple.com/lookup?entity=song&limit=200&id=' + x.collectionId).then(function (t) { return relItunes(x, (t.results || []).filter(function (r) { return r.wrapperType === 'track'; })); }, function () { return null; }); }));
  }, function () { return []; });
  return Promise.all([dz, it]).then(function (r) { return r[0].concat(r[1]).filter(Boolean); });
}
function cercaAlbum(a) { // -> { o, v (migliore), sicura }; MusicBrainz, poi Deezer e iTunes
  var o = datiFile(a);
  var al = pulisciAlbum(o.album, o.artista), ar = pulisciArtista(o.artista);
  var q = 'release:"' + lucene(al) + '"' + (ar ? ' AND artist:"' + lucene(ar) + '"' : '');
  var daMb = mbChiedi('release?query=' + encodeURIComponent(q) + '&limit=5').then(function (r) {
    var cand = (r.releases || []).filter(function (x) { return (x.score || 0) >= 60; }).slice(0, 3);
    return Promise.all(cand.map(function (x) {
      return mbChiedi('release/' + x.id + '?inc=recordings+artist-credits+release-groups').then(function (rel) { return valuta(o, rel); }, function () { return null; });
    }));
  }, function (e) { if (e instanceof TypeError) throw e; return []; }); // MusicBrainz occupato o in errore: restano le altre fonti
  return daMb.then(function (l) {
    var v = l.filter(Boolean).sort(function (x, y) { return y.punti - x.punti; })[0] || null;
    if (v && v.punti >= 0.75 && sicura(o, v)) return l;
    return albumAltrove(o).then(function (rels) { return l.concat(rels.map(function (rel) { return valuta(o, rel); })); });
  }).then(function (l) {
    var v = l.filter(Boolean).sort(function (x, y) { return y.punti - x.punti; })[0] || null;
    return { o: o, v: v, sicura: !!v && sicura(o, v) };
  });
}
/* brani sciolti (scaricati da YouTube e simili): spesso "Artista – Titolo (Official Video)" con il canale come artista */
function analizzaTitolo(t, artista) {
  t = String(t || '').replace(/_/g, ' ').trim();
  var ar = pulisciArtista(artista), m = /^(.+?)\s+[-–—|]\s+(.+)$/.exec(t);
  if (m && !/^\d+$/.test(m[1])) { ar = m[1].trim(); t = m[2]; }
  t = t.replace(/[([{][^)\]}]*(official|ufficiale|video|audio|lyric|testo|visuali[sz]er|hd|hq|4k|clip|remaster|explicit|prod\.?)[^)\]}]*[)\]}]/gi, ' ')
    .replace(/\b(official (music )?video|official audio|videoclip ufficiale|audio ufficiale|lyrics?)\b/gi, ' ')
    .replace(/\s+(feat\.?|ft\.?|featuring)\s.*$/i, '').replace(/\.(mp3|m4a|flac|ogg|wav|opus)$/i, '').replace(/\s+/g, ' ').trim();
  return { artista: ar, titolo: t };
}
function nomeInutile(t) { return !t || /^[0-9a-f]{12,}$/i.test(t) || /^(track|traccia|pista|audio|aud|rec|ptt|voice)[\s_-]*\d*/i.test(t); }
function simTitolo(a, b) { var c = function (t) { return String(t || '').replace(/[([{][^)\]}]*[)\]}]/g, ' '); }; return Math.max(simile(a, b), simile(c(a), c(b))); }
function brDeezer(x, q) { // brani di Deezer: [{titolo, artista, album, dur, url, p}]
  return jsonDa('https://api.deezer.com/search/track?limit=10&q=' + encodeURIComponent(q)).then(function (j) {
    return (j.data || []).map(function (d) {
      var ar = d.artist && d.artist.name || '', p = simTitolo(x.titolo, d.title) * 0.6 + (x.artista ? Math.max(simile(x.artista, ar), simile(pulisciArtista(x.artista), pulisciArtista(ar))) : 0.5) * 0.4;
      return { titolo: d.title, artista: ar, album: d.album && d.album.title || '', dur: d.duration || 0, url: d.album && (d.album.cover_xl || d.album.cover_big) || '', mini: d.album && d.album.cover_medium || '', p: p };
    }).sort(function (a, b) { return b.p - a.p; });
  }, function () { return []; });
}
function brItunes(x, q) {
  return jsonDa(META.itunes + '?media=music&entity=song&limit=10&term=' + encodeURIComponent(q)).then(function (j) {
    return (j.results || []).map(function (d) {
      var ar = d.artistName || '', p = simTitolo(x.titolo, d.trackName) * 0.6 + (x.artista ? Math.max(simile(x.artista, ar), simile(pulisciArtista(x.artista), pulisciArtista(ar))) : 0.5) * 0.4;
      return { titolo: d.trackName, artista: ar, album: d.collectionName || '', anno: annoDa(d.releaseDate), dur: (d.trackTimeMillis || 0) / 1000, url: String(d.artworkUrl100 || '').replace(/100x100bb/, '600x600bb'), mini: d.artworkUrl100 || '', p: p };
    });
  }, function () { return []; });
}
function cercaBrano(b) {
  var x = analizzaTitolo(b.o.titolo, b.o.artista);
  if (nomeInutile(x.titolo)) return Promise.resolve({ x: x, l: [] });
  var ar = pulisciArtista(x.artista), tq = x.titolo.replace(/[([{][^)\]}]*[)\]}]/g, ' ').replace(/\s+/g, ' ').trim() || x.titolo, libero = (ar ? ar + ' ' : '') + tq;
  var ordina = function (l) { return l.sort(function (a, c) { return c.p - a.p; }); };
  return brDeezer(x, ar ? 'artist:"' + ar + '" track:"' + tq + '"' : 'track:"' + tq + '"').then(function (l) {
    if (l.length && l[0].p >= 0.85) return l;
    return Promise.all([brDeezer(x, libero), brItunes(x, libero)]).then(function (r) { return ordina(l.concat(r[0], r[1])); });
  }).then(function (l) { return { x: x, l: l }; });
}
/* brani sciolti: titolo, artista e copertina da Deezer se combaciano bene (titolo, artista, durata ± 4 s) */
function cercaSciolti(a) {
  var cambiati = 0;
  return a.brani.reduce(function (p, b) {
    return p.then(function () {
      var f0 = S.musicaFix[b.k0];
      if (f0 && f0.manuale) return;
      var serveCop = !b.copB;
      return (serveCop && b.sciolto ? haCopertinaBrano(b) : Promise.resolve(true)).then(function (ha) {
        if (f0 && f0.auto && (ha || f0.cop) && (f0.album || !b.sciolto)) return; // già sistemato (dalla build 62 anche l'album)
        return cercaBrano(b).then(function (r) {
          var mig = r.l.filter(function (d) { return d.p >= 0.85 && (!d.dur || !b.dur || Math.abs(d.dur - b.dur) <= 4); })[0];
          if (!mig) return;
          var f = f0 ? JSON.parse(JSON.stringify(f0)) : {};
          if (mig.titolo !== b.o.titolo) f.titolo = mig.titolo;
          if (mig.artista && mig.artista !== b.o.artista) f.artista = mig.artista;
          if (b.sciolto && mig.album && !f.album) f.album = mig.album; // l'album vero del brano: la copertina segue
          if (!ha && mig.url && !f.cop) f.cop = mig.url;
          if (Object.keys(f).length && JSON.stringify(f) !== JSON.stringify(f0 || {})) { f.auto = true; S.musicaFix[b.k0] = f; cambiati++; }
        });
      });
    });
  }, Promise.resolve()).then(function () { return cambiati ? 'auto' : 'ok'; });
}
function haCopertinaBrano(b) {
  var k = 'b' + b.id.slice(1);
  if (M.cop[k]) return Promise.resolve(true);
  return Musica.copertine([], [+b.id.slice(1)], true).then(function (r) { return !!r[k]; }, function () { return false; });
}
/* applica una proposta (auto = trovata sicura dal controllo, senza conferma) */
function applicaProposta(p, auto) {
  var cambiati = 0;
  p.brani.forEach(function (x) {
    var b = M.perK0[x.k0]; if (!b) return;
    var vecchia = S.musicaFix[x.k0];
    if (auto && vecchia && vecchia.manuale) return; // le modifiche fatte a mano restano
    var f = {}, o = b.o;
    if (x.titolo && x.titolo !== o.titolo) f.titolo = x.titolo;
    if (x.artista && x.artista !== o.artista) f.artista = x.artista;
    if (p.album && p.album !== o.album) f.album = p.album;
    if (p.anno && p.anno !== o.anno) f.anno = p.anno;
    if (x.n && x.n !== o.n) f.n = x.n;
    if (Object.keys(f).length) { f[auto ? 'auto' : 'manuale'] = true; S.musicaFix[x.k0] = f; cambiati++; }
    else delete S.musicaFix[x.k0];
  });
  // i brani dell'album non riconosciuti prendono almeno album e anno
  var al = M.albK[p.k], fatti = {};
  p.brani.forEach(function (x) { fatti[x.k0] = 1; });
  if (al) al.brani.forEach(function (b) {
    if (fatti[b.k0] || auto && S.musicaFix[b.k0] && S.musicaFix[b.k0].manuale) return;
    var f = S.musicaFix[b.k0] ? Object.assign({}, S.musicaFix[b.k0]) : {};
    if (p.album && p.album !== b.o.album) f.album = p.album;
    if (p.anno && p.anno !== b.o.anno) f.anno = p.anno;
    if (Object.keys(f).length) { if (!f.manuale) f[auto ? 'auto' : 'manuale'] = true; S.musicaFix[b.k0] = f; }
  });
  var c = S.musicaAlb[p.k] || {};
  c.mb = p.mb; if (p.tipo) c.tipo = p.tipo;
  if (p.cop && (!auto || !c.cop)) { c.cop = p.cop; c.copV = Date.now(); }
  S.musicaAlb[p.k] = c;
  delete S.musicaProp[p.k];
  return cambiati;
}
function verificaAlbum(a, manuale) { // -> esito
  if (!a.oAlbum) return cercaSciolti(a);
  return cercaAlbum(a).then(function (x) {
    if (!x.v || x.v.punti < 0.45 || !x.v.abb.length) return copertinaSola(a, manuale);
    var p = propostaDa(a, x.o, x.v);
    return haCopertina(a).then(function (ha) {
      var c = S.musicaAlb[a.k0];
      if (ha && !manuale || c && c.cop) return p;
      return (x.v.rel.cop ? Promise.resolve(x.v.rel.cop) : copCAA(p.mb, p.rg)).then(function (u) {
        if (u) return u;
        return cercaCopertine(a.oAlbum, a.oArtista).then(function (l) { return l[0] && l[0].p >= 0.85 ? l[0].url : ''; });
      }).then(function (u) { p.cop = u; return p; });
    }).then(function (p) {
      if (x.sicura && !manuale) { var n = applicaProposta(p, true); return n || p.cop ? 'auto' : 'ok'; }
      S.musicaProp[a.k0] = p;
      return 'dubbio';
    });
  });
}

/* brani trovati: copertina, titolo, artista · album · durata (quella del file accanto, per confrontare) */
function mostraTrovati(b, l) {
  var visti = {}, el = $('#mus-copie'); if (!el) return;
  l = l.filter(function (d) { var k = (d.titolo + '|' + d.artista + '|' + d.album).toLowerCase(); if (visti[k]) return false; visti[k] = 1; return true; })
    .sort(function (x, y) { var dx = b.dur && x.dur ? Math.abs(x.dur - b.dur) <= 4 ? 0.1 : 0 : 0, dy = b.dur && y.dur ? Math.abs(y.dur - b.dur) <= 4 ? 0.1 : 0 : 0; return y.p + dy - (x.p + dx); }).slice(0, 15);
  window._metaTrovati = l;
  el.innerHTML = l.length ? l.map(function (d, i) {
    var ok = b.dur && d.dur && Math.abs(d.dur - b.dur) <= 4;
    return '<button data-a="metaTrovato" data-i="' + i + '"><span class="tr-c">' + (d.mini || d.url ? '<img decoding="async" referrerpolicy="no-referrer" src="' + esc(d.mini || d.url) + '" alt="">' : '') + '</span>' +
      '<span>' + esc(d.titolo) + '<small>' + esc([d.artista, d.album].filter(Boolean).join(' · ')) + (d.dur ? ' · <b class="' + (ok ? 'ok' : '') + '">' + durata(d.dur) + '</b>' : '') + '</small></span></button>';
  }).join('') : vuotoM(T('Nessun brano trovato'));
}
function mostraCopieB(b, l) {
  var visti = {}, f = S.musicaFix[b.k0] || {};
  l = l.filter(function (u) { if (!u || visti[u]) return false; visti[u] = 1; return true; }).slice(0, 18);
  var el = $('#mus-copie'); if (!el) return;
  window._metaCopie = l;
  el.innerHTML = (l.length ? l.map(function (u, i) { return '<button data-a="metaCopSceltaB" data-i="' + i + '"><img decoding="async" referrerpolicy="no-referrer" src="' + esc(u) + '" onerror="this.parentNode.remove()" alt=""></button>'; }).join('') : vuotoM(T('Nessuna copertina trovata'))) +
    (f.cop ? '<button class="togli" data-a="metaCopTogliB">' + I('x', 24) + '<span>' + T('Originale') + '</span></button>' : '');
}
function mostraCopie(a, l) {
  var visti = {}, c = S.musicaAlb[a.k0] || {};
  l = l.filter(function (u) { if (!u || visti[u]) return false; visti[u] = 1; return true; }).slice(0, 18);
  var el = $('#mus-copie'); if (!el) return;
  window._metaCopie = l;
  el.innerHTML = (l.length ? l.map(function (u, i) { return '<button data-a="metaCopScelta" data-i="' + i + '"><img decoding="async" referrerpolicy="no-referrer" src="' + esc(u) + '" onerror="this.parentNode.remove()" alt=""></button>'; }).join('') : vuotoM(T('Nessuna copertina trovata'))) +
    (c.cop ? '<button class="togli" data-a="metaCopTogli">' + I('x', 24) + '<span>' + T('Originale') + '</span></button>' : '');
}
/* album sconosciuto a MusicBrainz ma senza copertina: si prende quella di Deezer o iTunes se il nome combacia bene */
function copertinaSola(a, manuale) {
  if (manuale) return Promise.resolve('nessuno');
  var c = S.musicaAlb[a.k0];
  if (c && c.cop) return Promise.resolve('nessuno');
  return haCopertina(a).then(function (ha) {
    if (ha) return 'nessuno';
    return cercaCopertine(a.oAlbum, a.oArtista).then(function (l) {
      if (!l[0] || l[0].p < 0.9) return 'nessuno';
      var c2 = S.musicaAlb[a.k0] || (S.musicaAlb[a.k0] = {}); c2.cop = l[0].url; c2.copV = Date.now(); c2.copAuto = 1;
      return 'auto';
    });
  });
}

/* ---------- controllo di tutta la libreria (mentre l'app è aperta, riprende alla prossima apertura) ---------- */
var ricostruisci = rimbalzo(function () {
  if (!M.grezzi) return;
  indicizza(braniScelti(M.grezzi));
  var campo = document.activeElement && document.activeElement.id === 'campo-mus';
  if (campo) { var r = $('#ris-m'); if (r) r.innerHTML = risMusicaHtml(); if (S.musicaOra) renderMini(); return; } // si sta scrivendo: la tastiera resta
  if (inMusica() && V.scheda === 'libreria' && !foglioAperto) render(); else if (S.musicaOra) renderMini();
}, 700);
function avviaVerifica(tutti) {
  if (!M.brani) { caricaLib().then(function () { if (M.brani) avviaVerifica(tutti); }); return; }
  S.imp.musVerifica = true; if (S.imp.musAuto == null) S.imp.musAuto = true; salvaStato();
  var l = Object.keys(M.album).map(function (k) { return M.album[k]; }).filter(function (a) { return tutti || !S.musicaVer[a.k0]; });
  var gia = {}; VER.coda.forEach(function (k) { gia[k] = 1; });
  l.forEach(function (a) { if (!gia[a.k0]) VER.coda.push(a.k0); });
  if (!VER.attiva) { VER.fatti = 0; VER.corrette = 0; VER.dubbie = 0; }
  VER.tot = VER.fatti + VER.coda.length;
  if (!VER.attiva && VER.coda.length) giroVerifica();
  else if (!VER.coda.length && !VER.attiva) { S.imp.musVerifica = false; salvaStato(); toast(T('Tutti gli album sono già controllati')); }
  aggiornaBarraVer();
}
function giroVerifica() {
  var k = VER.coda.shift();
  if (!k || VER.ferma) {
    var fermata = VER.ferma;
    VER.attiva = false; VER.ferma = false; VER.coda = [];
    if (!fermata) S.imp.musVerifica = false;
    salvaStato(); aggiornaBarraVer();
    if (!fermata && VER.tot) toast(VER.corrette + ' ' + (VER.corrette === 1 ? T('album corretto') : T('album corretti')) + (VER.dubbie ? ' · ' + VER.dubbie + ' ' + T('da controllare') : ''));
    return;
  }
  VER.attiva = true;
  var a = M.albK[k];
  if (!a) { VER.fatti++; giroVerifica(); return; }
  VER.ora = a.nome; aggiornaBarraVer();
  verificaAlbum(a, false).then(function (e) {
    S.musicaVer[k] = { q: Date.now(), e: e };
    if (e === 'auto') { VER.corrette++; ricostruisci(); }
    if (e === 'dubbio') VER.dubbie++;
  }, function (err) {
    S.musicaVer[k] = { q: Date.now(), e: 'errore' };
    if (err instanceof TypeError) { VER.ferma = true; toast(T('Senza rete: controllo sospeso')); } // riprende alla prossima apertura
  }).then(function () { VER.fatti++; salvaStato(); aggiornaBarraVer(); giroVerifica(); });
}
/* dopo ogni lettura della libreria: riprende un controllo lasciato a metà e controlla gli album nuovi */
function dopoLetturaMusica() {
  if (VER.attiva) return;
  var nuovi = Object.keys(M.album).some(function (k) { return !S.musicaVer[M.album[k].k0]; });
  if (S.imp.musVerifica || S.imp.musAuto && nuovi) avviaVerifica(false);
}
function nProposte() { return Object.keys(S.musicaProp).filter(function (k) { return M.albK[k]; }).length; }
function barraVer() {
  if (VER.attiva) {
    var perc = VER.tot ? Math.round(VER.fatti / VER.tot * 100) : 0;
    return '<div class="mus-ver" id="mus-ver"><div class="t"><b>' + T('Controllo dei dati') + ' ' + VER.fatti + '/' + VER.tot + '</b><span>' + esc(VER.ora) + '</span></div>' +
      '<button class="ib" data-a="metaFerma">' + I('x', 18, 2.4) + '</button><i style="width:' + perc + '%"></i></div>';
  }
  var n = nProposte();
  return n ? '<button class="mus-ver dub" id="mus-ver" data-a="metaControlla"><span class="t"><b>' + n + ' ' + (n === 1 ? T('album da controllare') : T('album da controllare ')) + '</b></span>' + I('giu', 18, 2.2) + '</button>' : '<div id="mus-ver"></div>';
}
function aggiornaBarraVer() {
  var el = $('#mus-ver'); if (el) el.outerHTML = barraVer();
}

/* ---------- pagina "Da controllare" ---------- */
function righeCambi(p) {
  var l = [];
  p.brani.forEach(function (x) {
    var b = M.perK0[x.k0]; if (!b) return;
    if (x.titolo !== b.o.titolo) l.push('<li><s>' + esc(b.o.titolo || '—') + '</s> → ' + esc(x.titolo) + '</li>');
    else if (x.artista !== b.o.artista) l.push('<li><s>' + esc(b.o.artista || '—') + '</s> → ' + esc(x.artista) + '</li>');
  });
  var piu = l.length > 6 ? '<li class="piu">+' + (l.length - 6) + '</li>' : '';
  return l.length ? '<ul class="cambi">' + l.slice(0, 6).join('') + piu + '</ul>' : '';
}
function pagControlla() {
  var ks = Object.keys(S.musicaProp).filter(function (k) { return M.albK[k]; });
  var h = testaSottoM(T('Da controllare'));
  if (!ks.length) return h + vuotoM(T('Niente da controllare'));
  return h + '<div class="mus-tasti uno"><button class="btn" data-a="metaApplicaTutte">' + I('spunta', 18, 2.4) + ' ' + T('Applica tutte') + '</button></div>' + ks.map(function (k) {
    var p = S.musicaProp[k], a = M.albK[k];
    var cop = p.cop ? '<div class="cop"><img decoding="async" referrerpolicy="no-referrer" src="' + esc(p.cop) + '" onerror="this.className=\'rotta\'" alt=""></div>' : copAlb(a.id, a.nome);
    return '<div class="prop"><div class="pt"><div class="c">' + cop + '</div><div class="t">' +
      (normT(a.oAlbum) !== normT(p.album) || a.oAlbum !== p.album ? '<s>' + esc(a.oAlbum) + '</s>' : '') + '<b>' + esc(p.album) + '</b><span>' +
      esc([p.artista, p.anno || '', p.brani.length + '/' + p.totale + ' ' + T('brani')].filter(Boolean).join(' · ')) + '</span></div></div>' + righeCambi(p) +
      '<div class="az"><button class="btn l" data-a="metaIgnora" data-k="' + esc(k) + '">' + T('Ignora') + '</button><button class="btn" data-a="metaApplica" data-k="' + esc(k) + '">' + T('Applica') + '</button></div></div>';
  }).join('');
}

/* ---------- scrittura nei file (solo su richiesta) ---------- */
function scriviAlbum(a) {
  var c = S.musicaAlb[a.k0];
  var voci = a.brani.map(function (b) { return { id: +b.id.slice(1), titolo: b.titolo, artista: b.artista, album: b.album, anno: b.anno || 0, n: b.n || 0 }; });
  Musica.scriviTag(voci, c && c.cop || '', a.id).then(function (r) {
    if (!r || r.annullato) return;
    var fatti = {}; (r.ok || []).forEach(function (id) { fatti['m' + id] = 1; });
    // i dati corretti ora sono quelli del file: le chiavi (playlist, correzioni, copertina) passano ai nuovi dati
    var nuoviA = {}, kNuova;
    a.brani.forEach(function (b) {
      if (!fatti[b.id]) return;
      var vecchia = chiaveBO(b), nuova = chiaveB(b);
      if (vecchia !== nuova) Object.keys(S.playlist).forEach(function (id) { S.playlist[id].k = S.playlist[id].k.map(function (k) { return k === vecchia ? nuova : k; }); });
      delete S.musicaFix[b.k0];
      nuoviA[b.artista] = (nuoviA[b.artista] || 0) + 1;
    });
    kNuova = chiaveAlbum(a.brani[0].album, Object.keys(nuoviA).sort(function (x, y) { return nuoviA[y] - nuoviA[x]; })[0] || '');
    if (kNuova !== a.k0) {
      if (S.musicaAlb[a.k0]) { S.musicaAlb[kNuova] = S.musicaAlb[a.k0]; delete S.musicaAlb[a.k0]; }
      S.musicaVer[kNuova] = { q: Date.now(), e: 'ok' }; delete S.musicaVer[a.k0]; delete S.musicaProp[a.k0];
    }
    delete M.cop[a.id];
    salvaStato();
    toast(r.scritti + ' ' + (r.scritti === 1 ? T('file aggiornato') : T('file aggiornati')) + ((r.errori || []).length ? ' · ' + r.errori.length + ' ' + T('non riusciti') : ''));
    if ((r.errori || []).length) console.warn(r.errori);
    setTimeout(function () { M.pila = M.pila.filter(function (x) { return x.t !== 'album'; }); caricaLib(true); }, NATIVO ? 1500 : 0);
  }, function (e) { toast(e && (e.message === 'versione' || e.code === 'versione') ? T('Serve Android 11 o successivo') : T('Scrittura non riuscita')); });
}

/* ---------- azioni (aggiunte ad AZ da app.js) ---------- */
/* voci "dati e copertina" nel menu dell'album */
function metaAlbVoci(a) {
  window._metaA = a.id;
  return '<button data-a="metaAlbVerifica">' + I('cerca', 22) + T('Cerca dati e copertina') + '</button>' +
    '<button data-a="metaCop">' + I('podcast', 22) + T('Cambia copertina') + '</button>' +
    (a.fix ? '<button data-a="metaScrivi">' + I('esporta', 22) + T('Scrivi nei file') + '</button>' : '') +
    (a.fix ? '<button class="rosso" data-a="metaAlbOrig">' + I('indietroBase', 22) + T('Dati originali') + '</button>' : '');
}
function albumDiPagina(el) { return M.album[el && el.dataset.id] || M.album[(sottoM() || {}).v]; }
var AZD = {
  musMenu: function () {
    var n = nProposte(), fix = Object.keys(S.musicaFix).length + Object.keys(S.musicaAlb).filter(function (k) { return S.musicaAlb[k].cop; }).length;
    apriFoglio('<h2>' + T('Musica') + '</h2><div class="menu-v">' +
      (M.f === 'preferiti' && !M.pila.length ? '<button data-a="nuovaCartella">' + I('cartella', 22) + T('Nuova cartella') + '</button><button data-a="selInizia">' + I('selezione', 22) + T('Seleziona') + '</button>' : '') +
      (VER.attiva ? '<button data-a="metaFerma">' + I('x', 22) + T('Ferma il controllo') + '</button>' : '<button data-a="metaAvvia">' + I('spunta', 22) + T('Correggi dati e copertine') + '</button>') +
      (n ? '<button data-a="metaControlla">' + I('coda', 22) + '<span>' + T('Da controllare') + '<small>' + n + ' ' + T('album') + '</small></span></button>' : '') +
      '<button data-a="metaAuto">' + I('aggiorna', 22) + T('Controlla i nuovi album') + (S.imp.musAuto ? '<span class="dx">' + I('spunta', 22, 2.4) + '</span>' : '') + '</button>' +
      '<button data-a="cartPagina">' + I('cartella', 22) + '<span>' + T('Cartelle della musica') + '<small>' + (cartScelte() ? T('Scelte') : T('Tutte')) + '</small></span></button>' +
      '<button data-a="musAggiornaF">' + I('aggiorna', 22) + T('Rileggi la musica del telefono') + '</button>' +
      (fix ? '<button class="rosso" data-a="metaAnnullaTutto">' + I('indietroBase', 22) + T('Togli tutte le correzioni') + '</button>' : '') + '</div>');
  },
  musAggiornaF: function () { chiudiFoglio().then(function () { M.permesso = null; caricaLib(true); render(); toast(T('Lettura della musica')); }); },
  metaAvvia: function () { (foglioAperto ? chiudiFoglio() : Promise.resolve()).then(function () { if (V.scheda !== 'libreria') vaiScheda('libreria'); M.f = M.f === 'cerca' ? 'album' : M.f; M.pila = []; render(); avviaVerifica(false); }); },
  metaFerma: function () { if (foglioAperto) chiudiFoglio(); VER.ferma = true; S.imp.musVerifica = false; salvaStato(); toast(T('Controllo fermato')); },
  metaAuto: function () { S.imp.musAuto = !S.imp.musAuto; salvaStato(); if (V.scheda === 'altro') render(); chiudiFoglio().then(function () { toast(S.imp.musAuto ? T('I nuovi album si controllano da soli') : T('Controllo dei nuovi album spento')); }); },
  metaControlla: function () { var go = function () { if (V.scheda !== 'libreria' || V.pila.length) vaiScheda('libreria'); M.pila = []; if (M.f === 'cerca') M.f = 'album'; apriM('controlla', ''); }; if (foglioAperto) chiudiFoglio().then(go); else go(); },
  metaApplica: function (el) {
    var p = S.musicaProp[el.dataset.k]; if (!p) return;
    applicaProposta(p, false); S.musicaVer[p.k] = { q: Date.now(), e: 'manuale' }; salvaStato(); ricostruisci(); render();
  },
  metaIgnora: function (el) {
    var k = el.dataset.k; delete S.musicaProp[k]; S.musicaVer[k] = { q: Date.now(), e: 'ignorato' }; salvaStato(); render();
  },
  metaApplicaTutte: function () {
    var ks = Object.keys(S.musicaProp).filter(function (k) { return M.albK[k]; });
    conferma(T('Applicare tutte le correzioni?') + ' (' + ks.length + ')', T('Applica'), false).then(function (si) {
      if (!si) return;
      ks.forEach(function (k) { var p = S.musicaProp[k]; applicaProposta(p, false); S.musicaVer[k] = { q: Date.now(), e: 'manuale' }; });
      salvaStato(); ricostruisci(); render();
    });
  },
  metaAnnullaTutto: function () {
    chiudiFoglio().then(function () { return conferma(T('Togliere tutte le correzioni?') + ' ' + T('I file non sono stati toccati') + '.', T('Togli'), true); }).then(function (si) {
      if (!si) return;
      S.musicaFix = {}; S.musicaAlb = {}; S.musicaProp = {}; S.musicaVer = {}; S.imp.musAuto = false; M.copMia = {}; M.copFileMio = {};
      salvaStato(); ricostruisci(); render();
    });
  },
  metaAlbMenu: function (el) {
    var a = albumDiPagina(el); if (!a) return;
    window._metaA = a.id;
    apriFoglio('<h2>' + esc(a.nome) + '</h2><div class="menu-v">' +
      '<button data-a="metaAlbVerifica">' + I('cerca', 22) + T('Cerca dati e copertina') + '</button>' +
      '<button data-a="metaCop">' + I('podcast', 22) + T('Cambia copertina') + '</button>' +
      (a.fix ? '<button data-a="metaScrivi">' + I('esporta', 22) + T('Scrivi nei file') + '</button>' : '') +
      (a.fix ? '<button class="rosso" data-a="metaAlbOrig">' + I('indietroBase', 22) + T('Dati originali') + '</button>' : '') + '</div>');
  },
  metaAlbVerifica: function () {
    var a = M.album[window._metaA]; if (!a) return;
    chiudiFoglio().then(function () {
      toast(T('Ricerca in corso…'));
      verificaAlbum(a, true).then(function (e) {
        S.musicaVer[a.k0] = { q: Date.now(), e: e }; salvaStato();
        if (e === 'dubbio') AZD.metaControlla();
        else toast(e === 'nessuno' ? T('Album non trovato') : T('Dati già corretti'));
        ricostruisci();
      }, function (err) { console.warn(err); toast(err instanceof TypeError ? T('Senza rete') : err && err.message === 'occupato' ? T('MusicBrainz è occupato: riprova tra poco') : T('Ricerca non riuscita') + (err && err.message ? ' (' + String(err.message).slice(0, 60) + ')' : '')); });
    });
  },
  metaCop: function () {
    var a = M.album[window._metaA]; if (!a) return;
    var q0 = [pulisciArtista(a.oArtista || a.artista), pulisciAlbum(a.oAlbum || a.nome, a.oArtista || a.artista)].filter(Boolean).join(' ');
    chiudiFoglio().then(function () {
      apriFoglio('<h2>' + T('Cambia copertina') + '</h2><div class="sotto">' + esc(a.nome) + '</div>' +
        '<form class="mus-copq" id="mus-copq"><input class="campo" id="mus-copt" type="search" enterkeyhint="search" value="' + esc(q0) + '"><button class="btn" type="submit">' + I('cerca', 20, 2.2) + '</button></form>' +
        '<div class="mus-copie" id="mus-copie"><div class="vuoto"><div class="carica"></div></div></div>', function (f) {
        $('#mus-copq', f).addEventListener('submit', function (ev) {
          ev.preventDefault(); var q = $('#mus-copt').value.trim(); if (!q) return;
          $('#mus-copt').blur(); $('#mus-copie').innerHTML = '<div class="vuoto"><div class="carica"></div></div>';
          cercaCopertineTesto(q, a.oAlbum || a.nome, a.oArtista || a.artista).then(function (l) { mostraCopie(a, l.map(function (x) { return x.url; })); });
        });
      });
      var c = S.musicaAlb[a.k0] || {}, mb = c.mb;
      var trovaMb = mb && /^[0-9a-f-]{36}$/.test(mb) ? Promise.resolve(mb) : cercaAlbum(a).then(function (x) { return x.v && x.v.punti >= 0.45 ? x.v.rel.id : ''; }, function () { return ''; });
      Promise.all([trovaMb.then(function (id) { return id ? copCAA(id, '') : ''; }, function () { return ''; }), cercaCopertine(a.oAlbum || a.nome, a.oArtista || a.artista)]).then(function (r) {
        mostraCopie(a, (r[0] ? [r[0]] : []).concat(r[1].map(function (x) { return x.url; })));
      });
    });
  },
  metaCopBrano: function () {
    var x = window._musB; if (!x) return; var b = x.b;
    window._metaB = b.k0; window._metaA = null;
    var an = analizzaTitolo(b.o.titolo, b.o.artista), q0 = [pulisciArtista(an.artista), an.titolo].filter(Boolean).join(' ');
    chiudiFoglio().then(function () {
      apriFoglio('<h2>' + T('Cerca dati e copertina') + '</h2><div class="sotto">' + esc(b.o.titolo) + (b.dur ? ' · ' + durata(b.dur) : '') + '</div>' +
        '<form class="mus-copq" id="mus-copq"><input class="campo" id="mus-copt" type="search" enterkeyhint="search" value="' + esc(q0) + '"><button class="btn" type="submit">' + I('cerca', 20, 2.2) + '</button></form>' +
        '<div class="menu-v mus-trovati" id="mus-copie"><div class="vuoto"><div class="carica"></div></div></div>', function (f) {
        $('#mus-copq', f).addEventListener('submit', function (ev) {
          ev.preventDefault(); var q = $('#mus-copt').value.trim(); if (!q) return;
          $('#mus-copt').blur(); $('#mus-copie').innerHTML = '<div class="vuoto"><div class="carica"></div></div>';
          Promise.all([brDeezer(an, q), brItunes(an, q)]).then(function (r) { mostraTrovati(b, r[0].concat(r[1])); });
        });
      });
      cercaBrano(b).then(function (r) { mostraTrovati(b, r.l); });
    });
  },
  metaTrovato: function (el) {
    var b = M.perK0[window._metaB], d = (window._metaTrovati || [])[+el.dataset.i]; if (!b || !d) return;
    var f = { manuale: true };
    if (d.titolo && d.titolo !== b.o.titolo) f.titolo = d.titolo;
    if (d.artista && d.artista !== b.o.artista) f.artista = d.artista;
    if (d.album) f.album = d.album;
    if (d.anno) f.anno = d.anno;
    if (d.url) f.cop = d.url;
    S.musicaFix[b.k0] = f; salvaStato();
    delete M.copMia['b' + b.id.slice(1)];
    chiudiFoglio().then(function () { ricostruisci(); toast(T('Dati corretti')); });
  },
  metaSciolti: function () {
    var a = M.album.sciolti; if (!a) return;
    chiudiFoglio().then(function () {
      toast(T('Ricerca in corso…'));
      cercaSciolti(a).then(function () { salvaStato(); ricostruisci(); var n = a.brani.filter(function (b) { var f = S.musicaFix[b.k0]; return f && f.album; }).length; toast(n + ' ' + T('brani messi nel loro album')); }, function () { toast(T('Senza rete')); });
    });
  },
  metaCopTogliB: function () {
    var b = M.perK0[window._metaB], f = b && S.musicaFix[b.k0]; if (!f) return;
    delete f.cop; if (Object.keys(f).every(function (k) { return k === 'auto' || k === 'manuale'; })) delete S.musicaFix[b.k0];
    delete M.copMia['b' + b.id.slice(1)]; delete M.copFileMio['b' + b.id.slice(1)]; salvaStato();
    chiudiFoglio().then(function () { ricostruisci(); });
  },
  metaCopScelta: function (el) {
    var a = M.album[window._metaA], u = (window._metaCopie || [])[+el.dataset.i]; if (!a || !u) return;
    var c = S.musicaAlb[a.k0] || (S.musicaAlb[a.k0] = {}); c.cop = u; c.copV = Date.now(); salvaStato();
    delete M.copMia[a.id];
    chiudiFoglio().then(function () { ricostruisci(); toast(T('Copertina cambiata')); });
  },
  metaCopTogli: function () {
    var a = M.album[window._metaA]; if (!a || !S.musicaAlb[a.k0]) return;
    delete S.musicaAlb[a.k0].cop; delete M.copMia[a.id]; delete M.copFileMio[a.id]; salvaStato();
    chiudiFoglio().then(function () { ricostruisci(); });
  },
  metaAlbOrig: function () {
    var a = M.album[window._metaA]; if (!a) return;
    chiudiFoglio().then(function () {
      var tolti = {};
      a.brani.forEach(function (b) { if (S.musicaFix[b.k0]) { tolti[b.k0] = S.musicaFix[b.k0]; delete S.musicaFix[b.k0]; } });
      var cop = S.musicaAlb[a.k0]; delete S.musicaAlb[a.k0]; delete M.copMia[a.id];
      S.musicaVer[a.k0] = { q: Date.now(), e: 'ignorato' }; salvaStato(); ricostruisci();
      toastAzione(T('Dati originali'), T('Annulla'), function () { Object.keys(tolti).forEach(function (k) { S.musicaFix[k] = tolti[k]; }); if (cop) S.musicaAlb[a.k0] = cop; salvaStato(); ricostruisci(); });
    });
  },
  metaScrivi: function () {
    var a = M.album[window._metaA]; if (!a) return;
    chiudiFoglio().then(function () { return conferma(T('Scrivere i dati corretti e la copertina nei file?') + ' (' + a.brani.length + ')', T('Scrivi'), false); }).then(function (si) { if (si) scriviAlbum(a); });
  },
  metaModifica: function () {
    var x = window._musB; if (!x) return;
    var b = x.b;
    chiudiFoglio().then(function () {
      window._metaB = b.k0;
      apriFoglio('<h2>' + T('Modifica dati') + '</h2><div class="campi-m">' +
        '<label>' + T('Titolo') + '<input class="campo" id="mm-t" value="' + esc(b.titolo) + '"></label>' +
        '<label>' + T('Artista') + '<input class="campo" id="mm-a" value="' + esc(b.artista) + '"></label>' +
        '<label>' + T('Album') + '<input class="campo" id="mm-l" value="' + esc(b.album) + '"></label>' +
        '<div class="due"><label>' + T('Anno') + '<input class="campo" id="mm-y" inputmode="numeric" value="' + (b.anno || '') + '"></label>' +
        '<label>' + T('Numero') + '<input class="campo" id="mm-n" inputmode="numeric" value="' + (b.n || '') + '"></label></div></div>' +
        '<button class="btn" style="width:100%;margin-top:12px" data-a="metaSalvaB">' + T('Salva') + '</button>');
    });
  },
  metaSalvaB: function () {
    var b = M.perK0[window._metaB]; if (!b) return;
    var o = b.o, v = { titolo: $('#mm-t').value.trim(), artista: $('#mm-a').value.trim(), album: $('#mm-l').value.trim(), anno: parseInt($('#mm-y').value, 10) || 0, n: parseInt($('#mm-n').value, 10) || 0 };
    var f = { manuale: true }, prima = S.musicaFix[b.k0];
    if (prima && prima.cop) f.cop = prima.cop; // la copertina scelta resta
    if (v.titolo && v.titolo !== o.titolo) f.titolo = v.titolo;
    if (v.artista !== o.artista) f.artista = v.artista;
    if (v.album !== o.album) f.album = v.album;
    if (v.anno && v.anno !== o.anno) f.anno = v.anno;
    if (v.n && v.n !== o.n) f.n = v.n;
    if (Object.keys(f).length > 1) S.musicaFix[b.k0] = f; else delete S.musicaFix[b.k0];
    salvaStato();
    chiudiFoglio().then(function () { ricostruisci(); });
  },
  metaOrigBrano: function () {
    var x = window._musB; if (!x) return;
    var k = x.b.k0, f = S.musicaFix[k]; delete S.musicaFix[k]; salvaStato();
    chiudiFoglio().then(function () { ricostruisci(); toastAzione(T('Dati originali'), T('Annulla'), function () { S.musicaFix[k] = f; salvaStato(); ricostruisci(); }); });
  }
};
