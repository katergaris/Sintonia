// Pagina Download: eliminare una puntata scaricata dal cestino e dal foglio; la puntata resta in elenco e in coda.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/download.js [schermata.png]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c) => { console.log((c ? 'OK   ' : 'NO   ') + n); ok = ok && c; };
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  await pg.evaluate(() => { nascondiFoglio(); STRATI = []; foglioAperto = false; Object.values(S.ep).flat().slice(0, 3).forEach(e => { scarica(e); inCoda(e.id, 'fondo'); }); vaiScheda('download'); });
  await pg.waitForFunction(() => scaricate().length === 3, null, { timeout: 8000 }); await pg.waitForTimeout(300);
  if (process.argv[2]) await pg.screenshot({ path: process.argv[2] });
  const righe = () => pg.evaluate(() => document.querySelectorAll('.gruppo .riga').length);
  const id = await pg.evaluate(() => document.querySelector('.gruppo .riga [data-a="dl"]').dataset.id);
  await pg.tap('.gruppo .riga [data-a="dl"]'); await pg.waitForTimeout(450);
  v('cestino: chiede conferma, niente foglio della puntata', await pg.evaluate(() => /Eliminare il file/.test(document.querySelector('#foglio h2').textContent)));
  await pg.tap('#foglio [data-a="confNo"]'); await pg.waitForTimeout(450);
  v('Annulla non elimina', await righe() === 3);
  await pg.tap('.gruppo .riga [data-a="dl"]'); await pg.waitForTimeout(450); await pg.tap('#foglio [data-a="confSi"]'); await pg.waitForTimeout(500);
  v('Elimina: riga sparita', await righe() === 2);
  v('la puntata resta, in coda e non archiviata', await pg.evaluate(id => { const e = puntata(id); return e && !e.file && !e.archiviata && !e.ascoltata && S.coda.includes(id); }, id));
  await pg.tap('.gruppo .riga .t'); await pg.waitForTimeout(450); await pg.tap('#foglio [data-a="dl"]'); await pg.waitForTimeout(550); await pg.tap('#foglio [data-a="confSi"]'); await pg.waitForTimeout(500);
  v('anche dal foglio della puntata', await righe() === 1);
  await pg.waitForTimeout(600); await pg.reload(); await pg.waitForTimeout(700);
  v('dopo il riavvio resta eliminata', await pg.evaluate(id => !puntata(id).file && scaricate().length === 1, id));
  console.log('ERRORI:', err.length ? err.join('\n') : 'nessuno');
  await b.close(); process.exit(ok && !err.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
