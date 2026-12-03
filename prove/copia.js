// Copia completa: esportazione e ripristino (avanzamento, cartelle, coda, impostazioni; copertine da riscaricare).
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/copia.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
  const pg = await (await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 } })).newPage();
  await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await pg.waitForTimeout(400);
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  const r = await pg.evaluate(async () => {
    chiudiFoglio();
    const pid = Object.keys(S.podcast)[0], e = S.ep[pid][0];
    e.pos = 321; e.ascoltata = false; S.ep[pid][1].ascoltata = true;
    Object.values(S.podcast).forEach(p => { p.cop = '/data/user/0/it.perpetux.sintonia/files/copertine/x.jpg'; p.copDa = p.img; });
    const c = creaCartella('Prova', [pid]); S.coda = [S.ep[pid][2].id]; S.imp.vel = 1.3;
    let testo; Scarichi.salvaFile = (n, t, d) => { testo = d; return Promise.resolve({ salvato: true }); };
    esportaCopia(); await new Promise(r => setTimeout(r, 200));
    // svuota tutto, poi ripristina
    S.podcast = {}; S.ep = {}; S.ordine = []; S.cartelle = {}; S.coda = []; S.imp.vel = 1;
    window.conferma = () => Promise.resolve(true);
    ripristinaCopia(testo); await new Promise(r => setTimeout(r, 500));
    return { pod: Object.keys(S.podcast).length, pos: puntata(e.id).pos, asc: S.ep[pid][1].ascoltata, cart: Object.values(S.cartelle).some(x => x.nome === 'Prova'),
      coda: S.coda.length, vel: S.imp.vel, copResta: Object.values(S.podcast).some(p => p.cop) };
  });
  console.log(JSON.stringify(r), 'errori:', err.join(' | ') || 'nessuno'); await b.close();
})();
