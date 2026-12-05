// Sezioni separate: barra in basso e Altro diversi per Podcast, Radio e Musica; pressione lunga su Libreria = cambio
// di sezione; nella Musica l'elenco ritrova il punto dopo aver aperto un album; posizione della puntata ripresa da
// quella salvata dal servizio di riproduzione (app chiusa o uccisa dal sistema).
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/sezioni.js [cartella-schermate]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => {
    localStorage.setItem('sintonia-avvio', '1');
    // libreria musicale "vera": 60 album, nomi lunghi, artisti vari, brani senza album
    const l = []; let id = 1;
    for (let a = 0; a < 60; a++) {
      const nome = a % 7 === 0 ? 'Un titolo di album molto lungo che non entra nella casella numero ' + a : 'Album ' + String(a).padStart(2, '0');
      const art = a % 5 === 0 ? 'Orchestra sinfonica con un nome lunghissimo ' + a : 'Artista ' + (a % 9);
      for (let t = 1; t <= 6; t++) l.push({ id, titolo: (t === 2 ? 'Brano dal titolo davvero lunghissimo che va tagliato bene ' : 'Brano ') + t, artista: t === 3 && a % 4 === 0 ? 'Ospite ' + t : art, album: nome, albumId: 1000 + a, dur: 180 + t, traccia: t, anno: 1990 + a % 30, cartella: 'Music/' + art + '/' + nome + '/', aggiunto: id++ });
    }
    for (let t = 0; t < 8; t++) l.push({ id: id++, titolo: 'Registrazione ' + t, artista: '<unknown>', album: '', albumId: 0, dur: 30, traccia: 0, anno: 0, cartella: 'Recordings/' });
    window._musicaFinta = l;
  });
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c) => { console.log((c ? 'OK   ' : 'NO   ') + n); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'sez-' + n + '.png') }) : null;
  const clic = s => pg.evaluate(s => document.querySelector(s).click(), s);
  const att = (ms = 250) => pg.waitForTimeout(ms);
  const schede = () => pg.evaluate(() => [...document.querySelectorAll('#schede button')].map(b => b.dataset.v).join(','));
  const testi = () => pg.evaluate(() => document.querySelector('#vista').textContent);
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  await pg.evaluate(() => { nascondiFoglio(); STRATI = []; });

  // --- cartelle dei podcast: titolo basso, copertine dentro il riquadro (stili della Musica che si sovrapponevano)
  await pg.evaluate(() => { const p = Object.keys(S.podcast); creaCartella('Uno', p.slice(0, 4)); creaCartella('Due', p.slice(4, 9)); S.ordine.forEach(o => { if (o.t === 'c') o.dim = S.cartelle[o.id].nome === 'Uno' ? 'grande' : 'larga'; }); S.imp.colonne = 4; render(); });
  await att(300);
  v('cartelle dei podcast: titolo alto meno di 30 px e copertine dentro', await pg.evaluate(() => [...document.querySelectorAll('#griglia .cart')].every(c => { const t = c.querySelector('.cart-t').getBoundingClientRect(), r = c.getBoundingClientRect(); return t.height < 30 && [...c.querySelectorAll('.in > *')].every(x => x.getBoundingClientRect().bottom <= r.bottom + 1); })));
  await pg.evaluate(() => { S.imp.colonne = 3; render(); });
  // --- podcast
  v('podcast: 5 schede', await schede() === 'libreria,novita,coda,download,altro');
  await clic('[data-a="scheda"][data-v="altro"]'); await att();
  let t = await testi();
  v('Altro dei podcast: download, notifiche, lettore', /Regole|Download/.test(t) && /Notifiche/.test(t) && /Togli i silenzi/.test(t) && !/Cartelle della musica/.test(t));
  await foto('1-altro-podcast');

  // --- pressione lunga su Libreria
  const box = await pg.evaluate(() => { const r = document.querySelector('#schede [data-v="libreria"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
  await att(650);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await att(400);
  v('pressione lunga su Libreria: menu delle sezioni', await pg.evaluate(() => foglioAperto && !!document.querySelector('[data-a="vaiSezione"][data-v="musica"]')));
  v('…senza aprire la Libreria col tocco', await pg.evaluate(() => V.scheda === 'altro'));
  await foto('2-sezioni');
  await pg.tap('[data-a="vaiSezione"][data-v="musica"]'); await att(600);

  // --- musica
  v('musica: schede Libreria, Cerca, Altro', await schede() === 'libreria,cerca,altro');
  v('musica: icona della sezione sulla Libreria', await pg.evaluate(() => document.querySelector('#schede [data-v="libreria"]').innerHTML.indexOf('M9 18V5') >= 0));
  await pg.waitForSelector('.mus-alb .alb');
  v('60 album + Senza album', await pg.evaluate(() => document.querySelectorAll('.mus-alb .alb').length === 61));
  await foto('3-album');
  await pg.evaluate(() => { vista.scrollTop = 2600; }); await att(200);
  const prima = await pg.evaluate(() => vista.scrollTop);
  const albV = await pg.evaluate(() => { const r = vista.getBoundingClientRect(); const a = [...document.querySelectorAll('.mus-alb .alb')].find(x => x.getBoundingClientRect().top > r.top + 60); a.click(); return a.dataset.v; });
  await att(400);
  v('album aperto in cima', await pg.evaluate(v => sottoM() && sottoM().v === v && vista.scrollTop === 0, albV));
  await foto('4-album-aperto');
  await clic('[data-a="musSu"]'); await att(400);
  const dopo = await pg.evaluate(() => vista.scrollTop);
  v('indietro: la griglia ritrova il punto (' + prima + ' → ' + dopo + ')', Math.abs(dopo - prima) < 4);
  // tasto indietro di Android
  await pg.evaluate(() => { vista.scrollTop = 1800; }); await att(100);
  await pg.evaluate(() => document.querySelectorAll('.mus-alb .alb')[30].click()); await att(300);
  await pg.evaluate(() => musicaIndietro()); await att(300);
  v('tasto indietro: stesso punto', Math.abs(await pg.evaluate(() => vista.scrollTop) - 1800) < 4);
  // scheda Brani lunga: "Altri" caricati e punto ritrovato
  await clic('[data-a="musFiltro"][data-v="brani"]'); await att(300);
  v('scheda Brani: elenco intero (368) per lo scorrimento veloce', await pg.evaluate(() => document.querySelectorAll('.riga.mus').length === M.brani.length && !document.querySelector('[data-a="musAltri"]')));
  await pg.evaluate(() => { vista.scrollTop = 9000; }); await att(100);
  const pb = await pg.evaluate(() => vista.scrollTop);
  await pg.evaluate(() => { const r = [...document.querySelectorAll('.riga.mus')][200]; r.querySelector('[data-a="musAltro"]').click(); });
  await att(300);
  await clic('[data-a="musApri"][data-t="album"]'); await att(400);
  await clic('[data-a="musSu"]'); await att(300);
  v('brani: dopo "Vai all\'album" e indietro, stesso punto e stessi brani caricati', await pg.evaluate(pb => Math.abs(vista.scrollTop - pb) < 4, pb));
  // cambio di scheda e ritorno
  await clic('[data-a="musFiltro"][data-v="album"]'); await att(300);
  v('Album ritrova il suo punto', Math.abs(await pg.evaluate(() => vista.scrollTop) - 1800) < 4);
  await clic('[data-a="scheda"][data-v="altro"]'); await att(300);
  t = await testi();
  v('Altro della musica: cartelle, dati e copertine; niente podcast', /Cartelle della musica/.test(t) && /Correggi dati e copertine/.test(t) && /Da controllare/.test(t) && !/Notifiche/.test(t) && !/Togli i silenzi/.test(t) && !/OPML/.test(t));
  v('Altro della musica: Aspetto e Sintonia restano', /Tema/.test(t) && /Versione/.test(t));
  await foto('5-altro-musica');
  await clic('[data-a="scheda"][data-v="libreria"]'); await att(300);
  v('Libreria: stesso punto della griglia', Math.abs(await pg.evaluate(() => vista.scrollTop) - 1800) < 4);
  await clic('[data-a="scheda"][data-v="cerca"]'); await att(300);
  v('scheda Cerca: campo di ricerca della musica', await pg.evaluate(() => !!document.querySelector('#campo-mus') && document.querySelector('#schede [data-v="cerca"]').classList.contains('on')));
  await pg.fill('#campo-mus', 'lunghissimo'); await att(500);
  v('ricerca: brani trovati', await pg.evaluate(() => document.querySelectorAll('#ris-m .riga.mus').length > 10));
  await foto('6-cerca');
  await clic('[data-a="scheda"][data-v="libreria"]'); await att(300);
  v('Libreria dalla ricerca: si torna agli album', await pg.evaluate(() => M.f === 'album' && document.querySelector('#schede [data-v="libreria"]').classList.contains('on')));
  // Cartelle della musica da Altro
  await clic('[data-a="scheda"][data-v="altro"]'); await att(300);
  await clic('[data-a="cartPagina"]'); await att(400);
  v('Cartelle della musica aperte da Altro', await pg.evaluate(() => V.scheda === 'libreria' && sottoM() && sottoM().t === 'scegliCart'));

  // --- radio
  await pg.evaluate(() => { S.imp.sezione = 'radio'; vaiScheda('libreria'); }); await att(400);
  v('radio: schede Libreria, Cerca, Altro', await schede() === 'libreria,cerca,altro');
  await clic('[data-a="scheda"][data-v="altro"]'); await att(300);
  t = await testi();
  v('Altro della radio: aggiungi da indirizzo; niente podcast né musica', /Aggiungi da indirizzo/.test(t) && !/Notifiche/.test(t) && !/Cartelle della musica/.test(t));
  await foto('7-altro-radio');
  await clic('[data-a="scheda"][data-v="cerca"]'); await att(300);
  v('radio: Cerca apre la ricerca delle radio', await pg.evaluate(() => VR.f === 'cerca' && V.scheda === 'libreria'));

  // --- posizione della puntata salvata dal servizio
  await pg.evaluate(() => { S.imp.sezione = 'podcast'; vaiScheda('libreria'); });
  const eid = await pg.evaluate(() => { const e = Object.values(S.ep).flat().find(e => e.url); e.pos = 120; e.posT = Date.now() - 600000; S.corrente = e.id; return e.id; });
  await pg.evaluate(eid => { window._posNative = [{ id: eid, pos: 1834.5, t: Date.now() - 5000, dur: 3600 }]; posizioniNative(); }, eid);
  await att(300);
  v('posizione del servizio più recente: 30:34 al posto di 2:00', await pg.evaluate(eid => Math.abs(puntata(eid).pos - 1834.5) < 0.01 && window._posLette && window._posLette[eid], eid));
  await pg.evaluate(eid => { const e = puntata(eid); e.pos = 50; e.posT = Date.now(); window._posNative = [{ id: eid, pos: 999, t: Date.now() - 60000, dur: 3600 }]; posizioniNative(); }, eid);
  await att(200);
  v('posizione del servizio più vecchia di quella dell\'app: ignorata', await pg.evaluate(eid => puntata(eid).pos === 50, eid));
  await pg.evaluate(eid => { const e = puntata(eid); e.ascoltata = true; e.pos = 0; window._posNative = [{ id: eid, pos: 999, t: Date.now(), dur: 3600 }]; posizioniNative(); }, eid);
  await att(200);
  v('puntata già ascoltata: posizione non rimessa', await pg.evaluate(eid => puntata(eid).pos === 0, eid));
  // salvata davvero in IndexedDB
  await pg.evaluate(eid => { const e = puntata(eid); e.ascoltata = false; window._posNative = [{ id: eid, pos: 777, t: Date.now() + 1000, dur: 3600 }]; return posizioniNative(); }, eid);
  await att(300);
  v('posizione scritta subito nell\'archivio', await pg.evaluate(eid => DB.leggi('ep:' + puntata(eid).pid).then(l => l.find(x => x.id === eid).pos === 777), eid));

  // --- puntata dopo una canzone: il tasto play della puntata che era in ascolto deve far partire la puntata
  await pg.evaluate(() => { const e = Object.values(S.ep).flat().filter(e => e.url)[2]; e.ascoltata = false; ascolta(e.id); window._ep = e.id; });
  await att(800);
  await pg.evaluate(() => { suonaMusica(M.brani.slice(0, 5), 0); }); await att(800);
  v('canzone in ascolto, icona della puntata su play', await pg.evaluate(() => !!S.musicaOra && !suonaEp(_ep)));
  await pg.evaluate(() => { apri({ tipo: 'podcast', id: puntata(_ep).pid }); }); await att(500);
  await pg.evaluate(() => document.querySelector('[data-a="playEp"][data-id="' + _ep + '"]').click()); await att(900);
  v('tocco su play della puntata: parte la puntata, non si ferma la canzone', await pg.evaluate(() => !S.musicaOra && S.corrente === _ep && playing && suonaEp(_ep)));
  v('nessun errore di pagina', !err.length);
  if (err.length) console.log(err.join('\n'));
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close();
  process.exit(ok ? 0 : 1);
})();
