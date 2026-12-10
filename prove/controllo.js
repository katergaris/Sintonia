// Frequenza del controllo delle puntate nuove (15 min – 12 h) in Altro → Notifiche.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/controllo.js [cartella-schermate]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 360, height: 780 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'ctrl-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(700);
  await pg.evaluate(() => vaiScheda('altro')); await att();
  const riga = '[data-a="sceltaDl"][data-k="oreControllo"]';
  v('riga presente con il valore predefinito 1 h', await pg.evaluate(r => { const e = document.querySelector(r); return !!e && /1 h$/.test(e.textContent.trim()); }, riga));
  v('la riga non esce dallo schermo', await pg.evaluate(r => document.querySelector(r).scrollWidth <= document.querySelector(r).clientWidth + 1, riga));
  await pg.evaluate(r => { const e = document.querySelector(r); e.scrollIntoView({ block: 'center' }); }, riga); await att(150); await foto('1-riga');
  await pg.evaluate(r => document.querySelector(r).click(), riga); await att(450); await foto('2-scelta');
  v('sei scelte da 15 min a 12 h', await pg.evaluate(() => [...document.querySelectorAll('[data-a="sceltaDlV"][data-k="oreControllo"]')].map(x => x.textContent.trim()).join('|') === '15 min|30 min|1 h|3 h|6 h|12 h'));
  await pg.evaluate(() => document.querySelector('[data-a="sceltaDlV"][data-k="oreControllo"][data-v="0.5"]').click()); await att(1300);
  v('scelta salvata: 30 min', await pg.evaluate(() => S.imp.oreControllo === 0.5));
  v('al nativo: minuti 30 (e ore 1 per le versioni vecchie del plugin)', await pg.evaluate(() => window._ultimiAvvisi && window._ultimiAvvisi.minuti === 30 && window._ultimiAvvisi.ore === 1), await pg.evaluate(() => window._ultimiAvvisi));
  v('la riga mostra 30 min', await pg.evaluate(r => /30 min/.test(document.querySelector(r).textContent), riga));
  await pg.evaluate(() => { S.imp.oreControllo = 6; sincronizzaAvvisi(); }); await att(1000);
  v('6 h → 360 minuti', await pg.evaluate(() => window._ultimiAvvisi.minuti === 360 && window._ultimiAvvisi.ore === 6));
  // download ad app chiusa: su Xiaomi due voci, altrove solo la batteria
  await pg.evaluate(() => { window._sfondo = { xiaomi: true, batteriaLibera: false }; document.querySelector('[data-a="sfondoDl"]').click(); }); await att(450); await foto('3-sfondo');
  v('Xiaomi: avvio automatico e batteria', await pg.evaluate(() => document.querySelectorAll('[data-a="sfondoApri"]').length === 2));
  await pg.evaluate(() => document.querySelector('[data-a="sfondoApri"][data-v="autoavvio"]').click()); await att(500);
  v('tocco: apre l\'avvio automatico', await pg.evaluate(() => window._sfondoAperto === 'autoavvio'));
  await pg.evaluate(() => { window._sfondo = { xiaomi: false, batteriaLibera: true }; document.querySelector('[data-a="sfondoDl"]').click(); }); await att(450);
  v('altri telefoni: solo batteria, già libera con la spunta', await pg.evaluate(() => document.querySelectorAll('[data-a="sfondoApri"]').length === 1 && !!document.querySelector('[data-a="sfondoApri"] .dx')));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
