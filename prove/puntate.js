// Selezione delle puntate col dito: pressione lunga, intervallo, tocco, Tutte, Ascoltate, ✕ e tasto indietro.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/puntate.js [schermata.png]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  const err = []; pg.on('pageerror', e => err.push(e.message));
  const cdp = await ctx.newCDPSession(pg);
  const tocco = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const premi = async (el, ms) => { const r = await el.boundingBox(); const x = r.x + 60, y = r.y + r.height / 2; await tocco('touchStart', x, y); await pg.waitForTimeout(ms); await tocco('touchEnd'); await pg.waitForTimeout(ms > 300 ? 750 : 250); };
  let ok = true; const v = (n, c) => { console.log((c ? 'OK   ' : 'NO   ') + n); ok = ok && c; };

  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  await pg.evaluate(() => { nascondiFoglio(); STRATI = []; var p = Object.values(S.podcast).find(p => /storia/i.test(p.titolo)); apri({ tipo: 'podcast', id: p.id }); });
  await pg.waitForTimeout(300);
  let righe = await pg.$$('#vista .riga[data-ek]');
  await premi(righe[0], 560);
  v('pressione lunga: selezione con 1 puntata', await pg.evaluate(() => V.selEp && Object.keys(V.selEp.ids).length === 1 && !!document.querySelector('#vista .testa-sel')));
  righe = await pg.$$('#vista .riga[data-ek]');
  await premi(righe[4], 560);
  v('seconda pressione lunga: intervallo (5)', await pg.evaluate(() => Object.keys(V.selEp.ids).length === 5));
  righe = await pg.$$('#vista .riga[data-ek]');
  await premi(righe[2], 80);
  v('tocco: toglie una puntata (4)', await pg.evaluate(() => Object.keys(V.selEp.ids).length === 4 && /4 selezionate/.test(document.querySelector('#vista .contasel').textContent)));
  if (process.argv[2]) await pg.screenshot({ path: process.argv[2] });
  const scelte = await pg.evaluate(() => Object.keys(V.selEp.ids));
  await pg.tap('#azsel [data-a="selEpAscoltate"]'); await pg.waitForTimeout(300);
  v('Ascoltate: segnate senza ascoltarle, selezione chiusa', await pg.evaluate(ids => ids.every(id => puntata(id).ascoltata) && !V.selEp && !S.corrente, scelte));
  righe = await pg.$$('#vista .riga[data-ek]');
  await premi(righe[0], 560);
  await pg.tap('#vista .testa-sel [data-a="selEpTutte"]'); await pg.waitForTimeout(200);
  v('Tutte', await pg.evaluate(() => Object.keys(V.selEp.ids).length === document.querySelectorAll('#vista .riga[data-ek]').length));
  await pg.evaluate(() => window._indietro()); await pg.waitForTimeout(200);
  v('indietro chiude la selezione e resta nella pagina', await pg.evaluate(() => !V.selEp && V.pila.length === 1));
  // pannello delle impostazioni: trascinato poco resta, trascinato giù si chiude
  const pid = await pg.evaluate(() => V.pila[0].id);
  await pg.evaluate(id => foglioImpPod(id), pid); await pg.waitForTimeout(350);
  const fr = await (await pg.$('#foglio')).boundingBox();
  const giu = async d => { await tocco('touchStart', 195, fr.y + 30); for (let i = 1; i <= 8; i++) { await tocco('touchMove', 195, fr.y + 30 + d * i / 8); await pg.waitForTimeout(30); } await tocco('touchEnd'); await pg.waitForTimeout(450); };
  await giu(50);
  v('trascinato poco: il pannello resta aperto', await pg.evaluate(() => foglioAperto));
  await giu(220);
  v('trascinato giù: il pannello si chiude', await pg.evaluate(() => !foglioAperto));
  console.log('ERRORI:', err.join('; ') || 'nessuno');
  await b.close();
  process.exit(ok && !err.length ? 0 : 1);
})();
