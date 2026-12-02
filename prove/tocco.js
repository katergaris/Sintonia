// Prova con il dito (eventi touch veri via CDP): riordino libreria, cartella e coda; tasto indietro.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/tocco.js
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  const errori = [];
  pg.on('pageerror', e => errori.push(e.message));
  const cdp = await ctx.newCDPSession(pg);
  const tocco = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  async function trascina(da, a) {
    await tocco('touchStart', da.x, da.y);
    for (let i = 1; i <= 15; i++) { await tocco('touchMove', da.x + (a.x - da.x) * i / 15, da.y + (a.y - da.y) * i / 15); await pg.waitForTimeout(16); }
    await tocco('touchEnd');
    await pg.waitForTimeout(300);
  }
  const centro = async sel => { const r = await (await pg.$(sel)).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  let ok = true;
  const verifica = (nome, cond) => { console.log((cond ? 'OK   ' : 'NO   ') + nome); ok = ok && cond; };

  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.waitForTimeout(400);
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  await pg.evaluate(() => { nascondiFoglio(); STRATI = []; render(); });

  // libreria
  await pg.evaluate(() => { V.riordina = true; render(); });
  let prima = await pg.evaluate(() => S.ordine.map(o => o.id).join());
  const celle = await pg.$$('#griglia .cel');
  const r1 = await celle[0].boundingBox(), r4 = await celle[4].boundingBox();
  await trascina({ x: r1.x + 30, y: r1.y + 30 }, { x: r4.x + 30, y: r4.y + 30 });
  let dopo = await pg.evaluate(() => S.ordine.map(o => o.id).join());
  verifica('riordino libreria col dito', prima !== dopo);
  verifica('nessun fantasma rimasto', !(await pg.$('.fantasma')));

  // cartella
  await pg.evaluate(() => { V.riordina = false; var c = Object.keys(S.cartelle)[0]; V.cartella = c; V.riordinaCart = true; renderCartella(); document.getElementById('cartella').classList.add('aperto'); });
  prima = await pg.evaluate(() => S.cartelle[V.cartella].pids.join());
  const cc = await pg.$$('#cartella .pann .cel');
  const c1 = await cc[0].boundingBox(), c3 = await cc[2].boundingBox();
  await trascina({ x: c1.x + 20, y: c1.y + 20 }, { x: c3.x + 20, y: c3.y + 20 });
  dopo = await pg.evaluate(() => S.cartelle[V.cartella].pids.join());
  verifica('riordino cartella col dito', prima !== dopo);
  await pg.evaluate(() => { document.getElementById('cartella').classList.remove('aperto'); V.cartella = null; V.riordinaCart = false; });

  // selezione in una cartella lunga: l'elenco non deve tornare in cima
  const sc = await pg.evaluate(() => {
    var c = Object.keys(S.cartelle)[0];
    for (var i = 0; i < 20; i++) { var id = 'pfinto' + i; S.podcast[id] = { id: id, url: 'x' + i, titolo: 'Finto ' + i, img: '', imp: {} }; S.ep[id] = []; S.ordine.push({ t: 'p', id: id, dim: '1' }); }
    ordinePodcast().forEach(p => { if (cartellaDi(p) !== c) spostaIn(p, c); });
    V.cartella = c; V.riordinaCart = false; V.sel = { dove: 'cartella', ids: {} };
    renderCartella(); document.getElementById('cartella').classList.add('aperto');
    var p = document.querySelector('#cartella .pann'); p.scrollTop = 9999; return p.scrollTop;
  });
  const ultimo = await pg.$$('#cartella .pann .cel');
  await ultimo[ultimo.length - 1].tap(); await pg.waitForTimeout(200);
  const dopoSel = await pg.evaluate(() => ({ top: document.querySelector('#cartella .pann').scrollTop, n: Object.keys(V.sel.ids).length }));
  verifica('cartella scorrevole (' + sc + ' px)', sc > 0);
  verifica('selezione in fondo alla cartella resta lì', dopoSel.n === 1 && Math.abs(dopoSel.top - sc) < 2);
  await pg.evaluate(() => { V.sel = null; document.getElementById('cartella').classList.remove('aperto'); V.cartella = null; render(); });

  // coda
  await pg.evaluate(() => { tutteNuove().slice(0, 4).forEach(e => inCoda(e.id, 'fondo')); vaiScheda('coda'); });
  prima = await pg.evaluate(() => S.coda.join());
  const man = await pg.$$('[data-trascina="coda"] .maniglia');
  const m1 = await man[0].boundingBox(), m3 = await man[2].boundingBox();
  await trascina({ x: m1.x + 20, y: m1.y + 20 }, { x: m3.x + 20, y: m3.y + 30 });
  dopo = await pg.evaluate(() => S.coda.join());
  verifica('riordino coda col dito', prima !== dopo);

  // tasto indietro: pagina podcast → libreria; foglio aperto → chiuso
  await pg.evaluate(() => vaiScheda('libreria'));
  await pg.tap('#griglia .cel[data-a="apriPod"]'); await pg.waitForTimeout(300);
  verifica('pagina podcast aperta', await pg.evaluate(() => V.pila.length === 1));
  await pg.evaluate(() => window._indietro()); await pg.waitForTimeout(300);
  verifica('indietro chiude la pagina', await pg.evaluate(() => V.pila.length === 0));
  await pg.evaluate(() => vaiScheda('download')); await pg.evaluate(() => window._indietro()); await pg.waitForTimeout(200);
  verifica('indietro da Download torna alla Libreria', await pg.evaluate(() => V.scheda === 'libreria'));

  // regole dei download: elimina subito dopo l'ascolto
  const pul = await pg.evaluate(() => {
    var e = scaricate()[0] || (function () { var x = tutteNuove()[0]; x.file = '/finto'; x.fileBytes = 1e6; x.fileData = Date.now(); return x; })();
    S.imp.dopoAscolto = 0; segnaAscoltata(e, true); if (S.corrente === e.id) S.corrente = null;
    return pulizia() >= 1 && !e.file;
  });
  verifica('pulizia dopo l\'ascolto', pul);
  console.log('ERRORI:', errori.length ? errori.join('\n') : 'nessuno');
  await b.close();
  process.exit(ok && !errori.length ? 0 : 1);
})();
