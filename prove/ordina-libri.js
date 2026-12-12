// Audiolibri: librerie separate (telefono / Audiobookshelf), ordinamenti, preferiti fissati in alto.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/ordina-libri.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'ord-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  const clic = sel => pg.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('manca ' + s); e.click(); }, sel);
  const titoli = () => pg.evaluate(() => [...document.querySelectorAll('#vista .lib-c b')].map(x => x.textContent));
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(800);
  await pg.evaluate(() => {
    const L = (id, src, titolo, autore, extra) => Object.assign({ id, src, titolo, autore, file: [{ uri: 'x', nome: titolo + '.mp3', dur: 1000 }], pos: { i: 0, t: 0 }, gruppo: 'nuovo', aggiunto: 0, ultimo: 0, segni: [] }, extra);
    S.cartLibri = [{ uri: 'content://A', nome: 'Audiolibri', modo: 'cartelle' }];
    S.absSrv = { url: 'http://abs.prova', utente: 'utenteA', acc: 'a', ref: 'r', err: '', librerie: [], escluse: {}, ultima: Date.now() };
    S.libri = {
      bt1: L('bt1', 'tel', 'Bosco', 'Autore B', { aggiunto: 3 }),
      bt2: L('bt2', 'tel', 'Albero', 'Autore C', { aggiunto: 1 }),
      bt3: L('bt3', 'tel', 'Cielo', 'Autore A', { aggiunto: 2 }),
      ba1: L('ba1', 'abs', 'Remoto Uno', 'Autore R', { abs: { item: 'I1' }, anno: '2001' }),
      ba2: L('ba2', 'abs', 'Remoto Due', 'Autore R', { abs: { item: 'I2' }, anno: '2020' })
    };
    S.imp.libVista = 'griglia'; S.imp.sezione = 'libri'; Abs.aggiorna = () => Promise.resolve(); vaiScheda('libreria');
  });
  await att(500); await foto('1-telefono');
  v('due schede: Sul telefono e Audiobookshelf', await pg.evaluate(() => [...document.querySelectorAll('.lib-fonti [data-a="libFonte"]')].map(x => x.dataset.v).join() === 'tel,abs'));
  v('scheda Telefono: solo i libri del telefono', JSON.stringify((await titoli()).sort()) === JSON.stringify(['Albero', 'Bosco', 'Cielo']), await titoli());
  v('automatico: da iniziare per autore', JSON.stringify(await titoli()) === JSON.stringify(['Cielo', 'Bosco', 'Albero']), await titoli());
  await clic('[data-a="libFonte"][data-v="abs"]'); await att(300); await foto('2-abs');
  v('scheda Audiobookshelf: solo i libri del server', JSON.stringify((await titoli()).sort()) === JSON.stringify(['Remoto Due', 'Remoto Uno']), await titoli());
  v('scelta ricordata', await pg.evaluate(() => S.imp.libFonte === 'abs'));
  await clic('[data-a="libOrdina"]'); await att(400); await foto('3-ordina');
  v('foglio Ordina: 9 criteri, Automatico scelto', await pg.evaluate(() => document.querySelectorAll('#foglio [data-a="libOrdV"]').length === 9 && !!document.querySelector('#foglio [data-k="auto"] .dx')));
  await clic('#foglio [data-a="libOrdV"][data-k="anno"]'); await att(500);
  v('anno di pubblicazione: prima il più recente', JSON.stringify(await titoli()) === JSON.stringify(['Remoto Due', 'Remoto Uno']), await titoli());
  await clic('[data-a="libFonte"][data-v="tel"]'); await att(300);
  await clic('[data-a="libOrdina"]'); await att(400);
  await clic('#foglio [data-a="libOrdV"][data-k="titolo"]'); await att(500);
  v('titolo: A-Z', JSON.stringify(await titoli()) === JSON.stringify(['Albero', 'Bosco', 'Cielo']), await titoli());
  await clic('[data-a="libOrdina"]'); await att(400);
  await clic('#foglio [data-a="libOrdDir"][data-v="giu"]'); await att(500);
  v('titolo decrescente: Z-A', JSON.stringify(await titoli()) === JSON.stringify(['Cielo', 'Bosco', 'Albero']), await titoli());
  await clic('[data-a="libOrdina"]'); await att(400);
  await clic('#foglio [data-a="libOrdV"][data-k="aggiunti"]'); await att(500);
  v('data di aggiunta: prima l\'ultimo aggiunto', JSON.stringify(await titoli()) === JSON.stringify(['Bosco', 'Cielo', 'Albero']), await titoli());
  // preferiti
  await clic('.lib-c[data-id="bt2"] [data-a="libMenu"]'); await att(400);
  v('menu: Fissa tra i preferiti', await pg.evaluate(() => /Fissa tra i preferiti/.test(document.querySelector('#foglio [data-a="libPref"]').textContent)));
  await clic('#foglio [data-a="libPref"]'); await att(500); await foto('4-preferiti');
  v('preferito in alto, sezione Preferiti, non ripetuto sotto', await pg.evaluate(() => {
    const h = [...document.querySelectorAll('#vista h3.sez')].map(x => x.textContent);
    return /^Preferiti · 1/.test(h[0]) && document.querySelectorAll('#vista .lib-c[data-id="bt2"]').length === 1;
  }) && (await titoli())[0] === 'Albero', await titoli());
  await clic('.lib-c[data-id="bt2"] [data-a="libMenu"]'); await att(400);
  await clic('#foglio [data-a="libPref"]'); await att(500);
  v('tolto dai preferiti', await pg.evaluate(() => !S.libri.bt2.pref && !/Preferiti/.test(document.querySelector('#vista').textContent)));
  console.log('ERRORI:', err.join('; ') || 'nessuno');
  console.log(ok && !err.length ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close();
  process.exit(ok && !err.length ? 0 : 1);
})();
