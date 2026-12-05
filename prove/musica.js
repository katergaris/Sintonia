// Sezione Musica con brani finti (Musica nel browser): permesso, album, artisti, cartelle, brani, ricerca, playlist,
// lettore con casuale e ripetizione, elenco in ascolto, passaggio da e verso podcast e radio.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/musica.js [cartella-schermate]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => { localStorage.setItem('sintonia-avvio', '1'); window._musicaPermesso = false; });
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c) => { console.log((c ? 'OK   ' : 'NO   ') + n); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'mus-' + n + '.png') }) : null;
  const clic = s => pg.evaluate(s => document.querySelector(s).click(), s);
  const att = (ms = 250) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  await pg.evaluate(() => { nascondiFoglio(); STRATI = []; var e = Object.values(S.ep).flat().find(e => e.url); ascolta(e.id); });
  await att(600);
  const ep = await pg.evaluate(() => S.corrente);

  await pg.tap('[data-a="sezioni"]'); await att(350);
  v('menu sezioni con Musica', await pg.evaluate(() => !!document.querySelector('[data-a="vaiSezione"][data-v="musica"]')));
  await foto('1-sezioni');
  await pg.tap('[data-a="vaiSezione"][data-v="musica"]'); await att(500);
  v('senza permesso: tasto Consenti', await pg.evaluate(() => !!document.querySelector('[data-a="musPermesso"]') && document.querySelector('.testa h1').textContent === 'Musica'));
  await foto('2-permesso');
  await pg.evaluate(() => { window._musicaConcedi = false; }); await clic('[data-a="musPermesso"]'); await att();
  v('rifiutato: compare Apri le impostazioni', await pg.evaluate(() => !!document.querySelector('[data-a="musImpostazioni"]')));
  await pg.evaluate(() => { window._musicaConcedi = true; }); await clic('[data-a="musPermesso"]'); await att(400);
  v('concesso: 4 album nella griglia', await pg.evaluate(() => document.querySelectorAll('.mus-alb .alb').length === 4));
  await foto('3-album');
  v('album "Raccolta" con artista', await pg.evaluate(() => [...document.querySelectorAll('.alb')].some(a => /Raccolta/.test(a.textContent) && /Gruppo C/.test(a.textContent))));

  await clic('.alb[data-v="101"]'); await att(300);
  v('album aperto: 5 brani numerati', await pg.evaluate(() => document.querySelectorAll('.riga.mus .mus-n').length === 5 && /Secondo album/.test(document.querySelector('.mus-testa').textContent)));
  await foto('4-album-aperto');
  await pg.evaluate(() => document.querySelectorAll('.riga.mus')[2].click()); await att(700);
  v('tocco sul 3° brano: suona da lì, podcast conservato', await pg.evaluate(ep => playing && S.musicaOra && S.musicaOra.i === 2 && S.musicaOra.ids.length === 5 && S.corrente === ep && !S.radioOra, ep));
  v('mini lettore con titolo e artista', await pg.evaluate(() => /Secondo album 3/.test(document.querySelector('#mini').textContent) && /Artista A/.test(document.querySelector('#mini').textContent)));
  v('riga in ascolto evidenziata', await pg.evaluate(() => document.querySelectorAll('.riga.mus.attuale').length === 1 && document.querySelectorAll('.riga.mus')[2].classList.contains('attuale')));
  await foto('5-in-ascolto');

  await clic('#mini .mini'); await att(400);
  v('lettore: 5 comandi, titolo, album', await pg.evaluate(() => document.querySelectorAll('#lettore .lt-ctrl button').length === 5 && /Secondo album 3/.test(document.querySelector('.lt-tit').textContent)));
  await foto('6-lettore');
  await clic('[data-a="musSucc"]'); await att(500);
  v('successivo: 4° brano', await pg.evaluate(() => S.musicaOra.i === 3 && /Secondo album 4/.test(document.querySelector('.lt-tit').textContent)));
  await clic('[data-a="musPrec"]'); await att(500);
  v('precedente: 3° brano', await pg.evaluate(() => S.musicaOra.i === 2));
  await clic('[data-a="musRipeti"]'); await att();
  v('ripeti tutto', await pg.evaluate(() => S.musicaOra.ripeti === 'tutti' && document.querySelector('[data-a="musRipeti"]').classList.contains('on')));
  await clic('[data-a="musRipeti"]'); await att();
  v('ripeti il brano (icona con 1)', await pg.evaluate(() => S.musicaOra.ripeti === 'uno'));
  await clic('[data-a="musRipeti"]'); await att();
  await clic('[data-a="musCasuale"]'); await att();
  v('casuale acceso', await pg.evaluate(() => S.musicaOra.casuale && document.querySelector('[data-a="musCasuale"]').classList.contains('on')));
  await clic('[data-a="musCasuale"]'); await att();
  // fine del brano: passa al successivo da solo
  await pg.evaluate(() => Lettore.vai(M.dur - 0.4)); await att(1500);
  v('a fine brano parte il successivo', await pg.evaluate(() => S.musicaOra.i === 3 && playing));
  await clic('[data-a="musInAscolto"]'); await att(400);
  v('elenco in ascolto: 5 voci, quella attuale segnata', await pg.evaluate(() => document.querySelectorAll('.mus-elenco button').length === 5 && document.querySelector('.mus-elenco .ora').dataset.i === '3'));
  await foto('7-elenco');
  await pg.evaluate(() => document.querySelector('.mus-elenco [data-i="0"]').click()); await att(500);
  v('tocco nell\'elenco: 1° brano', await pg.evaluate(() => S.musicaOra.i === 0));
  await clic('[data-a="musPlOra"]'); await att(400);
  await clic('[data-a="musNuovaPl"]'); await att(400);
  await pg.fill('#campo-t', 'Preferiti A'); await clic('[data-a="testoOk"]'); await att(400);
  v('playlist creata dal lettore con il brano in ascolto', await pg.evaluate(() => { var p = Object.values(S.playlist)[0]; return p && p.nome === 'Preferiti A' && p.k.length === 1; }));
  await clic('[data-a="chiudiLettore"]'); await att(400);

  await clic('[data-a="musSu"]'); await att(300);
  await clic('[data-a="musFiltro"][data-v="artisti"]'); await att(300);
  v('artisti: 3', await pg.evaluate(() => document.querySelectorAll('#vista .riga[data-t="artista"]').length === 3));
  await foto('8-artisti');
  await clic('.riga[data-t="artista"][data-v="artista a"]'); await att(300);
  v('artista A: 10 brani con album', await pg.evaluate(() => document.querySelectorAll('.riga.mus').length === 10));
  await pg.evaluate(() => document.querySelectorAll('.riga.mus [data-a="musAltro"]')[2].click()); await att(400);
  v('menu del brano: Riproduci dopo, playlist, album', await pg.evaluate(() => !!document.querySelector('#foglio [data-a="musDopo"]') && !!document.querySelector('#foglio [data-a="musInPl"]') && !!document.querySelector('#foglio [data-a="musApri"][data-t="album"]')));
  await foto('9-menu-brano');
  await clic('#foglio [data-a="musDopo"]'); await att(400);
  v('riproduci dopo: inserito dopo quello in ascolto', await pg.evaluate(() => S.musicaOra.ids.length === 6 && S.musicaOra.ids[S.musicaOra.i + 1] === 'm3'));
  await pg.evaluate(() => document.querySelectorAll('.riga.mus [data-a="musAltro"]')[7].click()); await att(400);
  await clic('#foglio [data-a="musInPl"]'); await att(400);
  await clic('#foglio [data-a="musInPlV"]'); await att(400);
  v('aggiunto alla playlist esistente', await pg.evaluate(() => Object.values(S.playlist)[0].k.length === 2));

  while (await pg.evaluate(() => M.pila.length)) { await clic('[data-a="musSu"]'); await att(200); } // nelle pagine interne le schede non ci sono
  await clic('[data-a="musFiltro"][data-v="brani"]'); await att(300);
  v('brani: 20 e tasti Riproduci/Casuale', await pg.evaluate(() => document.querySelectorAll('.riga.mus').length === 20 && document.querySelectorAll('.mus-tasti button').length === 2));
  await clic('.mus-tasti [data-casuale]'); await att(500);
  v('casuale su tutti i brani', await pg.evaluate(() => S.musicaOra.casuale && S.musicaOra.ids.length === 20));
  await clic('[data-a="musFiltro"][data-v="cartelle"]'); await att(300);
  v('cartelle: 3', await pg.evaluate(() => document.querySelectorAll('.riga[data-t="cartella"]').length === 3));
  await foto('10-cartelle');
  await clic('[data-a="musFiltro"][data-v="playlist"]'); await att(300);
  await clic('.riga[data-t="playlist"]'); await att(300);
  v('playlist aperta: 2 brani', await pg.evaluate(() => document.querySelectorAll('.riga.mus').length === 2));
  await foto('11-playlist');
  await pg.evaluate(() => document.querySelectorAll('.riga.mus [data-a="musAltro"]')[0].click()); await att(400);
  await clic('#foglio [data-a="musTogliPl"]'); await att(400);
  v('tolto dalla playlist', await pg.evaluate(() => Object.values(S.playlist)[0].k.length === 1 && document.querySelectorAll('.riga.mus').length === 1));
  await pg.evaluate(() => window._indietro()); await att(300);
  v('indietro: elenco delle playlist', await pg.evaluate(() => !M.pila.length && M.f === 'playlist'));

  await clic('.testa [data-a="musFiltro"][data-v="cerca"]'); await att(300);
  await pg.fill('#campo-mus', 'dal vivo'); await att(500);
  v('ricerca "dal vivo": 5 brani', await pg.evaluate(() => document.querySelectorAll('#ris-m .riga.mus').length === 5));
  await foto('12-cerca');

  // copia completa con le playlist, stato salvato
  v('playlist e brano in ascolto nello stato salvato', await pg.evaluate(() => DB.leggi('stato').then(s => !!(s.playlist && Object.keys(s.playlist).length && s.musicaOra && s.musicaOra.ids.length))));
  // radio poi podcast: la musica si ferma e il mini lettore cambia
  await pg.evaluate(() => suonaRadio({ id: 'rprova', titolo: 'Onda Uno', url: 'http://127.0.0.1:8765/prove/dati/a1.wav' })); await att(500);
  v('radio: musica lasciata', await pg.evaluate(() => !S.musicaOra && S.radioOra === 'rprova'));
  await pg.evaluate(() => { var l = M.album['100'].brani; suonaMusica(l, 0); }); await att(500);
  v('musica dopo la radio: radio lasciata', await pg.evaluate(() => S.musicaOra && !S.radioOra && playing));
  await pg.evaluate(ep => ascolta(ep), ep); await att(500);
  v('podcast dopo la musica: musica lasciata', await pg.evaluate(ep => !S.musicaOra && S.corrente === ep, ep));
  // tema scuro e inglese
  await pg.evaluate(() => { var l = M.album['102'].brani; suonaMusica(l, 1); document.documentElement.dataset.tema = 'scuro'; M.f = 'album'; M.pila = []; render(); }); await att(500);
  await foto('13-scuro');
  await clic('#mini .mini'); await att(400); await foto('14-lettore-scuro');
  v('nessun errore di pagina', !err.length); if (err.length) console.log(err.join('\n'));
  await b.close();
  console.log(ok ? 'TUTTO OK' : 'CI SONO ERRORI'); process.exit(ok ? 0 : 1);
})();
