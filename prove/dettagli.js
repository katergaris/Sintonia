// Musica, fase B (modello Auxio): tipi di album, pagina artista per tipo, brani con più artisti, proprietà e condivisione.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/dettagli.js [cartella-schermate]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  await pg.addInitScript(() => {
    localStorage.setItem('sintonia-avvio', '1');
    const l = []; let id = 1;
    const alb = (nome, art, n, dur, ai, artBrano) => { for (let t = 1; t <= n; t++) l.push({ id: id++, titolo: nome + ' ' + t, artista: artBrano ? artBrano(t) : art, album: nome, albumId: ai, dur, traccia: t, anno: 2000 + ai % 20, cartella: 'Music/' + art + '/' + nome, aggiunto: id }); };
    alb('Grande disco', 'Artista A', 10, 240, 1);
    alb('Piccolo', 'Artista A', 5, 200, 2);
    alb('Uno solo', 'Artista A', 2, 200, 3);
    alb('Live a Roma', 'Artista A', 8, 300, 4);
    alb('Collaborazioni', 'Artista C', 8, 240, 5, t => t === 2 ? 'Artista C feat. Artista A' : t === 3 ? 'Artista C; Artista D' : 'Artista C');
    alb('Bookends', 'Simon & Garfunkel', 6, 300, 6);
    window._musicaFinta = l;
  });
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'det-' + n + '.png') }) : null;
  const clic = s => pg.evaluate(s => document.querySelector(s).click(), s);
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(700);
  await pg.evaluate(() => { S.imp.sezione = 'musica'; vaiScheda('libreria'); });
  await pg.waitForSelector('.mus-alb .alb');

  v('tipi dedotti: Album, EP, Singolo, Live', await pg.evaluate(() => ['1', '2', '3', '4'].map(k => tipoAlbum(M.album[k])).join() === 'album,ep,singolo,live'), await pg.evaluate(() => ['1', '2', '3', '4'].map(k => tipoAlbum(M.album[k]))));
  await pg.evaluate(() => { S.musicaAlb[M.album['1'].k0] = { tipo: 'compilation' }; });
  v('tipo dai cataloghi vince sulla deduzione', await pg.evaluate(() => tipoAlbum(M.album['1']) === 'compilation'));
  await pg.evaluate(() => { delete S.musicaAlb[M.album['1'].k0]; });
  v('tipo da MusicBrainz e da Deezer', await pg.evaluate(() => tipoMb({ 'primary-type': 'Album', 'secondary-types': ['Live'] }) === 'live' && tipoMb({ 'primary-type': 'EP' }) === 'ep' && relDeezer({ id: 1, title: 'x', record_type: 'single' }, []).tipo === 'singolo'));
  await clic('.alb[data-v="2"]'); await att();
  v('pagina dell\'album: etichetta EP sopra il nome', await pg.evaluate(() => document.querySelector('.mus-tipo').textContent === 'EP'));
  await foto('1-ep');
  await clic('.mus-art'); await att(400);
  v('pagina dell\'artista: Album, EP, Singolo, Live, Compare in', await pg.evaluate(() => [...document.querySelectorAll('#vista h3.sez')].map(h => h.textContent).join('|') === 'Album|EP|Singolo|Live|Compare in|Brani'), await pg.evaluate(() => [...document.querySelectorAll('#vista h3.sez')].map(h => h.textContent)));
  v('…"Compare in" con l\'album di Artista C (feat.)', await pg.evaluate(() => /Collaborazioni/.test([...document.querySelectorAll('#vista .mus-alb')].pop().textContent)));
  await foto('2-artista');
  await clic('[data-a="musSu"]'); await att(); await clic('[data-a="musSu"]'); await att();

  // più artisti
  v('feat. e ; dividono: Artista D esiste, Artista A ha il brano in collaborazione', await pg.evaluate(() => !!M.artisti['artista d'] && M.artisti['artista a'].brani.some(b => b.titolo === 'Collaborazioni 2') && M.artisti['artista c'].brani.length === 8));
  v('"Simon & Garfunkel" resta intero (& non scelto)', await pg.evaluate(() => !!M.artisti['simon & garfunkel'] && !M.artisti['simon']));
  await clic('[data-a="musFiltro"][data-v="brani"]'); await att(400);
  await pg.evaluate(() => { const r = [...document.querySelectorAll('.riga.mus')].find(x => /Collaborazioni 3/.test(x.textContent)); r.querySelector('[data-a="musAltro"]').click(); }); await att(300);
  await clic('#foglio [data-a="musArtisti"]'); await att(400);
  v('brano con due artisti: "Vai all\'artista" chiede quale', await pg.evaluate(() => [...document.querySelectorAll('#foglio [data-a="musApri"][data-t="artista"]')].map(x => x.dataset.v).join() === 'artista c,artista d'));
  await foto('3-artisti');
  await pg.evaluate(() => chiudiFoglio()); await att(300);
  // proprietà e condividi
  await pg.evaluate(() => document.querySelector('.riga.mus [data-a="musAltro"]').click()); await att(300);
  await clic('#foglio [data-a="musProprieta"]'); await att(500);
  v('Proprietà: percorso, formato, dimensione, bitrate, frequenza', await pg.evaluate(() => { const t = document.querySelector('#prop-m').textContent; return /Music\/prova/.test(t) && /MP3/.test(t) && /4 MB/.test(t) && /320 kbps/.test(t) && /44,1 kHz/.test(t); }), await pg.evaluate(() => document.querySelector('#prop-m').textContent));
  await foto('4-proprieta');
  await pg.evaluate(() => chiudiFoglio()); await att(300);
  await pg.evaluate(() => document.querySelector('.riga.mus [data-a="musAltro"]').click()); await att(300);
  await clic('#foglio [data-a="musCondividi"]'); await att(400);
  v('Condividi: passato alla parte nativa', await pg.evaluate(() => !!window._condiviso));
  // separatori: aggiungere &
  await clic('#schede [data-v="altro"]'); await att(300);
  await clic('[data-a="musSepScelta"]'); await att(300);
  await clic('#foglio [data-a="musSepV"][data-v="&"]'); await att(400);
  v('separatore & scelto: Simon e Garfunkel divisi', await pg.evaluate(() => !!M.artisti['simon'] && !!M.artisti['garfunkel']));
  await clic('#foglio [data-a="musSepV"][data-v="&"]'); await att(300);
  v('tolto di nuovo: intero', await pg.evaluate(() => !!M.artisti['simon & garfunkel']));

  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
