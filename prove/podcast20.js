// Podcasting 2.0 di base: persone, "Sostieni il podcast", stagioni (anche podcast:season con nome), trascrizioni lette.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/podcast20.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'p20-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.route(/example\.com\/a\.jpg/, r => r.fulfill({ status: 404, body: '' }));
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(600);
  const pid = await pg.evaluate(() => iscrivi('http://127.0.0.1:8765/prove/dati/feed-p20.xml'));
  const p = await pg.evaluate(pid => S.podcast[pid], pid);
  v('sostieni: solo indirizzi http(s)', p.sostieni.length === 1 && p.sostieni[0].url === 'https://example.com/sostieni' && p.sostieni[0].testo === 'Offrici un caffè', p.sostieni);
  v('conduttore del podcast', p.persone.length === 1 && p.persone[0].n === 'Persona A' && p.persone[0].ruolo === 'host');
  const ep = await pg.evaluate(pid => S.ep[pid].map(e => ({ t: e.titolo, s: e.stagione, sn: e.stagioneNome, n: e.numero, pe: e.persone, tr: e.trascr })), pid);
  const e2 = ep.find(e => /Seconda/.test(e.t));
  v('podcast:season con nome e podcast:episode', e2.s === 2 && e2.sn === 'Il ritorno' && e2.n === 1, e2);
  v('ospite della puntata', e2.pe.length === 1 && e2.pe[0].n === 'Persona B' && e2.pe[0].ruolo === 'guest');
  v('trascrizione letta (per la scheda Testo)', e2.tr.length === 1 && e2.tr[0].tipo === 'text/vtt');
  await pg.evaluate(pid => apri({ tipo: 'podcast', id: pid }), pid); await att(500); await foto('1-podcast');
  v('pagina: persona e tasto Sostieni', await pg.evaluate(() => /Persona A/.test(document.querySelector('.persone').textContent) && !!document.querySelector('.sostieni-pod a[href="https://example.com/sostieni"][target="_blank"]')));
  v('immagine rotta della persona: resta l\'iniziale', await pg.evaluate(() => !document.querySelector('.persone img') && document.querySelector('.persone .av i').textContent === 'P'));
  v('divisori per stagione', await pg.evaluate(() => [...document.querySelectorAll('h4.stagione')].map(x => x.textContent).join('|')) === 'Stagione 2 · Il ritorno|Stagione 1', await pg.evaluate(() => [...document.querySelectorAll('h4.stagione')].map(x => x.textContent)));
  // lettore, scheda Note: ospite e stagione
  await pg.evaluate(pid => { Lettore.carica = () => Promise.resolve(); const e = S.ep[pid].find(e => e.stagione === 2); ascolta(e.id); AZ.apriLettore(); V.lt = 'note'; renderLettore(); }, pid); await att(500); await foto('2-note');
  v('note: stagione, numero, ospite e sostieni', await pg.evaluate(() => { const c = document.querySelector('#lt-corpo'); return /Stagione 2 · Il ritorno · Puntata 1/.test(c.textContent) && /Persona B/.test(c.textContent) && /Ospite/.test(c.textContent) && !!c.querySelector('.sostieni-pod'); }));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
