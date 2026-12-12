// Voce più chiara (generale e per podcast) e volume uniforme: valori mandati al lettore nativo, spenti per radio e musica.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/elaborazione.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  const ids = await pg.evaluate(() => { nascondiFoglio(); STRATI = []; foglioAperto = false; Lettore.carica = () => Promise.resolve(); const ps = Object.keys(S.podcast); return [S.ep[ps[0]][0].id, S.ep[ps[1]][0].id]; });
  await pg.evaluate(() => vaiScheda('altro')); await att(300);
  v('Altro: Voce più chiara e Volume uniforme', await pg.evaluate(() => !!document.querySelector('[data-a="chiara"]') && !!document.querySelector('[data-a="uniforme"]')));
  await pg.evaluate(() => { document.querySelector('[data-a="chiara"]').click(); }); await att(200);
  await pg.evaluate(() => { document.querySelector('[data-a="uniforme"]').click(); }); await att(200);
  await pg.evaluate(id => ascolta(id), ids[0]); await att(400);
  v('podcast: chiara e uniforme al lettore', await pg.evaluate(() => window._elab && window._elab.chiara && window._elab.uniforme), await pg.evaluate(() => window._elab));
  // solo per questo podcast: niente voce più chiara
  await pg.evaluate(() => { AZ.apriLettore(); foglioVel(); }); await att(400);
  await pg.evaluate(() => document.querySelector('[data-a="chiaraPod"]').click()); await att(300);
  v('per questo podcast: spenta, le altre impostazioni restano', await pg.evaluate(() => !window._elab.chiara && window._elab.uniforme && /solo questo podcast/.test(document.querySelector('[data-a="chiaraPod"]').textContent)));
  await pg.evaluate(id => { chiudiFoglio(); ascolta(id); }, ids[1]); await att(400);
  v('altro podcast: segue la scelta generale (accesa)', await pg.evaluate(() => window._elab.chiara));
  await pg.evaluate(() => { S.radioOra = 'r1'; elaborazioneAudio(); }); await att(100);
  v('radio: tutto spento', await pg.evaluate(() => !window._elab.chiara && !window._elab.uniforme));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
