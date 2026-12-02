// Pagina Download: eliminare una puntata scaricata dal cestino e dal foglio; la puntata resta in elenco e in coda.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/download.js [schermata.png]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1')); const err = []; pg.on('pageerror', e => err.push(e.message));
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
  // app chiusa durante i download: al ritorno uno è finito, uno è ancora in corso, uno è di un podcast tolto
  const due = await pg.evaluate(() => { const l = Object.values(S.ep).flat().filter(e => !e.file); return [l[0].id, l[1].id]; });
  await pg.addInitScript(d => { window._dlStato = { finiti: [{ id: d[0], file: '/finto/a.mp3', bytes: 5e6 }, { id: 'esparito', file: '/finto/b.mp3', bytes: 1 }], inCorso: [d[1]] }; }, due);
  await pg.reload(); await pg.waitForTimeout(900);
  v('finita ad app chiusa: risulta scaricata', await pg.evaluate(d => puntata(d[0]).file === '/finto/a.mp3' && puntata(d[0]).fileBytes === 5e6, due));
  await pg.evaluate(() => vaiScheda('download')); await pg.waitForTimeout(200);
  v('ancora in corso: mostrata In attesa', await pg.evaluate(d => /In attesa/.test(document.querySelector('[data-dlt="' + d[1] + '"]').textContent), due));
  await pg.evaluate(d => dlEvento({ id: d[1], letti: 5e6, totale: 1e7 }), due);
  v('riparte: percentuale', await pg.evaluate(d => /50%/.test(document.querySelector('[data-dlt="' + d[1] + '"]').textContent), due));
  await pg.evaluate(d => dlEvento({ id: d[1], attesa: true }), due);
  v('rete caduta: di nuovo In attesa, non annullata', await pg.evaluate(d => /In attesa/.test(document.querySelector('[data-dlt="' + d[1] + '"]').textContent) && !!S.dl[d[1]], due));
  await pg.waitForTimeout(2200);
  v('registrate alla parte nativa (anche quella del podcast tolto)', await pg.evaluate(d => _registrati.includes(d[0]) && _registrati.includes('esparito'), due));
  v('automatico con Solo Wi-Fi: lo chiede anche alla parte nativa; a mano no', await pg.evaluate(() => {
    const l = Object.values(S.ep).flat().filter(e => !e.file && !S.dl[e.id]), o = Scarichi.scarica, w = []; Scarichi.scarica = (...a) => { w.push(!!a[4]); };
    S.imp.soloWifi = true; scarica(l[0], true); scarica(l[1]); Scarichi.scarica = o; return w.join() === 'true,false'; }));
  console.log('ERRORI:', err.length ? err.join('\n') : 'nessuno');
  await b.close(); process.exit(ok && !err.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
