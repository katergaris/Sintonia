// Prova con il dito (eventi touch veri via CDP): pressione lunga per selezionare e spostare, scorrimento,
// selezione multipla, coda, tasto indietro, pulizia dei download.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/tocco.js
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const errori = [];
  pg.on('pageerror', e => errori.push(e.message));
  const cdp = await ctx.newCDPSession(pg);
  const tocco = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  async function muovi(da, a, passi) {
    for (let i = 1; i <= passi; i++) { await tocco('touchMove', da.x + (a.x - da.x) * i / passi, da.y + (a.y - da.y) * i / passi); await pg.waitForTimeout(16); }
  }
  async function trascina(da, a, attesa) { // attesa = durata della pressione prima di muovere
    await tocco('touchStart', da.x, da.y);
    if (attesa) await pg.waitForTimeout(attesa);
    await muovi(da, a, 15);
    await tocco('touchEnd');
    await pg.waitForTimeout(550);
  }
  async function premi(p, ms) { await tocco('touchStart', p.x, p.y); await pg.waitForTimeout(ms); await tocco('touchEnd'); await pg.waitForTimeout(ms > 300 ? 500 : 250); }
  const centroDi = async el => { const r = await el.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  let ok = true;
  const verifica = (nome, cond) => { console.log((cond ? 'OK   ' : 'NO   ') + nome); ok = ok && cond; };

  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.waitForTimeout(400);
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  await pg.evaluate(() => { nascondiFoglio(); STRATI = []; render(); });

  // 1. un tocco breve apre il podcast (nessuna selezione)
  let celle = await pg.$$('#griglia .cel[data-k^="p:"]');
  await premi(await centroDi(celle[0]), 80);
  verifica('tocco breve apre il podcast', await pg.evaluate(() => V.pila.length === 1 && !V.sel));
  await pg.evaluate(() => { V.pila = []; STRATI = []; render(); });

  // 2. scorrimento rapido sopra i riquadri: niente selezione, niente spostamento
  let prima = await pg.evaluate(() => S.ordine.map(o => o.id).join());
  celle = await pg.$$('#griglia .cel');
  const s0 = await centroDi(celle[3]);
  await trascina(s0, { x: s0.x, y: s0.y - 250 }, 0);
  verifica('scorrimento non seleziona e non sposta', await pg.evaluate(p => !V.sel && S.ordine.map(o => o.id).join() === p, prima));

  // 3. pressione lunga + movimento (senza staccare): sposta e basta, niente selezione
  celle = await pg.$$('#griglia .cel');
  const a0 = await centroDi(celle[0]), a4 = await centroDi(celle[4]);
  await trascina(a0, a4, 520);
  let dopo = await pg.evaluate(() => S.ordine.map(o => o.id).join());
  verifica('pressione lunga e trascinamento spostano', prima !== dopo);
  verifica('lo spostamento non avvia la selezione', await pg.evaluate(() => !V.sel && !document.querySelector('#vista .barra-sel')));
  verifica('nessun fantasma rimasto', !(await pg.$('.fantasma')));

  // 3b. come su alcuni Android: il puntatore viene annullato a metà gesto, ma il dito continua a spostare
  prima = await pg.evaluate(() => S.ordine.map(o => o.id).join());
  celle = await pg.$$('#griglia .cel');
  const b0 = await centroDi(celle[1]), b4 = await centroDi(celle[5]);
  await tocco('touchStart', b0.x, b0.y); await pg.waitForTimeout(520);
  await muovi(b0, { x: b0.x + 10, y: b0.y + 10 }, 3);
  await pg.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { pointerType: 'touch', bubbles: true })));
  await muovi({ x: b0.x + 10, y: b0.y + 10 }, b4, 15);
  await tocco('touchEnd'); await pg.waitForTimeout(550);
  verifica('il gesto continua anche se Android annulla il puntatore', await pg.evaluate(p => S.ordine.map(o => o.id).join() !== p && !document.querySelector('.fantasma'), prima));

  // 4. pressione lunga e rilascio: icona evidenziata e barra in basso con le iconcine
  celle = await pg.$$('#griglia .cel[data-k^="p:"]');
  const k0 = await celle[0].getAttribute('data-k');
  await premi(await centroDi(celle[0]), 560);
  verifica('pressione lunga e rilascio: barra in basso, niente menu accanto', await pg.evaluate(k => V.sel && !V.sel.multi && V.sel.ids[k] && !!document.querySelector('#azsel [data-a="selDim"]') && !!document.querySelector('#azsel [data-a="selPassaMulti"]') && !document.getElementById('menu-icona').classList.contains('aperto') && !document.querySelector('#griglia.selezione'), k0));
  verifica('l\'icona resta evidenziata', await pg.evaluate(k => document.querySelector('#griglia [data-k="' + k + '"]').classList.contains('scelto'), k0));
  await pg.tap('#azsel [data-a="selDim"]'); await pg.waitForTimeout(400);
  verifica('Dimensione apre il pannello delle misure', await pg.evaluate(() => foglioAperto && !!document.querySelector('#foglio .dims')));
  await pg.evaluate(() => window._indietro()); await pg.waitForTimeout(300);
  const k3 = await celle[3].getAttribute('data-k');
  await premi(await centroDi(await pg.$('#griglia [data-k="' + k3 + '"]')), 80);
  verifica('toccando un\'altra icona la selezione passa a quella', await pg.evaluate(k => V.sel && V.sel.ids[k] && Object.keys(V.sel.ids).length === 1 && V.pila.length === 0, k3));
  await premi(await centroDi(await pg.$('#griglia [data-k="' + k3 + '"]')), 80);
  verifica('toccando di nuovo la stessa la selezione si chiude', await pg.evaluate(() => !V.sel && !document.querySelector('#azsel .azsel')));
  await premi(await centroDi(await pg.$('#griglia [data-k="' + k3 + '"]')), 560);
  await pg.evaluate(() => window._indietro()); await pg.waitForTimeout(250);
  verifica('il tasto indietro chiude la barra', await pg.evaluate(() => !V.sel));

  // 5. pizzico a due dita: selezione multipla; tocchi, Tutti/Nessuno, ✕
  prima = await pg.evaluate(() => S.ordine.map(o => o.id).join());
  const pizzica = async () => {
    const g = await (await pg.$('#griglia')).boundingBox(), cy = g.y + 200;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y: cy, id: 1 }, { x: 330, y: cy + 40, id: 2 }] });
    for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 60 + i * 12, y: cy + i * 2, id: 1 }, { x: 330 - i * 12, y: cy + 40 - i * 2, id: 2 }] }); await pg.waitForTimeout(20); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pg.waitForTimeout(300);
  };
  await pizzica();
  verifica('il pizzico a due dita avvia la selezione multipla', await pg.evaluate(() => V.sel && V.sel.multi && Object.keys(V.sel.ids).length === 0 && !!document.querySelector('#griglia.selezione') && !!document.querySelector('#vista .testa-sel') && !document.getElementById('menu-icona').classList.contains('aperto')));
  verifica('il pizzico non sposta né apre niente', await pg.evaluate(p => S.ordine.map(o => o.id).join() === p && V.pila.length === 0 && !foglioAperto, prima));
  celle = await pg.$$('#griglia .cel[data-k^="p:"]');
  await premi(await centroDi(celle[1]), 80); await premi(await centroDi(celle[2]), 80);
  verifica('i tocchi selezionano (2) e l\'intestazione lo dice', await pg.evaluate(() => Object.keys(V.sel.ids).length === 2 && /2 selezionati/.test(document.querySelector('#vista .contasel').textContent)));
  await pg.tap('#vista .testa-sel [data-a="selTutti"]'); await pg.waitForTimeout(150);
  verifica('Tutti seleziona ogni elemento', await pg.evaluate(() => Object.keys(V.sel.ids).length === S.ordine.length));
  await pg.tap('#vista .testa-sel [data-a="selTutti"]'); await pg.waitForTimeout(150);
  verifica('Nessuno toglie la selezione', await pg.evaluate(() => Object.keys(V.sel.ids).length === 0));
  await pg.tap('#vista .testa-sel [data-a="selFine"]'); await pg.waitForTimeout(150);
  verifica('la ✕ esce dalla selezione multipla', await pg.evaluate(p => !V.sel && S.ordine.map(o => o.id).join() === p, prima));
  // "Seleziona" dal menu dell'icona: selezione multipla con quell'icona già spuntata
  const kM = await (await pg.$$('#griglia .cel[data-k^="p:"]'))[2].getAttribute('data-k');
  await premi(await centroDi(await pg.$('#griglia [data-k="' + kM + '"]')), 560);
  await pg.tap('#azsel [data-a="selPassaMulti"]'); await pg.waitForTimeout(300);
  verifica('Seleziona dalla barra: multipla con l\'icona spuntata', await pg.evaluate(k => V.sel && V.sel.multi && V.sel.ids[k] && Object.keys(V.sel.ids).length === 1, kM));
  await pg.evaluate(() => fineSel());

  // 5b. in selezione multipla, trascinando un selezionato si spostano tutti, e la selezione resta
  celle = await pg.$$('#griglia .cel[data-k^="p:"]');
  const kA = await celle[0].getAttribute('data-k'), kB = await celle[2].getAttribute('data-k');
  await pizzica();
  await premi(await centroDi(await pg.$('#griglia [data-k="' + kA + '"]')), 80); await premi(await centroDi(await pg.$('#griglia [data-k="' + kB + '"]')), 80);
  celle = await pg.$$('#griglia .cel');
  const da = await centroDi(await pg.$('#griglia [data-k="' + kA + '"]'));
  const verso = await centroDi(celle[celle.length - 2]);
  await trascina(da, verso, 520);
  await pg.waitForTimeout(350);
  const gr = await pg.evaluate(([a, b]) => { var k = S.ordine.map(o => o.t + ':' + o.id); return { ia: k.indexOf(a), ib: k.indexOf(b), sel: V.sel ? Object.keys(V.sel.ids).length : 0, dom: [...document.querySelectorAll('#griglia > [data-k]')].map(e => e.dataset.k).join() === k.join() }; }, [kA, kB]);
  verifica('trascinamento di gruppo: i due restano vicini', gr.ib === gr.ia + 1 && gr.ia > 2);
  verifica('dopo lo spostamento la selezione resta (2)', gr.sel === 2);
  verifica('griglia e ordine salvato coincidono', gr.dom);
  await pg.evaluate(() => fineSel());

  // 6. cartella aperta: pressione lunga e trascinamento
  await pg.evaluate(() => { var c = Object.keys(S.cartelle)[0]; V.cartella = c; renderCartella(); document.getElementById('cartella').classList.add('aperto'); });
  prima = await pg.evaluate(() => S.cartelle[V.cartella].pids.join());
  let cc = await pg.$$('#cartella .pann .cel');
  await trascina(await centroDi(cc[0]), await centroDi(cc[2]), 520);
  dopo = await pg.evaluate(() => S.cartelle[V.cartella].pids.join());
  verifica('spostamento nella cartella', prima !== dopo);

  // 7. cartella lunga: la selezione non riporta in cima
  const sc = await pg.evaluate(() => {
    fineSel();
    var c = V.cartella;
    for (var i = 0; i < 20; i++) { var id = 'pfinto' + i; S.podcast[id] = { id: id, url: 'x' + i, titolo: 'Finto ' + i, img: '', imp: {} }; S.ep[id] = []; S.ordine.push({ t: 'p', id: id, dim: '1' }); }
    ordinePodcast().forEach(p => { if (cartellaDi(p) !== c) spostaIn(p, c); });
    V.sel = { dove: 'cartella', ids: {}, multi: true };
    renderCartella();
    var p = document.querySelector('#cartella .pann'); p.scrollTop = 9999; return p.scrollTop;
  });
  cc = await pg.$$('#cartella .pann .cel');
  await cc[cc.length - 1].tap(); await pg.waitForTimeout(200);
  const dopoSel = await pg.evaluate(() => ({ top: document.querySelector('#cartella .pann').scrollTop, n: Object.keys(V.sel.ids).length }));
  verifica('cartella scorrevole (' + sc + ' px)', sc > 0);
  verifica('selezione in fondo alla cartella resta lì', dopoSel.n === 1 && Math.abs(dopoSel.top - sc) < 2);
  await pg.evaluate(() => { V.sel = null; document.getElementById('cartella').classList.toggle('aperto', false); V.cartella = null; render(); });

  // 8. coda: maniglia
  await pg.evaluate(() => { Object.values(S.ep).map(l => l[0]).filter(Boolean).slice(0, 4).forEach(e => inCoda(e.id, 'fondo')); vaiScheda('coda'); });
  prima = await pg.evaluate(() => S.coda.join());
  const man = await pg.$$('[data-trascina="coda"] .maniglia');
  const m1 = await man[0].boundingBox(), m3 = await man[2].boundingBox();
  await trascina({ x: m1.x + 20, y: m1.y + 20 }, { x: m3.x + 20, y: m3.y + 30 }, 0);
  dopo = await pg.evaluate(() => S.coda.join());
  verifica('riordino coda col dito', prima !== dopo);

  // 9. tasto indietro
  await pg.evaluate(() => vaiScheda('libreria'));
  await pg.tap('#griglia .cel[data-a="apriPod"]'); await pg.waitForTimeout(300);
  verifica('pagina podcast aperta', await pg.evaluate(() => V.pila.length === 1));
  await pg.evaluate(() => window._indietro()); await pg.waitForTimeout(300);
  verifica('indietro chiude la pagina', await pg.evaluate(() => V.pila.length === 0));
  await pg.evaluate(() => { V.sel = { dove: 'libreria', ids: {} }; render(); window._indietro(); });
  verifica('indietro esce dalla selezione', await pg.evaluate(() => !V.sel));
  await pg.evaluate(() => vaiScheda('download')); await pg.evaluate(() => window._indietro()); await pg.waitForTimeout(200);
  verifica('indietro da Download torna alla Libreria', await pg.evaluate(() => V.scheda === 'libreria'));

  // 10. regole dei download: elimina subito dopo l'ascolto
  const pul = await pg.evaluate(() => {
    var e = scaricate()[0] || (function () { var x = Object.values(S.ep).map(l => l[0]).filter(Boolean)[0]; x.file = '/finto'; x.fileBytes = 1e6; x.fileData = Date.now(); return x; })();
    S.imp.dopoAscolto = 0; segnaAscoltata(e, true); if (S.corrente === e.id) S.corrente = null;
    return pulizia() >= 1 && !e.file;
  });
  verifica('pulizia dopo l\'ascolto', pul);
  console.log('ERRORI:', errori.length ? errori.join('\n') : 'nessuno');
  await b.close();
  process.exit(ok && !errori.length ? 0 : 1);
})();
