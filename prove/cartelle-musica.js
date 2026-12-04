// Musica: scelta delle cartelle da cui prendere i brani (albero con caselle, sottocartelle che seguono il padre).
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/cartelle-musica.js [cartella-schermate]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => {
    localStorage.setItem('sintonia-avvio', '1');
    var l = [], id = 1;
    function metti(cart, album, art, n) { for (var t = 1; t <= n; t++) l.push({ id: id, titolo: album + ' ' + t, artista: art, album: album, albumId: 500 + l.length % 1000 + (album.length * 7), dur: 180, traccia: t, anno: 2020, cartella: cart, aggiunto: id++ }); }
    metti('Music/Artista A/Primo album/', 'Primo album', 'Artista A', 4);
    metti('Music/Artista A/Secondo album/', 'Secondo album', 'Artista A', 3);
    metti('Music/Artista B/', 'Dal vivo', 'Artista B', 2);
    metti('Download/', 'Scaricati', 'Artista C', 2);
    metti('Recordings/Call/', 'Chiamate', '', 5);
    l.forEach(function (x) { x.albumId = { 'Primo album': 1, 'Secondo album': 2, 'Dal vivo': 3, 'Scaricati': 4, 'Chiamate': 5 }[x.album]; });
    window._musicaFinta = l;
  });
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c) => { console.log((c ? 'OK   ' : 'NO   ') + n); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'cart-' + n + '.png') }) : null;
  const clic = s => pg.evaluate(s => document.querySelector(s).click(), s);
  const att = (ms = 300) => pg.waitForTimeout(ms);
  const nBrani = () => pg.evaluate(() => M.brani.length);
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await att(500);
  await pg.evaluate(() => { S.imp.sezione = 'musica'; salvaStato(); render(); });
  await att(600);
  v('all\'inizio prende tutto: 16 brani', await nBrani() === 16);
  await clic('[data-a="musFiltro"][data-v="cartelle"]'); await att();
  v('scheda Cartelle: voce "Cartelle della musica" = Tutte', await pg.evaluate(() => /Tutte/.test(document.querySelector('.cart-voce').textContent)));
  await clic('.cart-voce'); await att();
  v('albero: 3 cartelle principali', await pg.evaluate(() => document.querySelectorAll('.cart-r').length === 3));
  await foto('1-albero');
  // tolgo Recordings
  await clic('.cart-c[data-p="Recordings"]'); await att();
  v('Recordings tolta: 11 brani', await nBrani() === 11);
  v('casella di Recordings vuota e nome spento', await pg.evaluate(() => document.querySelector('.cart-c[data-p="Recordings"]').className === 'cart-c off' && document.querySelector('.cart-c[data-p="Recordings"]').closest('.cart-r').classList.contains('via')));
  // apro Music e Artista A, tolgo Secondo album
  await clic('.cart-ap[data-p="Music"]'); await att();
  await clic('.cart-ap[data-p="Music/Artista A"]'); await att();
  v('Music aperta con le sottocartelle', await pg.evaluate(() => !!document.querySelector('.cart-c[data-p="Music/Artista A/Secondo album"]')));
  await clic('.cart-c[data-p="Music/Artista A/Secondo album"]'); await att();
  v('Secondo album tolto: 8 brani', await nBrani() === 8);
  v('Music e Artista A a metà', await pg.evaluate(() => /parte/.test(document.querySelector('.cart-c[data-p="Music"]').className) && /parte/.test(document.querySelector('.cart-c[data-p="Music/Artista A"]').className)));
  await foto('2-a-meta');
  // tocco su Music a metà: diventa tutta inclusa
  await clic('.cart-c[data-p="Music"]'); await att();
  v('Music a metà → tutta inclusa: 11 brani', await nBrani() === 11 && await pg.evaluate(() => !S.imp.musCart['Music/Artista A/Secondo album'] && S.imp.musCart['Music/Artista A/Secondo album'] !== false));
  // Nessuna, poi solo Music
  await clic('[data-a="cartTutte"][data-v=""]'); await att();
  v('Nessuna: 0 brani', await nBrani() === 0);
  await clic('.cart-c[data-p="Music"]'); await att();
  v('solo Music: 9 brani', await nBrani() === 9);
  v('Music in, Download fuori', await pg.evaluate(() => cartInclusa('Music/Artista B') && !cartInclusa('Download')));
  await foto('3-solo-music');
  // torna alla libreria: album solo di Music, scheda Cartelle senza Download
  await clic('[data-a="musSu"]'); await att();
  v('scheda Cartelle: voce = Scelte, Download non elencata', await pg.evaluate(() => /Scelte/.test(document.querySelector('.cart-voce').textContent) && !document.querySelector('.riga[data-v="Download"]')));
  await clic('[data-a="musFiltro"][data-v="album"]'); await att();
  v('album: 3 (solo da Music)', await pg.evaluate(() => document.querySelectorAll('.mus-alb .alb').length === 3));
  // scelta conservata dopo un riavvio
  await pg.evaluate(() => salvaStato()); await att(400);
  await pg.reload(); await att(900);
  await pg.evaluate(() => { render(); }); await att(500);
  v('dopo il riavvio: ancora 9 brani', await pg.evaluate(() => M.brani && M.brani.length === 9));
  // tutte le cartelle tolte → stato vuoto con tasto
  await pg.evaluate(() => { cambiaCart('', false); rileggiScelte(); }); await att();
  v('nessuna cartella: messaggio e tasto Scegli le cartelle', await pg.evaluate(() => !!document.querySelector('.vuoto [data-a="cartPagina"]')));
  await foto('4-vuoto');
  await clic('.vuoto [data-a="cartPagina"]'); await att();
  await clic('[data-a="cartTutte"][data-v="1"]'); await att();
  v('Tutte: 16 brani e nessuna regola salvata', await nBrani() === 16 && await pg.evaluate(() => !S.imp.musCart));
  // menu ⋯ con la voce
  await clic('[data-a="musSu"]'); await att();
  await clic('[data-a="musMenu"]'); await att(400);
  v('menu Musica: voce Cartelle della musica', await pg.evaluate(() => !!document.querySelector('.foglio [data-a="cartPagina"], #foglio [data-a="cartPagina"]')));
  v('nessun errore', !err.length); if (err.length) console.log(err);
  await b.close(); process.exit(ok ? 0 : 1);
})();
