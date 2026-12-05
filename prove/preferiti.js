// Musica: scheda Preferiti (griglia personale come quella dei podcast), prima pagina solo se ci sono preferiti.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/preferiti.js [cartella-schermate]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'pref-' + n + '.png') }) : null;
  const clic = s => pg.evaluate(s => document.querySelector(s).click(), s);
  const att = (ms = 300) => pg.waitForTimeout(ms);
  const schede = () => pg.evaluate(() => [...document.querySelectorAll('#chips-m .chip')].map(c => c.dataset.v).join());
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(700);
  await pg.evaluate(() => { S.imp.sezione = 'musica'; salvaStato(); vaiScheda('libreria'); });
  await pg.waitForSelector('.mus-alb .alb');
  v('senza preferiti: niente scheda Preferiti, si parte da Album', await schede() === 'album,artisti,brani,generi,playlist,cartelle' && await pg.evaluate(() => M.f === 'album'));

  // aggiungere dal menu ⋯ di un album, di un artista e di una playlist
  await pg.evaluate(() => document.querySelector('.alb[data-v="101"] [data-a="musMenuEl"]').click()); await att();
  await clic('#foglio [data-a="musPref"]'); await att(500);
  v('album aggiunto: compare la scheda Preferiti', (await schede()).startsWith('preferiti,album') && await pg.evaluate(() => S.ordineM.length === 1));
  await pg.evaluate(() => document.querySelector('.alb[data-v="101"] [data-a="musMenuEl"]').click()); await att();
  v('nel menu ora c\'è "Togli dai Preferiti"', await pg.evaluate(() => /Togli dai Preferiti/.test(document.querySelector('#foglio').textContent)));
  await pg.evaluate(() => chiudiFoglio()); await att();
  await clic('[data-a="musFiltro"][data-v="artisti"]'); await att();
  await pg.evaluate(() => document.querySelector('.riga[data-t="artista"] [data-a="musMenuEl"]').click()); await att();
  await clic('#foglio [data-a="musPref"]'); await att(400);
  await pg.evaluate(() => { aggiungiPref('genere', Object.keys(M.generi)[0]); aggiungiPref('album', '100'); aggiungiPref('album', '102'); });
  await clic('[data-a="musFiltro"][data-v="preferiti"]'); await att(400);
  v('griglia dei Preferiti: 5 elementi', await pg.evaluate(() => document.querySelectorAll('#griglia .cel[data-a="musPrefApri"]').length === 5));
  v('artista con il nome sopra la copertina', await pg.evaluate(() => !!document.querySelector('#griglia .pref-artista .pref-n')));
  // dimensioni e cartella, come nei podcast
  await pg.evaluate(() => { S.ordineM[0].dim = '2'; S.ordineM[1].dim = '21'; const ids = S.ordineM.slice(3).map(o => o.id); creaCartella('Serata', ids); render(); }); await att(400);
  v('2×2, 2×1 e cartella nella griglia', await pg.evaluate(() => !!document.querySelector('#griglia .pod2') && !!document.querySelector('#griglia .pod21') && !!document.querySelector('#griglia .cart, #griglia .cart.p')));
  await foto('1-griglia');
  // pressione lunga: barra con le azioni dei preferiti (niente "Ascoltati")
  await pg.evaluate(() => { entraSel('libreria', false); V.sel.ids['p:' + S.ordineM.find(o => o.t === 'p').id] = 1; aggiornaSel(); }); await att(300);
  v('selezione: Dimensione, Sposta in, Elimina, niente Ascoltati', await pg.evaluate(() => { const t = document.querySelector('#azsel').textContent; return /Dimensione/.test(t) && /Sposta in/.test(t) && /Elimina/.test(t) && !/Ascoltati/.test(t); }));
  await foto('2-selezione');
  await pg.evaluate(() => fineSel()); await att(300);
  // tocco: apre l'album
  await pg.evaluate(() => document.querySelector('#griglia .cel[data-a="musPrefApri"]').click()); await att(400);
  v('tocco su un preferito: si apre la sua pagina', await pg.evaluate(() => !!sottoM() && sottoM().t === 'album'));
  await clic('[data-a="musSu"]'); await att(300);
  // dentro la cartella
  await pg.evaluate(() => AZ.apriCart({ dataset: { id: S.ordineM.find(o => o.t === 'c').id } })); await att(500);
  v('cartella aperta con i preferiti', await pg.evaluate(() => document.querySelectorAll('#cartella .pann .cel[data-a="musPrefApri"]').length === 2 && /preferiti/.test(document.querySelector('#cartella .sotto').textContent)));
  await foto('3-cartella');
  await pg.evaluate(() => document.querySelector('#cartella .pann .cel[data-a="musPrefApri"]').click()); await att(600);
  v('tocco nella cartella: si chiude e apre il preferito', await pg.evaluate(() => !V.cartella && !!sottoM()));
  await clic('[data-a="musSu"]'); await att(300);

  // riapertura dell'app: si parte dai Preferiti
  await pg.waitForTimeout(800);
  await pg.reload(); await att(700);
  await pg.waitForSelector('#griglia .cel', { timeout: 8000 }).catch(() => {});
  v('riaperta con preferiti: prima pagina Preferiti', await pg.evaluate(() => M.f === 'preferiti' && document.querySelectorAll('#griglia .cel[data-a="musPrefApri"], #griglia .cart').length >= 4));
  // togliere tutto: la scheda sparisce e si torna ad Album
  await pg.evaluate(() => { Object.keys(S.prefM).forEach(togliPref); S.ordineM.filter(o => o.t === 'c').forEach(o => eliminaCartella(o.id)); render(); }); await att(400);
  v('senza più preferiti: scheda sparita, si mostra Album', await pg.evaluate(() => M.f === 'album') && !(await schede()).includes('preferiti'));
  // le cartelle dei podcast non sono toccate
  await pg.evaluate(() => { S.imp.sezione = 'podcast'; vaiScheda('libreria'); }); await att(300);
  v('podcast: griglia dei podcast intatta', await pg.evaluate(() => ordineCorr() === S.ordine));

  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
