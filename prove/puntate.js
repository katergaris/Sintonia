// Selezione delle puntate col dito: pressione lunga, intervallo, tocco, Tutte, Ascoltate, ✕ e tasto indietro.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/puntate.js [schermata.png]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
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
  // scorrimento laterale: destra = archivia (con Annulla), sinistra = in coda
  const laterale = async (el, dx) => { const r = await el.boundingBox(); const y = r.y + r.height / 2, x = r.x + 150; await tocco('touchStart', x, y); for (let i = 1; i <= 10; i++) { await tocco('touchMove', x + dx * i / 10, y + (i % 2)); await pg.waitForTimeout(20); } await tocco('touchEnd'); await pg.waitForTimeout(400); };
  let prima = await pg.evaluate(() => document.querySelectorAll('#vista .riga[data-ek]').length);
  righe = await pg.$$('#vista .riga[data-ek]');
  const idArch = await righe[0].getAttribute('data-ek');
  await laterale(righe[0], 160);
  v('scorrere a destra archivia e nasconde', await pg.evaluate(([id, n]) => puntata(id).archiviata && document.querySelectorAll('#vista .riga[data-ek]').length === n - 1 && /1 archiviata/.test(document.querySelector('#elenco-ep h3').textContent), [idArch, prima]));
  await pg.tap('#toast [data-a="azioneToast"]'); await pg.waitForTimeout(250);
  v('Annulla ripristina', await pg.evaluate(id => !puntata(id).archiviata, idArch));
  righe = await pg.$$('#vista .riga[data-ek]');
  const idCoda = await righe[1].getAttribute('data-ek');
  await laterale(righe[1], -160);
  v('scorrere a sinistra mette in coda', await pg.evaluate(id => S.coda.indexOf(id) >= 0 && V.pila.length === 1, idCoda));
  await laterale((await pg.$$('#vista .riga[data-ek]'))[0], 160);
  await pg.tap('[data-a="mostraArch"]'); await pg.waitForTimeout(200);
  v('Mostra archiviate', await pg.evaluate(() => [...document.querySelectorAll('#vista .riga[data-ek]')].some(r => puntata(r.dataset.ek).archiviata)));
  await pg.tap('[data-a="mostraArch"]'); await pg.waitForTimeout(200);
  // ricerca nelle puntate
  await pg.tap('[data-a="cercaEp"]'); await pg.waitForTimeout(250);
  await pg.fill('#campo-cerca-ep', 'puntata 1'); await pg.waitForTimeout(250);
  v('ricerca nelle puntate', await pg.evaluate(() => { var r = [...document.querySelectorAll('#vista .riga[data-ek]')]; return r.length > 0 && r.every(x => /puntata 1/i.test(puntata(x.dataset.ek).titolo)) && document.activeElement.id === 'campo-cerca-ep'; }));
  await pg.tap('[data-a="cercaEp"]'); await pg.waitForTimeout(250);

  // notifiche: campanello, elenco per il controllo in background, apertura dalla notifica
  await pg.tap('[data-a="campanello"]'); await pg.waitForTimeout(1200);
  const av = await pg.evaluate(() => { var p = S.podcast[V.pila[0].id]; var o = window._ultimiAvvisi; return { on: !!(p.imp && p.imp.avvisi), n: o && o.podcast.length, guid: o && o.podcast[0] && o.podcast[0].guid.length, ore: o && o.ore, acceso: document.querySelector('[data-a="campanello"]').classList.contains('on') }; });
  v('campanello acceso e podcast passato al controllo', av.on && av.acceso && av.n === 1 && av.guid > 0 && av.ore === 1);
  const daAscoltare = await pg.evaluate(() => { var p = V.pila[0].id, e = S.ep[p].find(x => !x.ascoltata); window._avviso({ pid: p, guid: e.guid, azione: 'ascolta' }); return e.id; });
  await pg.waitForTimeout(400);
  v('notifica con Ascolta: parte la puntata', await pg.evaluate(id => S.corrente === id, daAscoltare));
  await pg.tap('[data-a="campanello"]'); await pg.waitForTimeout(1200);
  v('campanello spento: nessun podcast al controllo', await pg.evaluate(() => window._ultimiAvvisi.podcast.length === 0));

  // pannello delle impostazioni: trascinato poco resta, trascinato giù si chiude
  const pid = await pg.evaluate(() => V.pila[0].id);
  await pg.evaluate(id => foglioImpPod(id), pid); await pg.waitForTimeout(350);
  const fr = await (await pg.$('#foglio')).boundingBox();
  const giu = async d => { await tocco('touchStart', 195, fr.y + 30); for (let i = 1; i <= 8; i++) { await tocco('touchMove', 195, fr.y + 30 + d * i / 8); await pg.waitForTimeout(30); } await tocco('touchEnd'); await pg.waitForTimeout(450); };
  await giu(50);
  v('trascinato poco: il pannello resta aperto', await pg.evaluate(() => foglioAperto));
  await giu(220);
  v('trascinato giù: il pannello si chiude', await pg.evaluate(() => !foglioAperto));
  // puntata nel lettore, in pausa, segnata come ascoltata: si ferma e il lettore si svuota
  const eidP = await pg.evaluate(() => { const e = S.ep[V.pila[0].id].find(x => !x.ascoltata); ascolta(e.id); return e.id; });
  await pg.waitForTimeout(800);
  await pg.evaluate(() => Lettore.pausa()); await pg.waitForTimeout(400);
  await pg.evaluate(id => AZ.ascoltata({ dataset: { id } }), eidP); await pg.waitForTimeout(900);
  v('in pausa e segnata come ascoltata: ascoltata, lettore fermo e vuoto', await pg.evaluate(id => puntata(id).ascoltata && !S.corrente && !playing, eidP), await pg.evaluate(id => [puntata(id).ascoltata, S.corrente, playing], eidP));
  const eidQ = await pg.evaluate(() => { const e = S.ep[V.pila[0].id].find(x => !x.ascoltata); ascolta(e.id); return e.id; });
  await pg.waitForTimeout(800);
  await pg.evaluate(id => { V.selEp = { ids: { [id]: 1 } }; AZ.selEpAscoltate(); }, eidQ); await pg.waitForTimeout(900);
  v('in ascolto e segnata dalla selezione: ascoltata e lettore fermo', await pg.evaluate(id => puntata(id).ascoltata && !S.corrente && !playing, eidQ));
  console.log('ERRORI:', err.join('; ') || 'nessuno');
  await b.close();
  process.exit(ok && !err.length ? 0 : 1);
})();
