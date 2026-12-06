// Musica modello Auxio (fase A) + brani senza album vero + tastiera della ricerca.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/auxio.js [cartella-schermate]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => {
    localStorage.setItem('sintonia-avvio', '1');
    const l = []; let id = 1;
    const gen = ['Rock', 'Pop', 'Jazz', ''];
    for (let a = 0; a < 40; a++) {
      const nome = (a === 3 ? 'The Wall' : a === 4 ? 'Il Volo' : 'Album ' + String(a).padStart(2, '0'));
      for (let t = 1; t <= 5; t++) l.push({ id: id++, titolo: 'Brano ' + a + '-' + t, artista: a === 3 ? 'The Band' : 'Artista ' + (a % 7), album: nome, albumId: 1000 + a, dur: 100 + a + t, traccia: (t > 3 ? 2000 : 1000) + t, anno: 1980 + a, cartella: 'Music/Artista ' + (a % 7) + '/' + nome, aggiunto: 1000 + a, genere: gen[a % 4] });
    }
    // cartella "Music" senza tag album: Android mette il nome della cartella come album
    ['Artista X – Prima canzone (Official Video)', 'Seconda', 'd8168b21ca918f0abfb1f33d684915fb', 'Artista Z - Quarta (Lyric Video)'].forEach((t, i) =>
      l.push({ id: id++, titolo: t, artista: ['canale1', 'Artista Y', '<unknown>', 'canale2'][i], album: 'Music', albumId: 9, dur: 200, traccia: 0, anno: 2024, cartella: 'Music', aggiunto: 5000, genere: '' }));
    // cartella "Audio" con un solo artista (canale YouTube)
    for (let i = 0; i < 3; i++) l.push({ id: id++, titolo: 'Gruppo - Canzone ' + i + ' (Lyric Video)', artista: 'gruppoband', album: 'Audio', albumId: 8, dur: 210, traccia: 0, anno: 2025, cartella: 'Download/Audio', aggiunto: 6000, genere: '' });
    window._musicaFinta = l;
  });
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'aux-' + n + '.png') }) : null;
  const clic = s => pg.evaluate(s => document.querySelector(s).click(), s);
  const att = (ms = 250) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(700);
  await pg.evaluate(() => { S.imp.sezione = 'musica'; vaiScheda('libreria'); });
  await pg.waitForSelector('.mus-alb .alb');

  v('scheda di partenza: Album', await pg.evaluate(() => M.f === 'album' && document.querySelector('#chips-m .chip.on').dataset.v === 'album'));
  v('schede: Album, Artisti, Brani, Generi, Playlist, Cartelle', await pg.evaluate(() => [...document.querySelectorAll('#chips-m .chip')].map(c => c.dataset.v).join() === 'album,artisti,brani,generi,playlist,cartelle'));
  v('finto album "Music" sparito', await pg.evaluate(() => !Object.values(M.album).some(a => a.nome === 'Music' || a.nome === 'Audio')));
  v('brani sciolti in "Brani senza album" in fondo alla griglia', await pg.evaluate(() => { const t = [...document.querySelectorAll('.mus-alb .alb b')].map(x => x.textContent); return t[t.length - 1] === 'Brani senza album' && M.album.sciolti.brani.length === 7; }));
  v('ordinamento intelligente: "The Wall" sotto W, "Il Volo" sotto V', await pg.evaluate(() => { const t = [...document.querySelectorAll('.mus-alb .alb b')].map(x => x.textContent); return t.indexOf('Il Volo') > t.indexOf('Album 39') && t.indexOf('The Wall') > t.indexOf('Il Volo'); }));
  await foto('1-album');
  // ordinamento per anno decrescente
  await clic('.testa [data-a="musOrdina"]'); await att(300);
  v('foglio Ordina con i criteri degli album', await pg.evaluate(() => document.querySelectorAll('#foglio [data-a="musOrdV"]').length === 6));
  await clic('#foglio [data-a="musOrdV"][data-k="anno"]'); await att(400);
  await clic('.testa [data-a="musOrdina"]'); await att(300);
  await clic('#foglio [data-a="musOrdDir"][data-v="giu"]'); await att(400);
  v('album per anno, dal più recente', await pg.evaluate(() => /Album 39/.test(document.querySelectorAll('.mus-alb .alb b')[0].textContent) || document.querySelectorAll('.mus-alb .alb b')[0].textContent === 'Brani senza album'));
  // scorrimento veloce
  await att(300);
  v('scorrimento veloce visibile', await pg.evaluate(() => document.querySelector('#fs') && document.querySelector('#fs').classList.contains('on')));
  const fs = await pg.evaluate(() => { const r = document.querySelector('#fs').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.7 }; });
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fs.x, y: fs.y }] }); await att(150);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: fs.x, y: fs.y + 20 }] }); await att(150);
  const bolla = await pg.evaluate(() => [document.querySelector('#fs .fs-bolla').textContent, vista.scrollTop, getComputedStyle(document.querySelector('#fs .fs-bolla')).display]);
  await foto('2-scorrimento');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await att(200);
  v('trascinando: la pagina scorre e la bolla mostra l\'anno', /^(19|20)\d\d$/.test(bolla[0]) && bolla[1] > 500 && bolla[2] !== 'none', bolla);
  await pg.evaluate(() => { S.imp.musOrd = {}; render(); vista.scrollTop = 0; });

  // generi
  await clic('[data-a="musFiltro"][data-v="generi"]'); await att(300);
  v('generi: Rock, Pop, Jazz e sconosciuto', await pg.evaluate(() => [...document.querySelectorAll('.riga[data-t="genere"] b')].map(x => x.textContent).sort().join() === ['Genere sconosciuto', 'Jazz', 'Pop', 'Rock'].sort().join()));
  await clic('.riga[data-t="genere"][data-v="rock"]'); await att(300);
  v('pagina del genere: 50 brani e Riproduci/Casuale', await pg.evaluate(() => document.querySelectorAll('.riga.mus').length === 50 && document.querySelectorAll('.mus-tasti button').length === 2));
  await foto('3-genere');
  await clic('[data-a="musSu"]'); await att(300);

  // menu uniforme dell'album, Riproduci e Aggiungi alla coda
  await clic('[data-a="musFiltro"][data-v="album"]'); await att(300);
  await pg.evaluate(() => document.querySelector('.alb [data-a="musMenuEl"]').click()); await att(300);
  v('menu dell\'album: Riproduci, Casuale, playlist, artista, copertina', await pg.evaluate(() => ['musElPlay', 'musElPl', 'metaCop'].every(a => document.querySelector('#foglio [data-a="' + a + '"]')) && document.querySelectorAll('#foglio [data-a="musElPlay"]').length === 2));
  await foto('4-menu-album');
  await clic('#foglio [data-a="musElPlay"]'); await att(700);
  v('album in riproduzione', await pg.evaluate(() => S.musicaOra && S.musicaOra.ids.length === 5));
  await pg.evaluate(() => document.querySelectorAll('.alb [data-a="musMenuEl"]')[2].click()); await att(300);
  await clic('#foglio [data-a="musElCoda"]:not([data-dopo])'); await att(400);
  v('Aggiungi alla coda: 5 brani in fondo', await pg.evaluate(() => S.musicaOra.ids.length === 10));
  const alb5 = await pg.evaluate(() => { const b = document.querySelectorAll('.alb [data-a="musMenuEl"]')[5]; b.click(); return b.dataset.v; }); await att(300);
  await clic('#foglio [data-a="musElCoda"][data-dopo]'); await att(400);
  v('Riproduci dopo: subito dopo il brano in ascolto', await pg.evaluate(a => S.musicaOra.ids.length === 15 && M.perId[S.musicaOra.ids[S.musicaOra.i + 1]].alb === a, alb5), await pg.evaluate(() => [S.musicaOra.i, S.musicaOra.ids.slice(0, 8)]));

  // album con due dischi
  await clic('.alb[data-v="1000"]'); await att(300);
  v('album con 2 dischi: due intestazioni', await pg.evaluate(() => document.querySelectorAll('.mus-disco').length === 2));
  await foto('5-dischi');
  await clic('[data-a="musSu"]'); await att(300);

  // riproduci da: regola "album" nella scheda Brani
  await pg.evaluate(() => { S.imp.musDaLib = 'album'; });
  await clic('[data-a="musFiltro"][data-v="brani"]'); await att(400);
  await pg.evaluate(() => { const r = [...document.querySelectorAll('.riga.mus')].find(x => /Brano 7-3/.test(x.textContent)); r.click(); }); await att(600);
  v('Brani con "riproduci dall\'album": parte l\'album del brano dal brano toccato', await pg.evaluate(() => S.musicaOra.ids.length === 5 && M.perId[S.musicaOra.ids[S.musicaOra.i]].titolo === 'Brano 7-3'), await pg.evaluate(() => [S.musicaOra.ids.length, S.musicaOra.i, M.perId[S.musicaOra.ids[S.musicaOra.i]].titolo, S.musicaOra.da]));
  await pg.evaluate(() => { S.imp.musDaLib = 'mostrato'; });
  v('scheda Brani: tasto Casuale fisso', await pg.evaluate(() => !!document.querySelector('.fab')));
  await clic('.fab'); await att(500);
  v('Casuale su tutti i brani', await pg.evaluate(() => S.musicaOra.casuale && S.musicaOra.ids.length === M.brani.length));

  // schede: nascondere e spostare
  await clic('#schede [data-v="altro"]'); await att(300);
  v('Altro: schede, ordinamento intelligente, riproduci da', await pg.evaluate(() => ['musSchede', 'musIntell', 'musDa'].every(a => document.querySelector('[data-a="' + a + '"]'))));
  await foto('6-altro');
  await clic('[data-a="musSchede"]'); await att(300);
  await clic('#foglio [data-a="musSchedaOn"][data-k="cartelle"]'); await att(200);
  await pg.evaluate(() => { const i = schedeM().findIndex(x => x.k === 'album'); document.querySelector('#foglio [data-a="musSchedaGiu"][data-i="' + i + '"]').click(); }); await att(200);
  await foto('7-schede');
  await pg.evaluate(() => chiudiFoglio()); await att(300);
  await clic('#schede [data-v="libreria"]'); await att(300);
  v('schede: Cartelle nascosta, Artisti prima di Album', await pg.evaluate(() => [...document.querySelectorAll('#chips-m .chip')].map(c => c.dataset.v).join() === 'artisti,album,brani,generi,playlist'));
  await pg.evaluate(() => { delete S.imp.musSchede; M.f = 'album'; render(); });

  // brani sciolti: copertina per brano e titolo letto
  await clic('.alb[data-v="sciolti"]'); await att(300);
  v('brani sciolti: copertina per brano (non dell\'album)', await pg.evaluate(() => document.querySelectorAll('.riga.mus .cop[data-alb^="b"]').length === 7));
  v('titolo "Artista – Titolo (Official Video)" letto', await pg.evaluate(() => JSON.stringify(analizzaTitolo('Artista X – Prima canzone (Official Video)', 'canale1')) === JSON.stringify({ artista: 'Artista X', titolo: 'Prima canzone' }) && nomeInutile('d8168b21ca918f0abfb1f33d684915fb')));
  await pg.evaluate(() => document.querySelectorAll('.riga.mus [data-a="musAltro"]')[0].click()); await att(300);
  v('menu del brano sciolto: Cambia copertina', await pg.evaluate(() => !!document.querySelector('#foglio [data-a="metaCopBrano"]')));
  await pg.evaluate(() => chiudiFoglio()); await att(300);
  await foto('8-sciolti');
  await clic('[data-a="musSu"]'); await att(300);

  // brano sciolto: si cerca il brano (non l'album "Brani senza album"), toccando un risultato si mettono titolo, artista, album e copertina
  await pg.route(/api\.deezer\.com\/search\/track/, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ data: [
    { title: 'Prima canzone', duration: 200, artist: { name: 'Artista X' }, album: { title: 'Album vero', cover_xl: 'https://finta.test/v.png', cover_medium: 'https://finta.test/v.png' } }] }) }));
  await pg.route(/itunes\.apple\.com/, r => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"results":[]}' }));
  await pg.route(/finta\.test/, r => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }));
  await pg.evaluate(() => { M.f = 'album'; M.pila = []; render(); });
  await clic('.alb[data-v="sciolti"]'); await att(300);
  await clic('.testa [data-a="musMenuEl"]'); await att(300);
  v('menu di "Brani senza album": cerca i brani, niente "Cambia copertina" dell\'album', await pg.evaluate(() => !!document.querySelector('#foglio [data-a="metaSciolti"]') && !document.querySelector('#foglio [data-a="metaCop"]')));
  await pg.evaluate(() => chiudiFoglio()); await att(300);
  await pg.evaluate(() => { const r = [...document.querySelectorAll('.riga.mus')].find(x => /Prima canzone/.test(x.textContent)); r.querySelector('[data-a="musAltro"]').click(); }); await att(300);
  await clic('#foglio [data-a="metaCopBrano"]'); await att(400);
  v('ricerca del brano: campo "Artista X Prima canzone", risultato con album e durata uguale', await pg.evaluate(() => document.querySelector('#mus-copt').value === 'Artista X Prima canzone') && await pg.evaluate(() => new Promise(ok => { let n = 0; const t = setInterval(() => { const b = document.querySelector('#mus-copie [data-a="metaTrovato"]'); if (b || ++n > 30) { clearInterval(t); ok(!!b && /Album vero/.test(b.textContent) && !!b.querySelector('b.ok')); } }, 100); })));
  await foto('9-trova-brano');
  await clic('#mus-copie [data-a="metaTrovato"]'); await att(1200);
  v('brano messo nel suo album "Album vero" con la copertina', await pg.evaluate(() => { const a = Object.values(M.album).find(a => a.nome === 'Album vero'); return !!a && a.virt && a.brani.length === 1 && a.brani[0].titolo === 'Prima canzone' && a.brani[0].artista === 'Artista X' && /finta/.test(a.brani[0].copB) && M.album.sciolti.brani.length === 6; }));
  await clic('[data-a="musSu"]').catch(() => {}); await att(300);
  await pg.evaluate(() => { M.pila = []; M.f = 'album'; render(); }); await att(300);
  v('"Album vero" nella griglia', await pg.evaluate(() => [...document.querySelectorAll('.mus-alb .alb b')].some(x => x.textContent === 'Album vero')));

  // tastiera: con il campo attivo, il cambio d'altezza della finestra (tastiera) non ridisegna
  await clic('#schede [data-v="cerca"]'); await att(400);
  await pg.focus('#campo-mus');
  const prima = await pg.evaluate(() => { window._campo = document.querySelector('#campo-mus'); return document.activeElement.id; });
  await pg.setViewportSize({ width: 390, height: 500 }); await att(600);
  await pg.setViewportSize({ width: 390, height: 844 }); await att(600);
  v('tastiera: il campo resta lo stesso e attivo', await pg.evaluate(() => document.querySelector('#campo-mus') === window._campo && document.activeElement === window._campo) && prima === 'campo-mus');
  await pg.type('#campo-mus', 'brano 3-'); await att(500);
  await pg.evaluate(() => ricostruisci()); await att(900);
  v('controllo dei dati mentre si scrive: campo attivo, risultati aggiornati', await pg.evaluate(() => document.activeElement === window._campo && document.querySelectorAll('#ris-m .riga.mus').length === 5));

  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
