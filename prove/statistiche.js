// Statistiche: dati del servizio nativo (finti) sommati per giorno, podcast e sezione; pagina in Altro; copia completa.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/statistiche.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'stat-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  const ids = await pg.evaluate(() => { nascondiFoglio(); STRATI = []; foglioAperto = false; const ps = Object.values(S.podcast); return [S.ep[ps[0].id][0].id, S.ep[ps[1].id][0].id, ps[0].id, ps[1].id]; });
  await pg.evaluate(ids => {
    const g = giornoDi(Date.now()), ieri = giornoDi(Date.now() - 864e5);
    window._statNative = [
      { giorno: g, id: ids[0], audio: 3600, vero: 2400 },     // 1 h di audio in 40 min (velocità 1,5)
      { giorno: ieri, id: ids[1], audio: 1200, vero: 1200 },
      { giorno: g, id: 'r123', audio: 900, vero: 900 },
      { giorno: g, id: 'm55', audio: 600, vero: 600 },
      { giorno: g, id: 'eSparita', audio: 300, vero: 300 }    // puntata non più in libreria: conta nei totali, non nei podcast
    ];
  }, ids);
  await pg.evaluate(() => vaiScheda('altro')); await att(300);
  await pg.evaluate(() => document.querySelector('[data-a="statistiche"]').click()); await att(600); await foto('1-pagina');
  const st = await pg.evaluate(() => S.stat);
  v('sezioni: podcast 3900 s veri, radio 900, musica 600', st.s.podcast.v === 2400 + 1200 + 300 && st.s.radio.v === 900 && st.s.musica.v === 600, st.s);
  v('per podcast: solo quelli in libreria', st.p[ids[2]].v === 2400 && st.p[ids[3]].v === 1200 && Object.keys(st.p).length === 2, st.p);
  v('pagina: totale 1 h 30 min', await pg.evaluate(() => /1 h 30 min/.test(document.querySelector('.stat-big b').textContent)), await pg.evaluate(() => document.querySelector('.stat-big b').textContent));
  v('tempo risparmiato: 20 min', await pg.evaluate(() => [...document.querySelectorAll('.voce')].some(x => /Velocità e silenzi/.test(x.textContent) && /20 min/.test(x.textContent))));
  v('7 barre, oggi la più alta', await pg.evaluate(() => { const b = [...document.querySelectorAll('.stat-barre i')].map(x => parseFloat(x.style.height)); return b.length === 7 && b[6] === 100 && b[5] > 0; }));
  v('podcast più ascoltati in ordine', await pg.evaluate(ids => [...document.querySelectorAll('.riga[data-a="apriPod"]')].map(x => x.dataset.id).join() === [ids[2], ids[3]].join(), ids));
  v('i dati letti non si contano due volte', await pg.evaluate(() => raccogliStatistiche().then(c => !c && S.stat.s.podcast.v === 3900)));
  // la riga in Altro mostra il totale
  await pg.evaluate(() => { V.pila = []; vaiScheda('altro'); }); await att(300);
  v('Altro: riga Statistiche col totale', await pg.evaluate(() => /1 h 30 min/.test(document.querySelector('[data-a="statistiche"]').textContent)));
  v('copia completa: statistiche incluse', await pg.evaluate(() => { let c; Scarichi.salvaFile = (n, t, x) => { c = JSON.parse(x); return Promise.resolve({}); }; esportaCopia(); return !!(c && c.stato.stat && c.stato.stat.s.radio.v === 900); }));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
