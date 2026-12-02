// Puntate nuove come Pocket Casts: niente novità all'iscrizione, pallino per le uscite successive, 14 giorni.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/nuove.js
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const pg = await b.newPage({ locale: 'it-IT', viewport: { width: 390, height: 844 } }); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c) => { console.log((c ? 'OK   ' : 'NO   ') + n); ok = ok && c; };
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  await pg.evaluate(() => { nascondiFoglio(); STRATI = []; render(); });
  v('dopo l\'importazione nessuna novità', await pg.evaluate(() => tutteNuove().length === 0 && !document.querySelector('#griglia .badge') && !document.querySelector('#schede em')));
  // esce una puntata nuova: pallino sul podcast e voce in Novità
  const r = await pg.evaluate(() => {
    var p = Object.values(S.podcast)[0];
    var nuove = [{ guid: 'nuovissima', titolo: 'Puntata appena uscita', data: Date.now(), dur: 60, url: 'http://127.0.0.1:8765/prove/dati/a1.wav', tipo: 'audio/wav', bytes: 1, img: '', note: '', capitoli: '' }]
      .concat(S.ep[p.id].map(e => ({ guid: e.guid, titolo: e.titolo, data: e.data, dur: e.dur, url: e.url, tipo: e.tipo, bytes: e.bytes, img: e.img, note: e.note, capitoli: '' })));
    var agg = unisciPuntate(p.id, nuove, false); render();
    return { agg: agg.length, novita: tutteNuove().length, pallini: document.querySelectorAll('#griglia .badge.s').length, pid: p.id };
  });
  v('una puntata uscita dopo l\'iscrizione è nuova', r.agg === 1 && r.novita === 1);
  v('pallino sulla copertina (predefinito)', r.pallini === 1);
  // ascoltata → il pallino sparisce
  v('ascoltata: il pallino sparisce', await pg.evaluate(pid => { segnaAscoltata(tutteNuove()[0], true); render(); return !document.querySelector('#griglia .badge') && tutteNuove().length === 0; }, r.pid));
  // più vecchia di 14 giorni: non è più nuova
  v('dopo 14 giorni non è più nuova', await pg.evaluate(() => { var e = Object.values(S.ep)[1][0]; e.nuova = true; e.ascoltata = false; e.data = Date.now() - 15 * 864e5; return !eNuova(e); }));
  // sistemazione dei dati importati con le build precedenti
  await pg.evaluate(() => { var e = Object.values(S.ep)[2][0]; e.nuova = true; e.ascoltata = false; e.data = Date.now() - 864e5; Object.values(S.podcast)[2].aggiunto = Date.now(); S.imp.sistemaNuove1 = false; salvaPodcast(e.pid); salvaStato(); });
  await pg.waitForTimeout(800);
  await pg.reload(); await pg.waitForTimeout(800);
  v('i "nuovi" importati prima vengono sistemati', await pg.evaluate(() => tutteNuove().length === 0 && S.imp.sistemaNuove1 === true));
  console.log('ERRORI:', err.join('; ') || 'nessuno');
  await b.close();
  process.exit(ok && !err.length ? 0 : 1);
})();
