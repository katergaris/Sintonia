// Riproduzione intelligente: all'inizio la prossima dello stesso podcast (o la più recente), poi le abitudini
// (dopo cosa, a che ora, preferiti, abbandoni); riga "Poi, in automatico" nella Coda; scelta in Altro.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/intelligente.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'int-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  const P = await pg.evaluate(() => {
    nascondiFoglio(); STRATI = []; foglioAperto = false;
    Lettore.carica = o => { window._caricata = o.id; return Promise.resolve(); };
    const ps = Object.keys(S.podcast).slice(0, 4), ora = Date.now();
    Object.keys(S.ep).forEach(pid => S.ep[pid].forEach((e, i) => { e.ascoltata = false; e.pos = 0; e.archiviata = false; e.dur = 1200; e.data = ora - (i + 1) * 864e5 - ps.indexOf(pid) * 3600e3; S.podcast[pid].imp = {}; }));
    S.coda = []; return ps;
  });
  v('predefinito: A fine coda = Intelligente', await pg.evaluate(() => S.imp.fineCoda === 'intelligente'));
  // ---- senza abitudini: la prossima dello stesso podcast
  const e0 = await pg.evaluate(p => { const e = S.ep[p][1]; ascolta(e.id); return e.id; }, P[0]); await att(200);
  await pg.evaluate(() => (S.corrente && puntata(S.corrente) && (puntata(S.corrente).pos = puntata(S.corrente).dur || 0), Lettore._emetti('fine', {}))); await att(300);
  const dopo0 = await pg.evaluate(() => ({ id: S.corrente, pid: puntata(S.corrente).pid }));
  v('all\'inizio: prossima dello stesso podcast', dopo0.pid === P[0] && dopo0.id !== e0, dopo0);
  v('la scelta automatica non conta come abitudine', await pg.evaluate(() => S.abitudini.a.length === 1));
  // ---- abitudini: dopo P0 di solito P2; a quest'ora P3 (in un'altra fascia P1)
  await pg.evaluate(P => {
    const h = new Date().getHours(), lontana = (h + 12) % 24, q = Date.now() - 864e5, a = S.abitudini.a, f = festivo(new Date());
    for (let i = 0; i < 6; i++) a.push({ p: P[2], h: lontana, f, da: P[0], q });
    for (let i = 0; i < 6; i++) a.push({ p: P[3], h, f, da: '', q });
    for (let i = 0; i < 3; i++) a.push({ p: P[1], h: lontana, f, da: P[3], q });
  }, P);
  await pg.evaluate(p => { ascolta(S.ep[p][3].id); }, P[0]); await att(100);
  await pg.evaluate(() => (S.corrente && puntata(S.corrente) && (puntata(S.corrente).pos = puntata(S.corrente).dur || 0), Lettore._emetti('fine', {}))); await att(300);
  v('dopo il podcast A di solito B: parte B', await pg.evaluate(p => puntata(S.corrente).pid === p, P[2]), await pg.evaluate(() => puntata(S.corrente).pid));
  // interrotta subito: la scelta era sbagliata
  const pidNo = await pg.evaluate(() => puntata(S.corrente).pid);
  await pg.evaluate(p => ascolta(S.ep[p][5].id), P[1]); await att(100);
  v('scelta automatica interrotta subito: segnata come sbagliata', await pg.evaluate(p => S.abitudini.no[p] === 1, pidNo));
  // da un podcast senza "dopo": conta l'ora
  await pg.evaluate(() => (S.corrente && puntata(S.corrente) && (puntata(S.corrente).pos = puntata(S.corrente).dur || 0), Lettore._emetti('fine', {}))); await att(300);
  v('senza un "dopo" abituale: il podcast di quest\'ora', await pg.evaluate(p => puntata(S.corrente).pid === p, P[3]), await pg.evaluate(() => puntata(S.corrente).pid));
  // ---- coda vuota: riga "Poi, in automatico" con il motivo
  await pg.evaluate(() => { S.coda = []; vaiScheda('coda'); }); await att(400); await foto('1-coda');
  v('Coda: "Poi, in automatico" con il motivo', await pg.evaluate(() => /Poi, in automatico/.test(vista.textContent) && !!document.querySelector('.poi-perche') && document.querySelector('.poi-perche').textContent.length > 3), await pg.evaluate(() => vista.textContent.slice(0, 300)));
  await pg.evaluate(() => document.querySelector('[data-a="poiInCoda"]').click()); await att(300);
  v('+ la mette in coda', await pg.evaluate(() => S.coda.length === 1));
  // con la coda piena vince la coda
  const inCoda = await pg.evaluate(() => S.coda[0]);
  await pg.evaluate(() => (S.corrente && puntata(S.corrente) && (puntata(S.corrente).pos = puntata(S.corrente).dur || 0), Lettore._emetti('fine', {}))); await att(300);
  v('con la coda piena parte la coda', await pg.evaluate(id => S.corrente === id, inCoda));
  // ---- Fermati: niente
  await pg.evaluate(() => { S.imp.fineCoda = 'ferma'; S.coda = []; }); await pg.evaluate(() => (S.corrente && puntata(S.corrente) && (puntata(S.corrente).pos = puntata(S.corrente).dur || 0), Lettore._emetti('fine', {}))); await att(300);
  v('"Fermati": si ferma', await pg.evaluate(() => !playing));
  // ---- Altro: tre scelte
  await pg.evaluate(() => { S.imp.fineCoda = 'intelligente'; vaiScheda('altro'); document.querySelector('[data-a="fineCoda"]').scrollIntoView({ block: 'center' }); }); await att(400); await foto('2-altro');
  v('Altro: Fermati · Podcast · Intelligente', await pg.evaluate(() => [...document.querySelectorAll('[data-a="fineCoda"]')].map(x => x.textContent).join() === 'Fermati,Podcast,Intelligente'));
  v('le tre scelte entrano nella riga', await pg.evaluate(() => { const r = document.querySelector('[data-a="fineCoda"]').closest('.voce'); return r.scrollWidth <= r.clientWidth + 1; }));
  v('copia completa: abitudini incluse', await pg.evaluate(() => { let c; Scarichi.salvaFile = (n, t, x) => { c = JSON.parse(x); return Promise.resolve({}); }; esportaCopia(); return !!(c && c.stato.abitudini && c.stato.abitudini.a.length > 10); }));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
