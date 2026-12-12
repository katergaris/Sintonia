// "Finito" in ritardo: un evento di un libro, di una radio o di un'altra puntata non segna come ascoltata quella in ascolto.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/fine.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const pg = await (await b.newContext({ locale: 'it-IT' })).newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  const id = await pg.evaluate(() => { nascondiFoglio(); STRATI = []; foglioAperto = false; Lettore.carica = () => Promise.resolve(); const e = S.ep[Object.keys(S.ep)[0]][1]; ascolta(e.id); return e.id; });
  for (const x of ['bA:1', 'rA', 'm12', 'eAltra']) {
    await pg.evaluate(x => Lettore._emetti('fine', { id: x }), x); await pg.waitForTimeout(150);
    v('"finito" di ' + x + ': la puntata in ascolto resta', await pg.evaluate(id => S.corrente === id && !puntata(id).ascoltata, id));
  }
  await pg.evaluate(id => { const e = puntata(id); e.dur = 1200; e.pos = 0; Lettore._emetti('fine', { id }); }, id); await pg.waitForTimeout(200);
  v('"finito" spurio a 0:00 di 20 minuti: ignorato', await pg.evaluate(id => S.corrente === id && !puntata(id).ascoltata, id));
  await pg.evaluate(id => { const e = puntata(id); e.pos = 1190; Lettore._emetti('fine', { id }); }, id); await pg.waitForTimeout(300);
  v('"finito" della puntata in ascolto: segnata come ascoltata', await pg.evaluate(id => puntata(id).ascoltata, id));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
