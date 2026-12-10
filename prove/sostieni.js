// Sostieni Sintonia: mance con Google Play nella versione del Play Store, Ko-fi in quella di GitHub (mai insieme).
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/sostieni.js [cartella-schermate]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'sost-' + n + '.png'), fullPage: false }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(700);
  // GitHub, pagina Ko-fi non ancora indicata: niente sezione
  await pg.evaluate(() => vaiScheda('altro')); await att();
  v('GitHub senza pagina Ko-fi: nessuna sezione Sostieni', await pg.evaluate(() => !/Sostieni Sintonia/.test(vista.textContent)));
  await pg.evaluate(() => { KOFI = 'https://ko-fi.com/provaA'; render(); }); await att();
  v('GitHub: link a Ko-fi, nessuna mancia di Google', await pg.evaluate(() => !!document.querySelector('a[href="https://ko-fi.com/provaA"]') && !document.querySelector('[data-a="mancia"]')));
  // Play Store
  await pg.evaluate(() => { CANALE = 'play'; PREZZI = null; render(); }); await att(500);
  v('Play Store: due mance con i prezzi di Play, nessun link esterno', await pg.evaluate(() => document.querySelectorAll('[data-a="mancia"]:not([disabled])').length === 2 && !document.querySelector('a[href*="ko-fi"]') && /1,99/.test(vista.textContent) && /4,99/.test(vista.textContent)));
  v('Play Store: in Altro solo la versione, senza build e GitHub', await pg.evaluate(() => !/GitHub/.test(vista.textContent.split('Versione')[1] || '')));
  await pg.evaluate(() => { document.querySelector('[data-a="mancia"]').scrollIntoView({ block: 'center' }); }); await att(200); await foto('1-play');
  await pg.evaluate(() => document.querySelector('[data-a="mancia"][data-id="mancia_grande"]').click()); await att(400);
  v('mancia: acquisto chiesto a Play e grazie', await pg.evaluate(() => window._donComprato === 'mancia_grande' && S.imp.sostenitore === 1 && /Grazie/.test(document.querySelector('#toast').textContent)));
  await pg.evaluate(() => { window._donEsito = 'attesa'; document.querySelector('[data-a="mancia"]').click(); }); await att(300);
  v('pagamento in attesa: avviso, nessun grazie in più', await pg.evaluate(() => S.imp.sostenitore === 1 && /attesa/.test(document.querySelector('#toast').textContent)));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
