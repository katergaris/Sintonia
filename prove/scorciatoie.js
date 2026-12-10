// Scorciatoie dell'icona: elenco mandato al sistema (Riprendi, Coda, Radio preferita) e azioni all'apertura.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/scorciatoie.js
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
  await att(2000);
  v('senza puntata in corso né radio: solo Coda', await pg.evaluate(() => (window._scorciatoie || []).map(x => x.id).join() === 'coda'), await pg.evaluate(() => window._scorciatoie));
  const eid = await pg.evaluate(() => { nascondiFoglio(); STRATI = []; foglioAperto = false; Lettore.carica = () => Promise.resolve(); const e = S.ep[Object.keys(S.ep)[0]][0]; ascolta(e.id); S.radio.rA = { id: 'rA', titolo: 'Radio A con un nome lungo', url: 'http://127.0.0.1/x' }; S.ordineR = [{ t: 'p', id: 'rA', dim: '1' }]; salvaStato(); return e.id; });
  await att(2200);
  const sc = await pg.evaluate(() => window._scorciatoie);
  v('Riprendi, Coda, Radio preferita', sc.map(x => x.id).join() === 'riprendi,coda,radio', sc);
  v('etichette entro i limiti di Android (10/25)', sc.every(x => x.corto.length <= 10 && x.lungo.length <= 25), sc);
  await pg.evaluate(() => { playing = false; window._caricata = null; Lettore.carica = o => { window._caricata = o.id; return Promise.resolve(); }; }); 
  await pg.evaluate(() => gestisciAvviso({ scorciatoia: 'riprendi' })); await att(300);
  v('Riprendi: parte la puntata in corso', await pg.evaluate(id => window._caricata === id, eid));
  await pg.evaluate(() => { S.imp.sezione = 'radio'; render(); gestisciAvviso({ scorciatoia: 'coda' }); }); await att(500);
  v('Coda: sezione Podcast, scheda Coda', await pg.evaluate(() => S.imp.sezione === 'podcast' && V.scheda === 'coda'));
  await pg.evaluate(() => { window._radio = null; suonaRadio = r => { window._radio = r.id; }; gestisciAvviso({ scorciatoia: 'radio' }); }); await att(200);
  v('Radio: parte la preferita', await pg.evaluate(() => window._radio === 'rA'));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
