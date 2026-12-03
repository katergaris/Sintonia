// Sincronizzazione tra due telefoni simulati (due contesti del browser) con un Drive finto in memoria.
// Uso: server come per le altre prove, poi NODE_PATH=/tmp/pw/node_modules node prove/sync.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  let drive = null, scritture = 0; const err = [];
  async function telefono(nome) {
    const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
    pg.on('pageerror', e => err.push(nome + ': ' + e.message));
    await pg.exposeFunction('driveLeggi', () => drive && JSON.parse(drive));
    await pg.exposeFunction('driveScrivi', d => { drive = JSON.stringify(d); scritture++; });
    await pg.exposeFunction('driveElimina', () => { drive = null; });
    await pg.goto('http://127.0.0.1:8765/www/index.html'); await pg.waitForTimeout(600);
    await pg.evaluate(() => {
      Remoto.leggi = () => driveLeggi(); Remoto.scrivi = d => driveScrivi(d); Remoto.elimina = () => driveElimina();
      Drive.token = () => Promise.resolve({ token: 'x', email: 'utente.a@example.com' });
    });
    return pg;
  }
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && !!c; };
  const A = await telefono('A'), B = await telefono('B');
  await A.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await A.waitForSelector('text=Importazione finita', { timeout: 20000 });
  const info = await A.evaluate(async () => {
    chiudiFoglio();
    const pids = Object.keys(S.podcast), e1 = S.ep[pids[0]][0], e2 = S.ep[pids[0]][1], e3 = S.ep[pids[1]][0];
    e1.pos = 100; salvaPuntata(e1);
    const c = creaCartella('Mattina', [pids[2], pids[3]]); S.ordine.unshift(S.ordine.splice(S.ordine.findIndex(o => o.id === c), 1)[0]);
    S.coda = [e3.id]; S.imp.vel = 1.5; salvaStato();
    await syncAccendi();
    return { n: pids.length, e1: e1.id, e2: e2.id, e3: e3.id, x: pids[4], ordine: S.ordine.map(o => o.id).join() };
  });
  v('A: primo caricamento su Drive', drive && scritture === 1, scritture);
  const b1 = await B.evaluate(async i => {
    await syncAccendi();
    return { n: Object.keys(S.podcast).length, e1: (puntata(i.e1) || {}).pos, cart: Object.values(S.cartelle).some(c => c.nome === 'Mattina'), coda: S.coda.join(), vel: S.imp.vel, ordine: S.ordine.map(o => o.id).join() };
  }, info);
  v('B: riceve i podcast', b1.n === info.n, b1.n);
  v('B: riceve l\'avanzamento', b1.e1 === 100, b1.e1);
  v('B: riceve cartella, ordine, coda e impostazioni', b1.cart && b1.coda === info.e3 && b1.vel === 1.5 && b1.ordine === info.ordine, b1);
  await B.evaluate(async i => { const e1 = puntata(i.e1), e2 = puntata(i.e2); e1.pos = 200; e2.ascoltata = true; salvaPuntata(e1); await new Promise(r => setTimeout(r, 20)); await sincronizza('prova'); }, info);
  const a2 = await A.evaluate(async i => { await sincronizza('prova'); return { e1: puntata(i.e1).pos, e2: puntata(i.e2).ascoltata }; }, info);
  v('A: riceve le modifiche di B', a2.e1 === 200 && a2.e2 === true, a2);
  await A.evaluate(async i => { disiscrivi(i.x); await sincronizza('prova'); }, info);
  const b3 = await B.evaluate(async i => { await sincronizza('prova'); return !!S.podcast[i.x]; }, info);
  v('B: podcast tolto su A sparisce anche qui', !b3);
  // conflitto: A cambia prima, B dopo → vince B
  await A.evaluate(async i => { puntata(i.e3).pos = 50; }, info);
  await new Promise(r => setTimeout(r, 30));
  await B.evaluate(async i => { puntata(i.e3).pos = 70; }, info);
  await A.evaluate(() => sincronizza('prova')); await B.evaluate(() => sincronizza('prova'));
  const c = await A.evaluate(async i => { await sincronizza('prova'); return puntata(i.e3).pos; }, info);
  const cb = await B.evaluate(i => puntata(i.e3).pos, info);
  v('conflitto: vince la modifica più recente su entrambi', c === 70 && cb === 70, [c, cb]);
  const prima = scritture; await A.evaluate(() => sincronizza('prova'));
  v('senza modifiche non si riscrive su Drive', scritture === prima, [prima, scritture]);
  await A.evaluate(() => { vaiScheda('altro'); }); await A.waitForTimeout(300);
  v('Altro: riga Google Drive con l\'account', await A.evaluate(() => /utente\.a@example\.com/.test(document.body.innerText) && !!document.querySelector('[data-a="syncOra"]')));
  await A.evaluate(() => document.querySelector('[data-a="syncOra"]').scrollIntoView({ block: 'center' })); await A.screenshot({ path: '/tmp/sint-sync-altro.png' });
  await A.evaluate(() => { window.conferma = () => Promise.resolve(true); AZ.syncInt(); }); await A.waitForTimeout(500);
  v('spegnendo con "Elimina": sincronizzazione spenta e dati tolti da Drive', await A.evaluate(() => !S.imp.sync) && drive === null);
  console.log('ERRORI:', err.join(' | ') || 'nessuno'); await b.close(); process.exit(ok && !err.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
