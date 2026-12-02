// Rifiniture: archivia con Annulla completo, Iniziate, cartella larga, tira per aggiornare, lettore trascinato, intestazione fissa.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/rifiniture.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message)); const cdp = await ctx.newCDPSession(pg);
  const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const tira = async (x, y0, y1, passi = 14) => { await T('touchStart', x, y0); for (let i = 1; i <= passi; i++) { await T('touchMove', x, y0 + (y1 - y0) * i / passi); await pg.waitForTimeout(16); } };
  let ok = true; const v = (n, c) => { console.log((c ? 'OK   ' : 'NO   ') + n); ok = ok && c; };
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  await pg.evaluate(() => { nascondiFoglio(); STRATI = []; foglioAperto = false; render(); }); await pg.waitForTimeout(400);
  // cartella larga
  await pg.evaluate(() => { const c = creaCartella('Larga', ordinePodcast().slice(0, 6)); voce('c', c).dim = 'larga'; render(); }); await pg.waitForTimeout(200);
  v('cartella larga: copertine visibili', await pg.evaluate(() => { const l = [...document.querySelectorAll('.in.l .cop')].filter(c => !c.closest('.grappolo')); return l.length >= 2 && l.every(c => c.getBoundingClientRect().height > 40); }));
  // archivia con annulla: coda, nuova e file tornano
  const r = await pg.evaluate(async () => { const e = Object.values(S.ep).flat()[0]; e.file = '/finto'; e.nuova = true; inCoda(e.id, 'fondo'); const f = archiviaLista([e]); const dopo = [e.archiviata, S.coda.includes(e.id), e.file]; f(); await new Promise(x => setTimeout(x, 6500)); return { dopo, poi: [e.archiviata, S.coda.includes(e.id), e.file, e.nuova] }; });
  v('archivia: subito fuori dalla coda, il file resta un attimo', r.dopo[0] && !r.dopo[1] && r.dopo[2] === '/finto');
  v('Annulla rimette coda, file e "nuova"', !r.poi[0] && r.poi[1] && r.poi[2] === '/finto' && r.poi[3]);
  v('senza Annulla il file si elimina', await pg.evaluate(async () => { const e = Object.values(S.ep).flat()[0]; archiviaLista([e]); await new Promise(x => setTimeout(x, 6500)); return !e.file && e.archiviata; }));
  // iniziate
  await pg.evaluate(() => { const l = Object.values(S.ep).flat(); l[8].pos = 40; l[8].suonata = 5; l[12].pos = 60; l[12].suonata = 9; V.filtroNov = 'corso'; vaiScheda('novita'); }); await pg.waitForTimeout(200);
  v('Novità → Iniziate, dall\'ultima ascoltata', await pg.evaluate(() => { const l = Object.values(S.ep).flat(); return [...document.querySelectorAll('#vista .riga')].map(x => x.dataset.ek).join() === [l[12].id, l[8].id].join(); }));
  // tira per aggiornare
  await pg.evaluate(() => { V.filtroNov = 'tutte'; vaiScheda('libreria'); S.imp.ultimoAgg = 0; }); await pg.waitForTimeout(300);
  await tira(200, 200, 260); await T('touchEnd'); await pg.waitForTimeout(400);
  v('tirando poco non aggiorna', await pg.evaluate(() => !S.imp.ultimoAgg && getComputedStyle(document.querySelector('#tira')).opacity === '0'));
  await tira(200, 200, 460); v('tirando compare l\'indicatore', await pg.evaluate(() => +getComputedStyle(document.querySelector('#tira')).opacity > .9 && document.querySelector('#tira').classList.contains('pronto'))); await T('touchEnd');
  await pg.waitForFunction(() => S.imp.ultimoAgg > 0, null, { timeout: 15000 }); await pg.waitForTimeout(500);
  v('tirando aggiorna e l\'indicatore sparisce', await pg.evaluate(() => !V.aggiornando && !document.querySelector('#tira').classList.contains('gira') && getComputedStyle(document.querySelector('#tira')).opacity === '0' && !V.sel));
  // lettore
  await pg.evaluate(() => ascolta(Object.values(S.ep).flat()[5].id)); await pg.waitForTimeout(700); await tira(150, 730, 640, 8); await T('touchEnd'); await pg.waitForTimeout(500);
  v('mini lettore trascinato in su: si apre', await pg.evaluate(() => lettoreAperto() && STRATI.join() === 'lettore'));
  await tira(200, 300, 360); await T('touchEnd'); await pg.waitForTimeout(500); v('trascinato poco: resta aperto al suo posto', await pg.evaluate(() => lettoreAperto() && Math.abs(document.querySelector('#lettore').getBoundingClientRect().top) < 1));
  await tira(200, 300, 560); v('segue il dito', await pg.evaluate(() => document.querySelector('#lettore').getBoundingClientRect().top > 180)); await T('touchEnd'); await pg.waitForTimeout(700);
  v('trascinato giù: chiuso', await pg.evaluate(() => !lettoreAperto() && !STRATI.length && document.querySelector('#lettore').style.transform === ''));
  await pg.evaluate(() => AZ.apriLettore()); await pg.waitForTimeout(500); const bar = await (await pg.$('#lt-barra')).boundingBox(); await tira(bar.x + 60, bar.y + 18, bar.y + 120); await T('touchEnd'); await pg.waitForTimeout(400);
  v('sulla barra del tempo non si trascina', await pg.evaluate(() => lettoreAperto()));
  await pg.evaluate(() => { S.corrente && (puntata(S.corrente).note = '<p>riga</p>'.repeat(120)); AZ.ltScheda({ dataset: { v: 'note' } }); document.querySelector('#lt-corpo').scrollTop = 300; }); await tira(200, 300, 560); await T('touchEnd'); await pg.waitForTimeout(400);
  v('nelle note scorse scorre il testo, non si chiude', await pg.evaluate(() => lettoreAperto())); await pg.evaluate(() => chiudiStrato('lettore')); await pg.waitForTimeout(400);
  // intestazione e note
  await pg.evaluate(() => { vaiScheda('libreria'); S.ordine.forEach(o => { if (o.t === 'p') o.dim = '2'; }); render(); vista.scrollTop = 400; }); await pg.waitForTimeout(300);
  v('intestazione fissa scorrendo', await pg.evaluate(() => Math.abs(document.querySelector('#vista .testa').getBoundingClientRect().top) < 1 && vista.classList.contains('scorsa')));
  v('note senza righe vuote a ripetizione', await pg.evaluate(() => noteSicure('<p>A</p><p>&nbsp;</p><p> </p><p>B</p><br><br><br><br>C').replace(/\s/g, '') === '<p>A</p><p>B</p><br><br>C'));
  console.log('ERRORI:', err.length ? err.join('\n') : 'nessuno');
  await b.close(); process.exit(ok && !err.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
