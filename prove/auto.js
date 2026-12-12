// Android Auto: libreria scritta per il servizio (coda, novità, scaricate, podcast, radio, audiolibri) e adozione
// di quello che è partito in auto tornando nell'app.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/auto.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  const ids = await pg.evaluate(() => {
    nascondiFoglio(); STRATI = []; foglioAperto = false; Lettore.carica = () => Promise.resolve();
    const ps = Object.keys(S.podcast), a = S.ep[ps[0]][0], b2 = S.ep[ps[1]][0];
    S.coda = [b2.id]; a.file = '/dati/a.mp3'; a.fileData = Date.now();
    S.radio.rA = { id: 'rA', titolo: 'Radio A', url: 'http://x/r', img: 'http://x/r.png' }; S.ordineR = [{ t: 'p', id: 'rA', dim: '1' }];
    S.libri.bL = { id: 'bL', src: 'tel', titolo: 'Libro A', autore: 'Autore A', file: [{ uri: 'content://x/1.mp3', nome: 'Uno' }, { uri: 'content://x/2.mp3', nome: 'Due' }], pos: { i: 1, t: 30 }, gruppo: 'corrente', ultimo: Date.now(), segni: [] };
    ascolta(a.id); scriviAutoOra(); return [a.id, b2.id, ps[0]];
  });
  const d = await pg.evaluate(() => window._auto);
  v('nomi nella lingua dell\'app', d && d.t.coda === 'Coda' && d.t.libri === 'Audiolibri', d && d.t);
  v('coda: in ascolto e poi la coda', d.coda.join() === [ids[0], ids[1]].join(), d.coda);
  v('scaricate: con il file sul telefono', d.scaricate[0] === ids[0] && d.ep[ids[0]].url === '/dati/a.mp3');
  v('podcast con le puntate', d.podcast.length >= 3 && d.podcast[0].ep.length > 0);
  v('radio preferita e libro con i file e la posizione', d.radio[0].id === 'rA' && d.libri[0].id === 'bL' && d.libri[0].file.length === 2 && d.libri[0].i === 1 && d.libri[0].pos === 30);
  v('copertine solo da internet (l\'auto non legge i file dell\'app)', Object.values(d.ep).every(e => !e.img || /^https?:/.test(e.img)));
  // non si riscrive se non cambia niente
  await pg.evaluate(() => { window._auto = null; scriviAutoOra(); });
  v('senza cambiamenti: nessuna nuova scrittura', await pg.evaluate(() => window._auto === null));
  // tornando nell'app: in auto è partita un'altra puntata
  const altro = await pg.evaluate(p => S.ep[p][3].id, ids[2]);
  await pg.evaluate(id => adottaNativo({ pronto: true, id, playing: true, vuole: true, pos: 42 }), altro);
  v('adottata la puntata partita in auto', await pg.evaluate(id => S.corrente === id && puntata(id).pos === 42 && playing && !altroOra(), altro));
  await pg.evaluate(() => adottaNativo({ pronto: true, id: 'rA', playing: true, vuole: true }));
  v('adottata la radio', await pg.evaluate(() => S.radioOra === 'rA'));
  await pg.evaluate(() => adottaNativo({ pronto: true, id: 'bL:0', playing: true, vuole: true, pos: 5 }));
  v('adottato il libro', await pg.evaluate(() => S.libroOra === 'bL' && !S.radioOra && S.libri.bL.pos.i === 0));
  v('in pausa non si adotta niente', await pg.evaluate(id => !adottaNativo({ pronto: true, id, playing: false, vuole: false }), altro));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
