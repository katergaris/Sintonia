/* Utilità, archivio (IndexedDB), feed RSS, OPML e ricerca. Script classico: niente moduli ES. */
'use strict';

/* ---------- utilità ---------- */
function hash(s) { // FNV-1a 32 bit, in base 36
  var h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function durata(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function durataBreve(sec) {
  sec = Math.round(sec || 0);
  if (sec <= 0) return '';
  var h = Math.floor(sec / 3600), m = Math.round(sec % 3600 / 60);
  return h ? h + ' h ' + (m ? m + ' min' : '') : Math.max(1, m) + ' min';
}
function dataBreve(ms) {
  if (!ms) return '';
  var d = new Date(ms), oggi = new Date();
  var g = Math.floor((new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  if (g === 0) return T('Oggi');
  if (g === 1) return T('Ieri');
  if (g < 7) return d.toLocaleDateString(LINGUA, { weekday: 'short' });
  return d.toLocaleDateString(LINGUA, d.getFullYear() !== oggi.getFullYear() ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
}
function byte(n) {
  if (!n) return '0 MB';
  if (n > 1e9) return decim((n / 1e9).toFixed(1)) + ' GB';
  return Math.max(1, Math.round(n / 1e6)) + ' MB';
}
function rimbalzo(f, ms) { var t; return function () { clearTimeout(t); t = setTimeout(f, ms); }; }

/* ---------- archivio: un solo object store chiave → valore ---------- */
var DB = (function () {
  var aperto = null;
  function apri() {
    if (aperto) return aperto;
    aperto = new Promise(function (ok, ko) {
      var r = indexedDB.open('sintonia', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { ko(r.error); };
    });
    return aperto;
  }
  function tx(modo, f) {
    return apri().then(function (db) {
      return new Promise(function (ok, ko) {
        var t = db.transaction('kv', modo), st = t.objectStore('kv'), r = f(st);
        t.oncomplete = function () { ok(r && r.result); };
        t.onerror = function () { ko(t.error); };
      });
    });
  }
  return {
    leggi: function (k) { return tx('readonly', function (s) { return s.get(k); }); },
    scrivi: function (k, v) { return tx('readwrite', function (s) { s.put(v, k); }); },
    togli: function (k) { return tx('readwrite', function (s) { s.delete(k); }); },
    chiavi: function () { return tx('readonly', function (s) { return s.getAllKeys(); }); }
  };
})();

/* ---------- feed RSS ---------- */
function figlio(el, nome) {
  for (var i = 0; i < el.children.length; i++) if (el.children[i].tagName === nome) return el.children[i];
  return null;
}
function testoDi(el, nome) { var n = figlio(el, nome); return n ? n.textContent.trim() : ''; }
function figli(el, nome) { var l = []; for (var i = 0; i < el.children.length; i++) if (el.children[i].tagName === nome) l.push(el.children[i]); return l; }
/* Podcasting 2.0: ospiti e conduttori (podcast:person), solo indirizzi http(s) */
function persone(el) {
  return figli(el, 'podcast:person').map(function (x) {
    var h = x.getAttribute('href') || '', im = x.getAttribute('img') || '';
    return { n: senzaEntita(x.textContent.trim()), ruolo: (x.getAttribute('role') || 'host').toLowerCase(), img: /^https?:/.test(im) ? im : '', href: /^https?:/.test(h) ? h : '' };
  }).filter(function (x) { return x.n; }).slice(0, 12);
}
/* podcast:funding: "Sostieni il podcast" */
function finanziamenti(el) {
  return figli(el, 'podcast:funding').map(function (x) { return { url: x.getAttribute('url') || '', testo: senzaEntita(x.textContent.trim()).slice(0, 80) }; })
    .filter(function (x) { return /^https?:/.test(x.url); }).slice(0, 3);
}
function secondi(s) {
  if (!s) return 0;
  s = String(s).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(parseFloat(s));
  var p = s.split(':').map(Number);
  if (p.some(isNaN)) return 0;
  return p.reduce(function (a, b) { return a * 60 + b; }, 0);
}
var ENTITA = { nbsp: 160, copy: 169, reg: 174, laquo: 171, raquo: 187, egrave: 232, eacute: 233, agrave: 224, igrave: 236, ograve: 242, ugrave: 249, Egrave: 200, Eacute: 201, Agrave: 192, hellip: 8230, ndash: 8211, mdash: 8212, rsquo: 8217, lsquo: 8216, rdquo: 8221, ldquo: 8220, euro: 8364, middot: 183, bull: 8226, deg: 176, trade: 8482 };
function aggiustaXml(t) {
  // errori frequenti nei feed: BOM o spazi prima di <?xml, entità HTML, & non codificate, caratteri di controllo
  return t.replace(/^\uFEFF/, '').replace(/^\s+</, '<')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&([a-zA-Z]+);/g, function (m, n) { return /^(amp|lt|gt|quot|apos)$/.test(n) ? m : ENTITA[n] ? '&#' + ENTITA[n] + ';' : '&amp;' + n + ';'; })
    .replace(/&(?!#?\w+;)/g, '&amp;');
}
/* entità HTML rimaste nel testo ("&amp;" scritto due volte, "&nbsp;"): diventano i caratteri veri */
function senzaEntita(s) {
  if (!s || !/&#?\w+;/.test(s)) return s || '';
  var t = document.createElement('textarea'); t.innerHTML = s;
  return t.value.replace(/ /g, ' ');
}
function testoPiano(html) { return senzaEntita(String(html || '').replace(/<[^>]+>/g, ' ')).replace(/ {2,}/g, ' ').trim(); }
function parseFeed(xml, feedUrl) {
  var doc = new DOMParser().parseFromString(xml.replace(/^\uFEFF/, '').replace(/^\s+</, '<'), 'text/xml');
  if (doc.getElementsByTagName('parsererror').length) doc = new DOMParser().parseFromString(aggiustaXml(xml), 'text/xml');
  if (doc.getElementsByTagName('parsererror').length) {
    if (/<html[\s>]/i.test(xml.slice(0, 2000))) throw new Error(T('l\'indirizzo porta a una pagina web, non a un feed'));
    throw new Error(T('feed con errori di formato'));
  }
  var ch = doc.getElementsByTagName('channel')[0];
  if (!ch) throw new Error(T('Non è un feed di podcast'));
  var imgEl = figlio(ch, 'itunes:image'), img = imgEl ? imgEl.getAttribute('href') : '';
  if (!img) { var im = figlio(ch, 'image'); if (im) img = testoDi(im, 'url'); }
  var nuovoUrl = testoDi(ch, 'itunes:new-feed-url');
  var pod = {
    titolo: senzaEntita(testoDi(ch, 'title')) || feedUrl,
    autore: testoDi(ch, 'itunes:author') || testoDi(ch, 'managingEditor') || '',
    descr: testoDi(ch, 'description') || testoDi(ch, 'itunes:summary'),
    img: img || '',
    sito: testoDi(ch, 'link'),
    tipo: (testoDi(ch, 'itunes:type') || '').toLowerCase(),
    nuovoUrl: nuovoUrl && nuovoUrl !== feedUrl ? nuovoUrl : '',
    sostieni: finanziamenti(ch),
    persone: persone(ch),
    bloccato: /^yes$/i.test(testoDi(ch, 'podcast:locked')) // solo informazione: Sintonia non ripubblica i feed
  };
  var items = ch.getElementsByTagName('item'), ep = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i], enc = figlio(it, 'enclosure');
    if (!enc || !enc.getAttribute('url')) continue;
    var url = enc.getAttribute('url'), guid = testoDi(it, 'guid') || url;
    var iim = figlio(it, 'itunes:image'), cap = figlio(it, 'podcast:chapters'), stg = figlio(it, 'podcast:season'), num = figlio(it, 'podcast:episode');
    ep.push({
      guid: guid,
      titolo: senzaEntita(testoDi(it, 'title')) || T('Puntata'),
      data: Date.parse(testoDi(it, 'pubDate')) || 0,
      dur: secondi(testoDi(it, 'itunes:duration')),
      url: url,
      tipo: enc.getAttribute('type') || '',
      bytes: parseInt(enc.getAttribute('length'), 10) || 0,
      img: iim ? iim.getAttribute('href') || '' : '',
      note: testoDi(it, 'content:encoded') || testoDi(it, 'description') || testoDi(it, 'itunes:summary'),
      capitoli: cap ? cap.getAttribute('url') || '' : '',
      stagione: parseInt(testoDi(it, 'itunes:season'), 10) || (stg ? parseInt(stg.textContent, 10) || 0 : 0),
      stagioneNome: stg ? senzaEntita(stg.getAttribute('name') || '').slice(0, 60) : '',
      numero: parseInt(testoDi(it, 'itunes:episode'), 10) || (num ? parseInt(num.textContent, 10) || 0 : 0),
      persone: persone(it),
      trascr: figli(it, 'podcast:transcript').map(function (x) { return { url: x.getAttribute('url') || '', tipo: (x.getAttribute('type') || '').toLowerCase(), lingua: x.getAttribute('language') || '' }; })
        .filter(function (x) { return /^https?:/.test(x.url); })
    });
  }
  ep.sort(function (a, b) { return b.data - a.data; });
  return { pod: pod, ep: ep };
}
function scaricaTesto(url) {
  return fetch(url, { cache: 'no-store', headers: { 'User-Agent': 'Sintonia/1.0 (Android; podcast)', 'Accept': 'application/rss+xml, application/xml, text/xml, */*' } }).then(function (r) {
    if (!r.ok) throw new Error(r.status === 404 || r.status === 410 ? T('feed non più disponibile') + ' (' + r.status + ')' : r.status === 401 || r.status === 403 ? T('feed privato o bloccato') + ' (' + r.status + ')' : T('errore del server') + ' (' + r.status + ')');
    return r.text();
  }, function () { throw new Error(T('server non raggiungibile')); });
}
function leggiFeed(url) {
  return scaricaTesto(url).then(function (t) { return parseFeed(t, url); });
}

/* Note della puntata: solo testo, paragrafi, elenchi e link; i tempi "12:30" diventano link al punto. */
function noteSicure(html) {
  var doc = new DOMParser().parseFromString('<div>' + (html || '') + '</div>', 'text/html');
  var ok = { P: 1, BR: 1, UL: 1, OL: 1, LI: 1, B: 1, STRONG: 1, I: 1, EM: 1, A: 1, H3: 1, H4: 1, BLOCKQUOTE: 1 };
  function pulisci(n) {
    var out = '';
    n.childNodes.forEach(function (c) {
      if (c.nodeType === 3) out += esc(c.textContent).replace(/\b(\d{1,2}:)?\d{1,2}:\d{2}\b/g, function (t) {
        return '<a class="tempo" data-t="' + secondi(t) + '">' + t + '</a>';
      });
      else if (c.nodeType === 1) {
        if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|NOSCRIPT|TEMPLATE|SVG|MATH)$/.test(c.tagName)) return;
        var dentro = pulisci(c);
        if (!ok[c.tagName]) { out += /^(DIV|SECTION|H1|H2|H5|H6|TABLE|TR)$/.test(c.tagName) ? '<p>' + dentro + '</p>' : dentro; return; }
        if (c.tagName === 'A') {
          var href = c.getAttribute('href') || '';
          out += /^https?:/i.test(href) ? '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + dentro + '</a>' : dentro;
        } else if (c.tagName === 'BR') out += '<br>';
        else { var t = c.tagName.toLowerCase(); out += '<' + t + '>' + dentro + '</' + t + '>'; }
      }
    });
    return out;
  }
  var r = pulisci(doc.body.firstChild);
  r = r.replace(/<p>(?:\s|\u00a0|&nbsp;|<br>)*<\/p>/g, '').replace(/(?:<br>\s*){3,}/g, '<br><br>'); // niente righe vuote a ripetizione
  if (!/<(p|br|li)/.test(r)) r = r.replace(/\n{2,}/g, '<br><br>').replace(/\n/g, '<br>');
  return r;
}

/* ---------- OPML ---------- */
function leggiOPML(testo) {
  var doc = new DOMParser().parseFromString(testo, 'text/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error(T('File OPML non leggibile'));
  var body = doc.getElementsByTagName('body')[0];
  if (!body) throw new Error(T('File OPML non leggibile'));
  var feed = [], visti = {};
  function giro(el, cartella) {
    for (var i = 0; i < el.children.length; i++) {
      var o = el.children[i];
      if (o.tagName !== 'outline') continue;
      var url = o.getAttribute('xmlUrl') || o.getAttribute('xmlurl');
      if (url) {
        if (!visti[url]) { visti[url] = 1; feed.push({ url: url, titolo: o.getAttribute('text') || o.getAttribute('title') || url, cartella: cartella }); }
      } else if (o.children.length) giro(o, o.getAttribute('text') || o.getAttribute('title') || null);
    }
  }
  var radice = body, figli = [].filter.call(body.children, function (o) { return o.tagName === 'outline'; });
  // Pocket Casts e altre app mettono tutto dentro un unico gruppo ("feeds", "Podcasts"…): non è una cartella
  while (figli.length === 1 && !figli[0].getAttribute('xmlUrl') && figli[0].children.length) {
    radice = figli[0];
    figli = [].filter.call(radice.children, function (o) { return o.tagName === 'outline'; });
  }
  giro(radice, null);
  feed.forEach(function (f) { if (f.cartella && /^(feeds?|podcasts?|subscriptions?|iscrizioni|abbonamenti)$/i.test(f.cartella.trim())) f.cartella = null; });
  return feed;
}
function scriviOPML(gruppi) { // gruppi: [{nome|null, podcast:[{titolo,url}]}]
  function o(p) { return '    <outline type="rss" text="' + esc(p.titolo) + '" title="' + esc(p.titolo) + '" xmlUrl="' + esc(p.url) + '"/>\n'; }
  var s = '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>Sintonia</title><dateCreated>' +
    new Date().toUTCString() + '</dateCreated></head>\n  <body>\n';
  gruppi.forEach(function (g) {
    if (!g.nome) { g.podcast.forEach(function (p) { s += o(p).slice(2); }); return; }
    s += '    <outline text="' + esc(g.nome) + '" title="' + esc(g.nome) + '">\n' +
      g.podcast.map(function (p) { return '  ' + o(p); }).join('') + '    </outline>\n';
  });
  return s + '  </body>\n</opml>\n';
}

/* ---------- classifiche di Apple Podcasts per paese e categoria (RSS pubblico, senza chiave) ---------- */
var GENERI_TOP = [[0, 'In tendenza'], [1489, 'Notizie'], [1303, 'Comicità'], [1324, 'Società e cultura'], [1488, 'True crime'],
  [1487, 'Storia'], [1533, 'Scienza'], [1318, 'Tecnologia'], [1321, 'Economia'], [1545, 'Sport'], [1512, 'Salute'],
  [1304, 'Istruzione'], [1309, 'TV e cinema'], [1310, 'Musica'], [1483, 'Narrativa'], [1305, 'Bambini e famiglia']];
function classifica(genere) {
  var u = 'https://itunes.apple.com/' + paeseLocale().toLowerCase() + '/rss/toppodcasts/limit=50' + (genere ? '/genre=' + genere : '') + '/json';
  return fetch(u).then(function (r) { return r.json(); }).then(function (j) {
    var voci = (j.feed && j.feed.entry) || [];
    if (!Array.isArray(voci)) voci = [voci];
    var ids = voci.map(function (e) { return e.id && e.id.attributes && e.id.attributes['im:id']; }).filter(Boolean);
    if (!ids.length) return [];
    // l'indirizzo del feed non è nella classifica: una sola richiesta per tutti
    return fetch('https://itunes.apple.com/lookup?entity=podcast&id=' + ids.join(',')).then(function (r) { return r.json(); }).then(function (l) {
      var per = {};
      (l.results || []).forEach(function (x) { if (x.feedUrl) per[x.collectionId] = x; });
      return ids.map(function (id) { return per[id]; }).filter(Boolean).map(function (x) {
        return { url: x.feedUrl, titolo: x.collectionName, autore: x.artistName, img: x.artworkUrl600 || x.artworkUrl100 || '', genere: x.primaryGenreName || '' };
      });
    });
  });
}

/* ---------- ricerca (catalogo pubblico di Apple Podcasts) ---------- */
function cercaPodcast(q) {
  var u = 'https://itunes.apple.com/search?media=podcast&entity=podcast&limit=40&country=' + paeseLocale() + '&term=' + encodeURIComponent(q);
  return fetch(u).then(function (r) { return r.json(); }).then(function (j) {
    return (j.results || []).filter(function (x) { return x.feedUrl; }).map(function (x) {
      return { url: x.feedUrl, titolo: x.collectionName, autore: x.artistName, img: x.artworkUrl600 || x.artworkUrl100 || '', genere: x.primaryGenreName || '' };
    });
  });
}
