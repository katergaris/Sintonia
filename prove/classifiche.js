// Cerca vuota: classifiche di Apple per paese e categoria (risposte finte), iscrizione dalla classifica.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/classifiche.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'top-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  const cors = { 'access-control-allow-origin': '*' }, chieste = [];
  const nomi = ['Podcast A', 'Podcast B con un titolo molto lungo che non entra nella riga', 'Podcast C'];
  await pg.route(/itunes\.apple\.com\/\w\w\/rss\/toppodcasts/, r => {
    const u = r.request().url(); chieste.push(u);
    const g = (/genre=(\d+)/.exec(u) || [])[1] || '0';
    const n = g === '1303' ? 1 : 3;
    r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ feed: { entry: Array.from({ length: n }, (_, i) => ({ id: { attributes: { 'im:id': String(100 + i + (g === '1303' ? 50 : 0)) } } })) } }) });
  });
  await pg.route(/itunes\.apple\.com\/lookup/, r => {
    const ids = /id=([\d,]+)/.exec(r.request().url())[1].split(',');
    // l'ordine della risposta non è quello della classifica; uno senza feed
    const res = ids.reverse().map(id => ({ collectionId: +id, collectionName: id === '150' ? 'Comico A' : nomi[+id - 100], artistName: 'Autore B', feedUrl: id === '102' ? undefined : 'http://127.0.0.1:8765/prove/dati/feed-' + id + '.xml', artworkUrl600: '' }));
    r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ results: res }) });
  });
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(600);
  await pg.evaluate(() => apri({ tipo: 'cerca' })); await att(800); await foto('1-tendenza');
  v('classifica del paese (it) senza categoria', chieste.some(u => /\/it\/rss\/toppodcasts\/limit=50\/json/.test(u)), chieste);
  v('in ordine di classifica, senza quelli privi di feed', await pg.evaluate(() => [...document.querySelectorAll('#ris .riga b')].map(x => x.textContent).join('|')) === 'Podcast A|Podcast B con un titolo molto lungo che non entra nella riga');
  v('numeri di posizione', await pg.evaluate(() => [...document.querySelectorAll('.pos-top')].map(x => x.textContent).join() === '1,2'));
  v('16 categorie, "In tendenza" attiva', await pg.evaluate(() => document.querySelectorAll('[data-a="topGen"]').length === 16 && document.querySelector('[data-a="topGen"].on').dataset.v === '0'));
  await pg.evaluate(() => document.querySelector('[data-a="topGen"][data-v="1303"]').click()); await att(600); await foto('2-comicita');
  v('categoria Comicità', chieste.some(u => /genre=1303/.test(u)) && await pg.evaluate(() => /Comico A/.test(document.querySelector('#ris').textContent)));
  await pg.evaluate(() => document.querySelector('[data-a="topGen"][data-v="0"]').click()); await att(300);
  v('tornando a "In tendenza" non si richiede di nuovo', chieste.filter(u => !/genre/.test(u)).length === 1);
  // scrivendo compare la ricerca normale, cancellando tornano le classifiche
  await pg.evaluate(() => { V.cerca.q = 'abc'; V.cerca.ris = []; $('#ris').innerHTML = risCerca(); }); await att(100);
  v('con testo: niente classifiche', await pg.evaluate(() => !document.querySelector('.top-gen')));
  await pg.evaluate(() => { V.cerca.q = ''; $('#ris').innerHTML = risCerca(); }); await att(100);
  v('campo vuoto: classifiche di nuovo', await pg.evaluate(() => !!document.querySelector('.top-gen')));
  v('il tasto + della classifica punta alla lista giusta', await pg.evaluate(() => { const bt = document.querySelector('#ris [data-a="iscriviRis"]'); return bt.dataset.s === 't' && risDa(bt)[+bt.dataset.i].titolo === 'Podcast A'; }));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
