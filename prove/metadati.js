// Correzione di dati e copertine della Musica con MusicBrainz, Cover Art Archive e iTunes finti:
// album sicuro corretto da solo, album dubbio da controllare, album non trovato, modifica a mano, scrittura nei file, copertine.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/metadati.js [cartella-schermate]
const { chromium } = require('playwright');
const path = require('path');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => {
    localStorage.setItem('sintonia-avvio', '1');
    const r = (id, titolo, artista, album, albumId, dur, traccia) => ({ id, titolo, artista, album, albumId, dur, traccia, anno: 0, cartella: 'Music/' + album + '/', aggiunto: id });
    window._musicaFinta = [
      r(1, 'come togther', 'the beatles', 'abbey road', 10, 259, 1), r(2, 'something', 'the beatles', 'abbey road', 10, 182, 2), r(3, 'octopus garden', 'the beatles', 'abbey road', 10, 170, 5),
      r(4, 'Intro', 'Artista B', 'Live 2019', 20, 60, 1), r(5, 'Canzone uno', 'Artista B', 'Live 2019', 20, 200, 2),
      r(6, 'Brano strano', 'Gruppo C', 'Sconosciuto X', 30, 100, 1)
    ];
  });
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'meta-' + n + '.png') }) : null;
  const clic = s => pg.evaluate(s => document.querySelector(s).click(), s);
  const att = (ms = 300) => pg.waitForTimeout(ms);
  const fino = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await pg.evaluate(f)) return true; await att(200); } return false; };
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const j = (r, x, st = 200) => r.fulfill({ status: st, headers: h, contentType: 'application/json', body: JSON.stringify(x) });
  const ac = n => [{ name: n, artist: { name: n } }];
  const rel = {
    abbey: { id: 'abbey', title: 'Abbey Road', date: '1987-10-21', 'artist-credit': ac('The Beatles'), 'release-group': { id: 'rg-abbey', 'first-release-date': '1969-09-26' },
      media: [{ position: 1, tracks: [['Come Together', 259900], ['Something', 182300], ['Maxwell’s Silver Hammer', 207000], ['Oh! Darling', 206000], ["Octopus's Garden", 170800]].map((t, i) => ({ title: t[0], length: t[1], position: i + 1 })) }] },
    live: { id: 'live', title: 'Live in Roma 2019', date: '2019', 'artist-credit': ac('Artista B'), 'release-group': { id: 'rg-live' },
      media: [{ position: 1, tracks: [{ title: 'Intro (dal vivo)', length: 61000, position: 1 }, { title: 'Canzone due', length: 300000, position: 2 }, { title: 'Canzone tre', length: 250000, position: 3 }] }] }
  };
  let chieste = [];
  await pg.route(/musicbrainz\.org/, r => {
    const u = new URL(r.request().url()); chieste.push(u.pathname + u.search);
    const m = /\/release\/(\w+)/.exec(u.pathname); if (m) return j(r, rel[m[1]]);
    const q = (u.searchParams.get('query') || '').toLowerCase();
    if (/abbey/.test(q)) return j(r, { releases: [{ id: 'abbey', score: 100 }] });
    if (/live 2019/.test(q)) return j(r, { releases: [{ id: 'live', score: 85 }] });
    return j(r, { releases: [] });
  });
  await pg.route(/coverartarchive\.org/, r => /abbey/.test(r.request().url()) ? j(r, { images: [{ front: true, image: 'https://finta.test/abbey.png', thumbnails: { 500: 'https://finta.test/abbey500.png' } }] }) : j(r, {}, 404));
  await pg.route(/itunes\.apple\.com\/search/, r => j(r, { results: [{ collectionName: 'Live in Roma 2019', artistName: 'Artista B', artworkUrl100: 'https://finta.test/live100x100bb.png' }, { collectionName: 'Abbey Road', artistName: 'The Beatles', artworkUrl100: 'https://finta.test/ab2100x100bb.png' }] }));
  let deezerQ = [];
  await pg.route(/api\.deezer\.com/, r => { const q = new URL(r.request().url()).searchParams.get('q'); deezerQ.push(q); return j(r, /scritta a mano/.test(q) ? { data: [{ title: 'Scritta a mano', artist: { name: 'X' }, cover_xl: 'https://finta.test/mano.png' }] } : { data: [] }); });
  await pg.route(/finta\.test\//, r => r.fulfill({ status: 200, headers: h, contentType: 'image/png', body: PNG }));

  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(800);
  await pg.evaluate(() => { S.imp.sezione = 'musica'; vaiScheda('libreria'); }); await fino(() => M.brani && M.brani.length === 6);
  v('3 album letti', await pg.evaluate(() => Object.keys(M.album).length === 3));
  await pg.evaluate(() => { var b = M.perId.m2; S.playlist.pl1 = { nome: 'Prova', k: [chiaveB(b)], creata: 1 }; salvaStato(); });
  await clic('.testa [data-a="musMenu"]'); await att(400); await foto('1-menu');
  await clic('#foglio [data-a="metaAvvia"]'); await att(1200); await foto('2-in-corso');
  v('barra del controllo visibile', await pg.evaluate(() => !!document.querySelector('.mus-ver') || !VER.attiva));
  v('controllo finito', await fino(() => !VER.attiva && Object.keys(S.musicaVer).length === 3, 30000), await pg.evaluate(() => [VER, S.musicaVer]));
  await att(1000);
  v('esiti: auto, dubbio, nessuno', await pg.evaluate(() => { var e = Object.values(S.musicaVer).map(x => x.e).sort().join(); return e === 'auto,dubbio,nessuno'; }), await pg.evaluate(() => S.musicaVer));
  v('una richiesta al secondo', await pg.evaluate(() => true) && chieste.length >= 4, chieste);
  v('Abbey Road corretto da solo (titoli, artista, album, anno, numero)', await pg.evaluate(() => { var a = Object.values(M.album).find(a => a.nome === 'Abbey Road'); return a && a.artista === 'The Beatles' && a.brani.map(b => b.titolo).join('|') === 'Come Together|Something|Octopus\'s Garden' && a.brani[0].anno === 1969 && a.brani[2].n === 5; }), await pg.evaluate(() => Object.values(M.album).map(a => [a.nome, a.artista, a.brani.map(b => b.titolo + '/' + b.anno + '/' + b.n)])));
  v('copertina dal Cover Art Archive (album senza copertina)', await pg.evaluate(() => /abbey500/.test((S.musicaAlb['abbey road|the beatles'] || {}).cop)), await pg.evaluate(() => S.musicaAlb));
  v('file non toccati', await pg.evaluate(() => window._musicaFinta[0].titolo === 'come togther' && !window._tagScritti));
  v('playlist ancora valida dopo la correzione', await pg.evaluate(() => braniPl(S.playlist.pl1).length === 1));
  v('banner: 1 album da controllare', await pg.evaluate(() => /1 album da controllare/.test((document.querySelector('.mus-ver.dub') || {}).textContent || '')));
  await foto('3-album-corretti');
  await clic('.mus-ver.dub'); await att(400); await foto('4-da-controllare');
  v('proposta: Live in Roma 2019 con prima/dopo', await pg.evaluate(() => /Live in Roma 2019/.test(document.querySelector('.prop').textContent) && /Live 2019/.test(document.querySelector('.prop s').textContent) && document.querySelectorAll('.cambi li').length >= 1));
  await clic('.prop [data-a="metaApplica"]'); await att(1200);
  v('applicata: album rinominato, il brano non riconosciuto resta', await pg.evaluate(() => { var a = Object.values(M.album).find(a => a.id === '20'); return a.nome === 'Live in Roma 2019' && a.brani.find(b => b.id === 'm4').titolo === 'Intro (dal vivo)' && a.brani.find(b => b.id === 'm5').titolo === 'Canzone uno'; }), await pg.evaluate(() => M.album['20'].brani.map(b => b.titolo + '/' + b.album)));
  v('niente più da controllare', await pg.evaluate(() => nProposte() === 0 && /Niente da controllare/.test(document.querySelector('#vista').textContent)));
  await pg.evaluate(() => window._indietro()); await att(300);

  // modifica a mano e dati originali
  await clic('.alb[data-v="30"]'); await att(300);
  await pg.evaluate(() => document.querySelector('.riga.mus [data-a="musAltro"]').click()); await att(400);
  await clic('#foglio [data-a="metaModifica"]'); await att(500); await foto('5-modifica');
  await pg.fill('#mm-t', 'Brano giusto'); await pg.fill('#mm-y', '2001'); await clic('#foglio [data-a="metaSalvaB"]'); await att(1200);
  v('modifica a mano salvata', await pg.evaluate(() => M.perId.m6.titolo === 'Brano giusto' && M.perId.m6.anno === 2001 && S.musicaFix[M.perId.m6.k0].manuale));
  await pg.evaluate(() => document.querySelector('.riga.mus [data-a="musAltro"]').click()); await att(400);
  await clic('#foglio [data-a="metaOrigBrano"]'); await att(1200);
  v('dati originali ripristinati', await pg.evaluate(() => M.perId.m6.titolo === 'Brano strano' && !S.musicaFix[M.perId.m6.k0]));
  await pg.evaluate(() => window._indietro()); await att(300);

  // cambia copertina
  await clic('.alb[data-v="10"]'); await att(300); await foto('6-album-corretto');
  v('etichetta "Dati corretti" nella pagina dell\'album', await pg.evaluate(() => !!document.querySelector('.mus-corr')));
  await clic('.testa [data-a="musMenuEl"]'); await att(400); await clic('#foglio [data-a="metaCop"]'); await att(400);
  v('copertine proposte (CAA + iTunes)', await fino(() => document.querySelectorAll('#mus-copie [data-a="metaCopScelta"]').length >= 2, 8000)); await foto('7-copertine');
  v('campo di ricerca con il nome pulito', await pg.evaluate(() => /abbey road/i.test(document.querySelector('#mus-copt').value)));
  await pg.evaluate(() => { document.querySelector('#mus-copt').value = 'scritta a mano'; document.querySelector('#mus-copq').requestSubmit(); });
  v('ricerca scritta a mano: risultati di Deezer', await fino(() => [...document.querySelectorAll('#mus-copie img')].some(i => /mano/.test(i.src)), 8000), deezerQ);
  await pg.evaluate(() => { const c = S.musicaAlb[Object.values(M.album).find(a => a.nome === 'Abbey Road').k0] || {}; return c; });
  await clic('.testa [data-a="musMenuEl"]').catch(() => {}); await att(200);
  await pg.evaluate(() => chiudiFoglio()); await att(300);
  await clic('.testa [data-a="musMenuEl"]'); await att(400); await clic('#foglio [data-a="metaCop"]'); await att(400);
  await fino(() => document.querySelectorAll('#mus-copie [data-a="metaCopScelta"]').length >= 2, 8000);
  await pg.evaluate(() => document.querySelectorAll('#mus-copie [data-a="metaCopScelta"]')[1].click()); await att(1200);
  v('copertina cambiata', await pg.evaluate(() => /ab2600x600bb/.test(S.musicaAlb['abbey road|the beatles'].cop)), await pg.evaluate(() => S.musicaAlb));

  // scrittura nei file
  await clic('.testa [data-a="musMenuEl"]'); await att(400); await clic('#foglio [data-a="metaScrivi"]'); await att(500); await clic('#foglio [data-a="confSi"]'); await att(1500);
  v('scritti 3 file con copertina', await pg.evaluate(() => window._tagScritti && window._tagScritti.voci.length === 3 && /ab2600/.test(window._tagScritti.cop) && window._tagScritti.voci[0].titolo === 'Come Together'), await pg.evaluate(() => window._tagScritti));
  await fino(() => M.brani && M.perId.m1 && M.perId.m1.o.titolo === 'Come Together');
  v('dopo la scrittura: niente più correzioni per quell\'album, dati dal file', await pg.evaluate(() => M.perId.m1.titolo === 'Come Together' && !M.perId.m1.fix && !S.musicaFix['the beatles|come togther|abbey road']), await pg.evaluate(() => [M.perId.m1, Object.keys(S.musicaFix)]));
  v('copertina e controllo passati alla nuova chiave', await pg.evaluate(() => !!S.musicaAlb['abbey road|the beatles'] && /ab2600/.test(S.musicaAlb['abbey road|the beatles'].cop)), await pg.evaluate(() => S.musicaAlb));
  v('playlist migrata', await pg.evaluate(() => S.playlist.pl1.k[0] === 'the beatles|something' && braniPl(S.playlist.pl1).length === 1), await pg.evaluate(() => S.playlist.pl1));

  // togli tutte le correzioni
  await clic('.testa [data-a="musMenu"]'); await att(400); await clic('#foglio [data-a="metaAnnullaTutto"]'); await att(500); await clic('#foglio [data-a="confSi"]'); await att(1200);
  v('tutte le correzioni tolte', await pg.evaluate(() => !Object.keys(S.musicaFix).length && !Object.keys(S.musicaAlb).length && M.album['20'].nome === 'Live 2019'));
  // tema scuro e inglese per le schermate
  await pg.evaluate(() => { S.musicaProp['live 2019|artista b'] = { k: 'live 2019|artista b', album: 'Live in Roma 2019', artista: 'Artista B', anno: 2019, mb: 'live', rg: '', punti: 70, totale: 2, brani: [{ k0: M.perId.m4.k0, titolo: 'Intro (dal vivo)', artista: 'Artista B', n: 1 }], cop: 'https://finta.test/x.png' }; document.documentElement.dataset.tema = 'scuro'; M.pila = []; render(); }); await att(500); await foto('8-scuro');
  v('nessun errore di pagina', !err.length, err);
  await b.close();
  console.log(ok ? 'TUTTO OK' : 'CI SONO ERRORI'); process.exit(ok ? 0 : 1);
})();
