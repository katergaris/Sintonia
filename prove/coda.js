// Musica, fase C (modello Auxio): casuale con l'ordine vero, coda con trascinamento e scorrimento per togliere,
// tasto della mini barra, opzioni audio mandate alla parte nativa.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/coda.js [cartella-schermate]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'coda-' + n + '.png') }) : null;
  const clic = s => pg.evaluate(s => document.querySelector(s).click(), s);
  const att = (ms = 300) => pg.waitForTimeout(ms);
  const cdp = await ctx.newCDPSession(pg);
  const tocco = async (pts, ms = 40) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] }); for (const p of pts.slice(1)) { await att(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); } await att(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  // ordine nella parte nativa (finta) = ordine della coda nell'app
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(700);
  await pg.evaluate(() => { S.imp.sezione = 'musica'; vaiScheda('libreria'); });
  await pg.waitForSelector('.mus-alb .alb');
  v('opzioni mandate all\'avvio (riavvolgi acceso, normalizzazione spenta)', await pg.evaluate(() => window._musOpz && window._musOpz.riavvolgi === true && window._musOpz.rg === 'no'));

  // tutti i brani in casuale: l'elenco è rimescolato dall'app, il nativo non mescola
  await clic('[data-a="musFiltro"][data-v="brani"]'); await att();
  await clic('.fab'); await att(600);
  v('casuale: elenco rimescolato, brano 0 in testa, nativo senza casuale', await pg.evaluate(() => { const mo = S.musicaOra; return mo.casuale && mo.i === 0 && mo.ids.length === 20 && mo.orig.length === 20 && mo.ids.join() !== mo.orig.join() && window._musCaricata.casuale === false && window._musCaricata.elenco.map(x => x.id).join() === mo.ids.join(); }));
  const prima = await pg.evaluate(() => S.musicaOra.ids[0]);
  await clic('#mini .mini .t'); await att(500);
  await clic('[data-a="musCasuale"]'); await att(500);
  v('casuale spento: ordine di partenza dal brano in ascolto, senza interruzione', await pg.evaluate(p => { const mo = S.musicaOra; return !mo.casuale && mo.ids[mo.i] === p && mo.ids.join() === braniOrdinati().map(b => b.id).join(); }, prima));
  v('…e la parte nativa ha lo stesso ordine', await pg.evaluate(() => Lettore.stato().then(st => st.indice === S.musicaOra.i)));
  await clic('[data-a="musCasuale"]'); await att(400);
  v('casuale riacceso: brano in ascolto in testa', await pg.evaluate(p => S.musicaOra.casuale && S.musicaOra.ids[0] === p && S.musicaOra.i === 0, prima));
  await clic('[data-a="musCasuale"]'); await att(400);

  // coda (si parte dal 3° brano, in ordine: il casuale qui sopra può mettere il brano in ascolto ovunque)
  await pg.evaluate(() => { suonaMusica(braniOrdinati(), 2, { casuale: false }); }); await att(500);
  await clic('[data-a="musInAscolto"]'); await att(500);
  v('coda: 20 righe, quella in ascolto evidenziata, le precedenti sbiadite', await pg.evaluate(() => document.querySelectorAll('#coda-m .cq').length === 20 && document.querySelectorAll('#coda-m .cq.ora').length === 1 && document.querySelectorAll('#coda-m .cq.prima').length === S.musicaOra.i));
  await foto('1-coda');
  const mo0 = await pg.evaluate(() => ({ i: S.musicaOra.i, ids: S.musicaOra.ids.slice() }));
  // trascinare la riga i+2 due posti più su (subito dopo quella in ascolto)
  const r = await pg.evaluate(i => { const m = document.querySelector('#coda-m .cq[data-i="' + (i + 3) + '"] [data-man]'); m.scrollIntoView({ block: 'center' }); const b = m.getBoundingClientRect(), h = m.closest('.cq').offsetHeight; return { x: b.x + b.width / 2, y: b.y + b.height / 2, h }; }, mo0.i);
  await att(200);
  await tocco([{ x: r.x, y: r.y }, { x: r.x, y: r.y - r.h * 0.6 }, { x: r.x, y: r.y - r.h * 1.4 }, { x: r.x, y: r.y - r.h * 2 }], 60);
  await att(400);
  v('trascinando la maniglia: il brano sale subito dopo quello in ascolto', await pg.evaluate(m => S.musicaOra.ids[m.i + 1] === m.ids[m.i + 3] && S.musicaOra.ids[m.i] === m.ids[m.i], mo0), await pg.evaluate(() => S.musicaOra.ids.slice(0, 6)));
  v('…anche nella parte nativa', await pg.evaluate(() => Lettore.stato().then(st => st.indice === S.musicaOra.i)));
  // scorrere di lato per togliere
  const rr = await pg.evaluate(i => { const el = document.querySelector('#coda-m .cq[data-i="' + (i + 1) + '"] .t'); const b = el.getBoundingClientRect(); return { x: b.x + 40, y: b.y + b.height / 2, id: S.musicaOra.ids[i + 1] }; }, mo0.i);
  await tocco([{ x: rr.x, y: rr.y }, { x: rr.x + 30, y: rr.y }, { x: rr.x + 90, y: rr.y }, { x: rr.x + 160, y: rr.y }], 50);
  await att(400);
  v('scorrendo di lato: brano tolto dalla coda', await pg.evaluate(id => S.musicaOra.ids.indexOf(id) < 0 && S.musicaOra.ids.length === 19 && document.querySelectorAll('#coda-m .cq').length === 19, rr.id));
  await foto('2-tolto');
  await pg.evaluate(() => AZ.azioneToast()); await att(400);
  v('Annulla: il brano torna al suo posto', await pg.evaluate(id => S.musicaOra.ids.indexOf(id) === S.musicaOra.i + 1 && S.musicaOra.ids.length === 20, rr.id));
  // il brano in ascolto non si toglie
  const cur = await pg.evaluate(() => { const el = document.querySelector('#coda-m .cq.ora .t'); el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.x + 40, y: b.y + b.height / 2 }; });
  await att(200);
  await tocco([{ x: cur.x, y: cur.y }, { x: cur.x + 60, y: cur.y }, { x: cur.x + 170, y: cur.y }], 50); await att(300);
  v('il brano in ascolto non si toglie', await pg.evaluate(() => S.musicaOra.ids.length === 20));
  // tocco su una riga: suona da lì
  await pg.evaluate(() => { M.codaTocco = 0; document.querySelector('#coda-m .cq[data-i="5"] .t').click(); }); await att(500);
  v('tocco su una riga della coda: parte quel brano', await pg.evaluate(() => S.musicaOra.i === 5 && !foglioAperto));
  await pg.evaluate(() => chiudiStrato('lettore')); await att(400);

  // mini barra: tasto successivo (predefinito) e ripetizione
  v('mini barra: tasto Successivo', await pg.evaluate(() => !!document.querySelector('#mini .mini-az[data-a="musSucc"]')));
  await clic('#mini .mini-az'); await att(400);
  v('…porta al brano dopo', await pg.evaluate(() => S.musicaOra.i === 6));
  await pg.evaluate(() => { S.imp.musMiniAz = 'ripeti'; renderMini(); });
  await clic('#mini .mini-az'); await att(300);
  v('tasto Ripeti nella mini barra', await pg.evaluate(() => S.musicaOra.ripeti === 'tutti' && document.querySelector('#mini .mini-az').classList.contains('on')));

  // opzioni in Altro
  await clic('#schede [data-v="altro"]'); await att(400);
  v('Altro: riproduzione della musica', await pg.evaluate(() => ['musRicordaCas', 'musRiavvolgi', 'musPausaRip', 'musCuffie'].every(k => document.querySelector('[data-a="musOpz"][data-k="' + k + '"]')) && !!document.querySelector('[data-a="musRgScelta"]')));
  await foto('3-altro');
  await clic('[data-a="musOpz"][data-k="musRiavvolgi"]'); await att(300);
  await clic('[data-a="musOpz"][data-k="musCuffie"]'); await att(300);
  await clic('[data-a="musRgScelta"]'); await att(300);
  await clic('#foglio [data-a="musRgV"][data-v="dinamico"]'); await att(400);
  v('opzioni mandate: riavvolgi spento, cuffie accese, normalizzazione per brano (non è un album)', await pg.evaluate(() => window._musOpz.riavvolgi === false && window._musOpz.cuffie === true && window._musOpz.rg === 'brano'));
  // album intero: normalizzazione per album
  await clic('#schede [data-v="libreria"]'); await att(300);
  await clic('[data-a="musFiltro"][data-v="album"]'); await att(300);
  await clic('.alb[data-v="101"]'); await att(300);
  await clic('.mus-tasti .btn:not(.l)'); await att(500);
  v('album dall\'inizio: normalizzazione per album', await pg.evaluate(() => S.musicaOra.album && window._musOpz.rg === 'album'));
  v('ricorda il casuale spento per ordine: album in ordine', await pg.evaluate(() => !S.musicaOra.casuale && S.musicaOra.ids.join() === M.album['101'].brani.map(b => b.id).join()));

  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
