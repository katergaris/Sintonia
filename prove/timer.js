// Timer: fine capitolo, scuoti per prolungare (evento simulato), opzione in Altro; puntata interrotta in cima alla coda.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/timer.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'tim-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  const ids = await pg.evaluate(() => { nascondiFoglio(); STRATI = []; foglioAperto = false; const p = Object.values(S.podcast)[0]; return S.ep[p.id].slice(0, 3).map(e => e.id); });
  // ---- puntata interrotta
  await pg.evaluate(ids => { Lettore.carica = () => Promise.resolve(); S.coda = [ids[2]]; ascolta(ids[0]); const e = puntata(ids[0]); e.pos = 120; e.dur = 1800; }, ids); await att(200);
  await pg.evaluate(ids => ascolta(ids[1]), ids); await att(200);
  v('interrotta a metà: in cima alla coda, il resto dopo', await pg.evaluate(ids => S.coda.join() === [ids[0], ids[2]].join(), ids), await pg.evaluate(() => S.coda));
  await pg.evaluate(ids => { const e = puntata(ids[1]); e.pos = 3; ascolta(ids[2]); }, ids); await att(200);
  v('appena iniziata (3 s): non torna in coda', await pg.evaluate(ids => S.coda.indexOf(ids[1]) < 0, ids));
  await pg.evaluate(ids => { const e = puntata(ids[2]); e.pos = 1790; e.dur = 1800; ascolta(ids[0]); }, ids); await att(200);
  v('quasi finita: non torna in coda', await pg.evaluate(ids => S.coda.indexOf(ids[2]) < 0, ids));
  await pg.evaluate(ids => { const e = puntata(ids[0]); e.pos = 300; e.dur = 1800; S.musicaOra = { ids: [], i: 0 }; ascolta(ids[1]); }, ids); await att(200);
  v('ferma da prima della musica: non torna in coda', await pg.evaluate(ids => S.coda.indexOf(ids[0]) < 0, ids), await pg.evaluate(() => S.coda));
  await pg.evaluate(ids => ascolta(ids[0]), ids); await att(200);
  // ---- fine capitolo
  await pg.evaluate(ids => { const e = puntata(ids[0]); e.cap = [{ t: 0, n: 'Sigla' }, { t: 100, n: 'Intervista' }, { t: 600, n: 'Saluti' }]; e.pos = 150; e.dur = 1800; AZ.apriLettore(); }, ids); await att(400);
  await pg.evaluate(() => AZ.fTimer()); await att(450); await foto('1-foglio');
  v('foglio: "Fine capitolo" con i capitoli', await pg.evaluate(() => !!document.querySelector('[data-a="timerV"][data-v="cap"]')));
  await pg.evaluate(() => document.querySelector('[data-a="timerV"][data-v="cap"]').click()); await att(500);
  v('pausa alla fine del capitolo in corso (600 s)', await pg.evaluate(() => window._timer.finoA === 600 && !window._timer.fine && V.timerCap));
  v('lettore: "Capitolo" sul tasto del timer', await pg.evaluate(() => document.querySelector('#lt-timer').textContent === 'Capitolo'));
  await pg.evaluate(ids => { puntata(ids[0]).pos = 700; AZ.fTimer(); }, ids); await att(450);
  await pg.evaluate(() => document.querySelector('[data-a="timerV"][data-v="cap"]').click()); await att(500);
  v('ultimo capitolo: diventa "fine puntata"', await pg.evaluate(() => window._timer.fine && window._timer.finoA === -1 && V.timerEp));
  await pg.evaluate(() => Lettore._emetti('timer', {})); await att(200);
  // ---- timer a minuti e scossa
  await pg.evaluate(() => { AZ.fTimer(); }); await att(450);
  await pg.evaluate(() => document.querySelector('[data-a="timerV"][data-v="15"]').click()); await att(500);
  v('15 min: avviso con "scuoti per prolungare"', await pg.evaluate(() => /scuoti per prolungare/.test(document.querySelector('#toast').textContent) && window._timer.min === 15));
  await pg.evaluate(() => { V.timerFine = Date.now() + 30000; Lettore._emetti('timerProlungato', { minuti: 15, ripreso: true }); }); await att(300); await foto('2-prolungato');
  v('scossa: timer di nuovo a 15 min, audio ripreso, avviso', await pg.evaluate(() => Math.abs(V.timerFine - Date.now() - 15 * 60000) < 5000 && playing && /Timer prolungato/.test(document.querySelector('#toast').textContent)));
  // ---- opzione in Altro
  await pg.evaluate(() => { AZ.chiudiLettore(); vaiScheda('altro'); }); await att(500);
  v('Altro: "Scuoti per prolungare il timer" acceso', await pg.evaluate(() => !!document.querySelector('[data-a="scuoti"] .int.on')));
  await pg.evaluate(() => document.querySelector('[data-a="scuoti"]').click()); await att(300);
  v('spento: salvato', await pg.evaluate(() => S.imp.scuoti === false && !!document.querySelector('[data-a="scuoti"] .int:not(.on)')));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
