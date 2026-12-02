// Trascinamento quando la pagina potrebbe rubare il dito: lista ancora in movimento, griglia ridisegnata durante il gesto,
// scorrimento automatico ai bordi, cartella aperta. Uso: NODE_PATH=/tmp/pw/node_modules node prove/trascina.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  let ok = true; const v = (n, c) => { console.log((c ? 'OK   ' : 'NO   ') + n); ok = ok && c; };
  const err = [];
  async function apri() {
    const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1')); pg.on('pageerror', e => err.push(e.message)); const cdp = await ctx.newCDPSession(pg);
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await pg.goto('http://127.0.0.1:8765/www/index.html');
    await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
    await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
    await pg.evaluate(() => { nascondiFoglio(); STRATI = []; S.ordine.forEach(o => { if (o.t === 'p') o.dim = '2'; }); render(); });
    await pg.waitForTimeout(400);
    return { ctx, pg, T, st: () => pg.evaluate(() => ({ s: vista.scrollTop, via: !!(tocco && tocco.via), x: fantasma && new DOMMatrix(fantasma.style.transform).e + tocco.dx, y: fantasma && new DOMMatrix(fantasma.style.transform).f + tocco.dy })) };
  }
  const vicino = (r, x, y) => Math.abs(r.x - x) < 3 && Math.abs(r.y - y) < 3;
  { // la lista sta ancora scorrendo
    const { ctx, pg, T, st } = await apri();
    await T('touchStart', 200, 600); for (let i = 1; i <= 6; i++) { await T('touchMove', 200, 600 - i * 45); await pg.waitForTimeout(8); } await T('touchEnd'); await pg.waitForTimeout(60);
    await T('touchStart', 110, 400); await pg.waitForTimeout(520);
    const s0 = (await st()).s; let segue = 0, fermo = true;
    for (let i = 1; i <= 25; i++) { await T('touchMove', 110 + i * 2, 400 - i * 8); await pg.waitForTimeout(25); const r = await st(); if (r.via && vicino(r, 110 + i * 2, 400 - i * 8)) segue++; fermo = fermo && r.s === s0; }
    v('lista in movimento: la pagina resta ferma', fermo);
    v('lista in movimento: l\'icona segue il dito (' + segue + '/25)', segue >= 22);
    await T('touchEnd'); await pg.waitForTimeout(500);
    v('al rilascio la pagina torna a scorrere', await pg.evaluate(() => !document.querySelector('.bloccato') && !tocco && getComputedStyle(vista).overflowY === 'auto'));
    await ctx.close();
  }
  { // ridisegno a metà gesto
    const { ctx, pg, T, st } = await apri();
    await T('touchStart', 110, 400); await pg.waitForTimeout(200); await pg.evaluate(() => render()); await pg.waitForTimeout(320);
    for (let i = 1; i <= 20; i++) { if (i === 8) await pg.evaluate(() => { V.prova = 1; render(); }); await T('touchMove', 110 + i * 2, 400 - i * 6); await pg.waitForTimeout(16); }
    await pg.waitForTimeout(60); const r = await st();
    v('ridisegno durante il gesto: pagina ferma, icona sotto il dito', r.s === 0 && r.via && vicino(r, 150, 280));
    v('ridisegno rimandato', await pg.evaluate(() => !!tRender));
    await T('touchEnd'); await pg.waitForTimeout(700);
    v('ridisegno eseguito alla fine', await pg.evaluate(() => !tRender && !document.querySelector('.fantasma, .trascinato')));
    await ctx.close();
  }
  { // pagina scorsa, un'icona grande per riga: lo scambio non sposta la pagina
    const { ctx, pg, T, st } = await apri();
    await pg.evaluate(() => { vista.scrollTop = 400; }); await pg.waitForTimeout(300); const s0 = (await st()).s; let fermo = true; const o1 = await pg.evaluate(() => S.ordine.map(o => o.id).join());
    await T('touchStart', 120, 560); await pg.waitForTimeout(600);
    for (let i = 1; i <= 20; i++) { await T('touchMove', 120 + i * 3, 560 - i * 17); await pg.waitForTimeout(60); fermo = fermo && Math.abs((await st()).s - s0) < 2; }
    await T('touchEnd'); await pg.waitForTimeout(600);
    v('scambio con la pagina scorsa: la pagina resta ferma e l\'ordine cambia', fermo && await pg.evaluate(o => S.ordine.map(x => x.id).join() !== o, o1));
    await ctx.close();
  }
  { // bordi
    const { ctx, pg, T, st } = await apri();
    await T('touchStart', 110, 400); await pg.waitForTimeout(520);
    const giu = await pg.evaluate(() => vista.getBoundingClientRect().bottom - 12);
    for (let i = 1; i <= 15; i++) { await T('touchMove', 110, 400 + (giu - 400) * i / 15); await pg.waitForTimeout(16); }
    await pg.waitForTimeout(900);
    v('vicino al bordo la pagina scorre da sola', (await st()).s > 50);
    await T('touchEnd'); await pg.waitForTimeout(500); await ctx.close();
  }
  { // cartella aperta
    const { ctx, pg, T, st } = await apri();
    await pg.evaluate(() => { const c = creaCartella('Prova', ordinePodcast().slice(0, 8)); AZ.apriCart({ dataset: { id: c } }); }); await pg.waitForTimeout(500);
    const r0 = await (await pg.$('#cartella .pann .cel')).boundingBox(), x = r0.x + 40, y = r0.y + 40;
    await T('touchStart', x, y); await pg.waitForTimeout(520);
    v('cartella: scorrimento bloccato', await pg.evaluate(() => !!document.querySelector('#cartella .pann.bloccato')));
    for (let i = 1; i <= 12; i++) { if (i === 5) await pg.evaluate(() => render()); await T('touchMove', x + i * 10, y + i * 4); await pg.waitForTimeout(20); }
    const r = await st(); v('cartella: l\'icona segue il dito', r.via && vicino(r, x + 120, y + 48));
    await T('touchEnd'); await pg.waitForTimeout(700);
    v('cartella: tutto rilasciato', await pg.evaluate(() => !document.querySelector('.bloccato, .fantasma')));
    // tocco nel vuoto: chiude; trascinando o in selezione resta aperta
    const aperta = () => pg.evaluate(() => !!V.cartella && document.querySelector('#cartella').classList.contains('aperto'));
    v('cartella: dopo il trascinamento resta aperta', await aperta());
    const cid = await pg.evaluate(() => V.cartella);
    const pn = await (await pg.$('#cartella .pann')).boundingBox(), sotto = { x: 195, y: pn.y + pn.height + 30 };
    await pg.evaluate(() => { entraSel('cartella', true); aggiornaSel(); }); await pg.touchscreen.tap(sotto.x, sotto.y); await pg.waitForTimeout(400);
    v('cartella: in selezione il tocco nel vuoto non chiude', await aperta() && await pg.evaluate(() => !!V.sel));
    await pg.evaluate(() => fineSel()); await pg.waitForTimeout(700);
    await pg.touchscreen.tap(sotto.x, sotto.y); await pg.waitForTimeout(500);
    v('cartella: tocco sotto il riquadro, si chiude', !(await aperta()) && await pg.evaluate(() => !STRATI.length));
    await pg.evaluate(c => AZ.apriCart({ dataset: { id: c } }), cid); await pg.waitForTimeout(400);
    const ult = await (await pg.$('#cartella .pann .cel:last-child')).boundingBox();
    await pg.touchscreen.tap(pn.x + pn.width - 50, ult.y + ult.height / 2); await pg.waitForTimeout(500);
    v('cartella: tocco nello spazio libero del riquadro, si chiude', !(await aperta()));
    await pg.evaluate(c => AZ.apriCart({ dataset: { id: c } }), cid); await pg.waitForTimeout(400);
    await pg.tap('#cartella .pann .cel'); await pg.waitForTimeout(600);
    v('cartella: tocco su un\'icona apre il podcast', await pg.evaluate(() => V.pila.length === 1 && V.pila[0].tipo === 'podcast'));
    await ctx.close();
  }
  console.log('ERRORI:', err.length ? err.join('\n') : 'nessuno');
  await b.close(); process.exit(ok && !err.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
