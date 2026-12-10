// Playlist dei podcast dentro la Coda: esempi iniziali, regole (stato, uscita, durata, scaricate, podcast, ordine),
// playlist manuale dal foglio della puntata, Riproduci e Metti in coda, copia completa.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/playlist.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'pl-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  const clic = sel => pg.evaluate(s => document.querySelector(s).click(), sel);
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  // dati noti: durate e date sistemate a mano
  const pids = await pg.evaluate(() => {
    nascondiFoglio(); STRATI = []; foglioAperto = false; Lettore.carica = () => Promise.resolve();
    const ps = Object.keys(S.podcast).slice(0, 2), ora = Date.now();
    ps.forEach((pid, j) => S.ep[pid].forEach((e, i) => { e.dur = (10 + i * 10) * 60; e.data = ora - (i * 2 + j) * 864e5; e.ascoltata = false; e.pos = 0; e.archiviata = false; e.file = ''; }));
    Object.keys(S.podcast).slice(2).forEach(pid => S.ep[pid].forEach(e => { e.ascoltata = true; }));
    return ps;
  });
  await pg.evaluate(() => vaiScheda('coda')); await att(300);
  v('Coda: tasto Playlist', await pg.evaluate(() => !!document.querySelector('.testa [data-a="playlist"]')));
  await clic('.testa [data-a="playlist"]'); await att(400); await foto('1-elenco');
  v('due esempi: Brevi e Nuove della settimana', await pg.evaluate(() => [...document.querySelectorAll('[data-a="plApri"] b')].map(x => x.textContent).join('|') === 'Brevi|Nuove della settimana'));
  const brevi = await pg.evaluate(() => S.plOrd[0]);
  const lb = await pg.evaluate(id => plPuntate(id).map(e => e.dur), brevi);
  v('Brevi: solo sotto i 25 minuti, non ascoltate', lb.length > 0 && lb.every(d => d < 25 * 60), lb);
  const ls = await pg.evaluate(id => plPuntate(id).map(e => e.data), await pg.evaluate(() => S.plOrd[1]));
  v('Nuove della settimana: uscite negli ultimi 7 giorni, dalla più recente', ls.length > 0 && ls.every(d => d >= Date.now() - 7 * 864e5) && ls.every((d, i) => !i || ls[i - 1] >= d), ls.length);
  // regole: solo un podcast, più lunghe, solo scaricate
  await pg.evaluate(id => apri({ tipo: 'plRegole', id }), brevi); await att(400); await foto('2-regole');
  await clic('[data-a="plPodcast"]'); await att(300);
  await pg.evaluate(p => document.querySelector('[data-a="plPodV"][data-p="' + p + '"]').click(), pids[1]); await att(200);
  // da "tutti" togliere uno lascia gli altri: si tengono solo il primo
  await pg.evaluate(p => { const r = S.plP[S.plOrd[0]].r; r.pod = [p]; salvaStato(); }, pids[0]);
  v('podcast scelti: solo il primo', await pg.evaluate(id => plPuntate(id).every(e => e.pid === S.plP[id].r.pod[0]), brevi));
  await pg.evaluate(() => AZ.indietro ? AZ.indietro() : history.back()); await att(300);
  await pg.evaluate(id => { V.pila = [{ tipo: 'plRegole', id }]; render(); }, brevi); await att(200);
  await clic('[data-a="plScelta"][data-k="ordine"]'); await att(400);
  await clic('[data-a="plSceltaV"][data-k="ordine"][data-v=\'"lunghe"\']'); await att(400);
  const ll = await pg.evaluate(id => plPuntate(id).map(e => e.dur), brevi);
  v('ordine: più lunghe prima', ll.every((d, i) => !i || ll[i - 1] >= d), ll);
  await pg.evaluate(id => { const e = plPuntate(id)[0]; e.file = 'x.mp3'; }, brevi);
  await clic('[data-a="plScaricate"]'); await att(200);
  v('solo scaricate: una puntata', await pg.evaluate(id => plPuntate(id).length === 1 && S.plP[id].r.scaricate, brevi));
  // playlist manuale dal foglio della puntata
  const eids = await pg.evaluate(p => S.ep[p].slice(0, 3).map(e => e.id), pids[1]);
  await pg.evaluate(id => { V.pila = []; vaiScheda('libreria'); foglioEp(id); }, eids[0]); await att(450); await foto('3-foglio');
  v('foglio della puntata: "Aggiungi a playlist"', await pg.evaluate(() => !!document.querySelector('.azioni [data-a="plDaEp"]')));
  await clic('.azioni [data-a="plDaEp"]'); await att(450);
  await clic('[data-a="plNuovaManEp"]'); await att(600);
  await pg.evaluate(() => { document.querySelector('#campo-t').value = 'Viaggio A'; AZ.testoOk(); }); await att(600);
  const man = await pg.evaluate(() => S.plOrd.find(id => S.plP[id].nome === 'Viaggio A'));
  v('nuova manuale con la puntata dentro', !!man && await pg.evaluate(([id, e]) => S.plP[id].tipo === 'manuale' && S.plP[id].eps.join() === e, [man, eids[0]]));
  await pg.evaluate(e => foglioEp(e), eids[1]); await att(450); await clic('.azioni [data-a="plDaEp"]'); await att(450);
  await pg.evaluate(id => document.querySelector('[data-a="plDaEpV"][data-id="' + id + '"]').click(), man); await att(500);
  v('seconda puntata aggiunta', await pg.evaluate(id => S.plP[id].eps.length === 2, man));
  await pg.evaluate(id => apri({ tipo: 'pl', id }), man); await att(400); await foto('4-manuale');
  v('pagina della manuale: 2 righe con la X', await pg.evaluate(() => document.querySelectorAll('[data-a="plTogli"]').length === 2));
  await pg.evaluate(() => { S.coda = []; S.corrente = null; }); await clic('[data-a="plInCoda"]'); await att(300);
  v('Metti in coda: 2 puntate', await pg.evaluate(e => S.coda.join() === e, eids.slice(0, 2).join()));
  await pg.evaluate(() => { S.coda = ['x1']; }); await clic('[data-a="plRiproduci"]'); await att(300);
  v('Riproduci: parte la prima, la seconda in cima alla coda', await pg.evaluate(e => S.corrente === e[0] && S.coda[0] === e[1], eids));
  await clic('[data-a="plTogli"]'); await att(300);
  v('X: tolta dalla playlist', await pg.evaluate(id => S.plP[id].eps.length === 1, man));
  v('copia completa: playlist incluse', await pg.evaluate(() => { let c; Scarichi.salvaFile = (n, t, x) => { c = JSON.parse(x); return Promise.resolve({}); }; esportaCopia(); return !!(c && c.stato.plP && c.stato.plOrd.length === 3); }));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
