// Ricerca in tutte le puntate: titoli, note e trascrizioni salvate; risultati prima dei podcast nuovi; salto al punto.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/ricerca.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'ric-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.route(/itunes\.apple\.com\/search/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ results: [{ feedUrl: 'http://x/f', collectionName: 'Podcast Nuovo A', artistName: 'B' }] }) }));
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  const ids = await pg.evaluate(() => {
    nascondiFoglio(); STRATI = []; foglioAperto = false; Lettore.carica = o => { window._carica = o; return Promise.resolve(); };
    const ps = Object.keys(S.podcast), a = S.ep[ps[0]][0], b2 = S.ep[ps[1]][0], c = S.ep[ps[2]][0];
    a.titolo = 'Le barche a vela del Tirreno'; b2.note = '<p>Parliamo di <b>barche</b> antiche e di porti.</p>';
    c.trascr = [{ url: 'http://x/t.vtt', tipo: 'text/vtt' }];
    DB.scrivi('tr:' + c.id, [{ t: 0, f: 10, x: 'Introduzione', s: '' }, { t: 95, f: 110, x: 'Poi arrivano le barche dei pescatori al tramonto', s: '' }]);
    return [a.id, b2.id, c.id];
  });
  await att(300);
  await pg.evaluate(() => apri({ tipo: 'cerca' })); await att(400);
  await pg.fill('#campo-cerca', 'barche'); await att(1500); await foto('1-risultati');
  const r = await pg.evaluate(() => (V.cerca.loc || []).map(x => x.e.id + ':' + x.dove + ':' + (x.t == null ? '' : x.t)));
  v('tre risultati: titolo, trascrizione, note (in quest\'ordine)', r.length === 3 && r[0] === ids[0] + ':titolo:' && r[1] === ids[2] + ':testo:95' && r[2] === ids[1] + ':note:', r);
  v('prima le tue puntate, poi i podcast nuovi', await pg.evaluate(() => { const h = [...document.querySelectorAll('#ris h3.sez')].map(x => x.textContent); return /Nelle tue puntate · 3/.test(h[0]) && /Nuovi podcast/.test(h[1]); }));
  v('parola evidenziata e tempo nella trascrizione', await pg.evaluate(() => document.querySelectorAll('#ris mark').length >= 3 && /1:35/.test(document.querySelector('.loc-x em').textContent)));
  await pg.evaluate(() => document.querySelector('[data-a="locVai"][data-i="1"]').click()); await att(500);
  v('tocco sul risultato della trascrizione: parte da 1:35', await pg.evaluate(id => window._carica && window._carica.id === id && window._carica.pos === 95, ids[2]), await pg.evaluate(() => window._carica));
  await pg.evaluate(() => AZ.chiudiLettore()); await att(300);
  await pg.evaluate(() => document.querySelector('[data-a="locVai"][data-i="2"]').click()); await att(500);
  v('tocco sul risultato delle note: foglio della puntata', await pg.evaluate(() => /Parliamo di barche/.test(document.querySelector('#foglio').textContent)));
  await pg.evaluate(() => chiudiFoglio()); await att(300);
  await pg.fill('#campo-cerca', 'ba'); await att(1200);
  v('meno di 3 lettere: niente ricerca locale', await pg.evaluate(() => !document.querySelector('[data-a="locVai"]')));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
