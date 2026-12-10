// Rotelline: Drive mentre sincronizza e all'accensione (0.4), tasto play dal tocco alla partenza (0.5).
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/rotelline.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'rot-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  await pg.evaluate(() => { nascondiFoglio(); STRATI = []; foglioAperto = false; });
  // ---- Drive: accensione con risposta lenta di Google
  await pg.evaluate(() => {
    window._tok = null;
    Drive.token = () => new Promise(r => { window._tok = r; });
    window._remoto = null;
    Remoto.leggi = () => new Promise(r => { window._leggi = r; });
    Remoto.scrivi = () => Promise.resolve();
    vaiScheda('altro');
  }); await att();
  await pg.evaluate(() => document.querySelector('[data-a="syncInt"]').scrollIntoView({ block: 'center' }));
  await pg.evaluate(() => document.querySelector('[data-a="syncInt"]').click()); await att(200); await foto('1-accensione');
  v('accensione: rotellina al posto dell\'interruttore', await pg.evaluate(() => !!document.querySelector('[data-a="syncInt"] .int-attesa .carica') && !document.querySelector('[data-a="syncInt"] .int')));
  await pg.evaluate(() => window._tok({ email: 'a@example.com' })); await att(200);
  v('primo giro in corso: rotellina ancora visibile', await pg.evaluate(() => !!document.querySelector('[data-a="syncInt"] .carica') && getComputedStyle(document.querySelector('[data-a="syncInt"] .carica').parentNode).display !== 'none'));
  await pg.evaluate(() => window._leggi(null)); await att(600);
  v('fine: interruttore acceso, nessuna rotellina', await pg.evaluate(() => !!document.querySelector('[data-a="syncInt"] .int.on') && getComputedStyle(document.querySelector('.sync-segno')).display === 'none'));
  // giro automatico (es. ogni 10 minuti): solo il segno accanto a "Google Drive"
  await pg.evaluate(() => { sincronizza('timer'); }); await att(150); await foto('2-giro');
  v('giro automatico: rotellina accanto a Google Drive', await pg.evaluate(() => getComputedStyle(document.querySelector('.sync-segno')).display !== 'none'));
  await pg.evaluate(() => window._leggi(null)); await att(500);
  v('giro finito: rotellina sparita', await pg.evaluate(() => getComputedStyle(document.querySelector('.sync-segno')).display === 'none'));
  // accensione fallita: torna spento
  await pg.evaluate(() => { S.imp.sync = false; render(); Drive.token = () => Promise.reject({ code: 'google 8', message: 'prova' }); }); await att();
  await pg.evaluate(() => document.querySelector('[data-a="syncInt"]').click()); await att(400);
  v('errore all\'accensione: spento e messaggio', await pg.evaluate(() => !S.imp.sync && !!document.querySelector('[data-a="syncInt"] .int:not(.on)') && /Google/.test(document.querySelector('#toast').textContent)));
  // ---- Play: il nativo dice "vuole suonare, sta caricando"
  const eid = await pg.evaluate(() => { const p = Object.values(S.podcast)[0]; return S.ep[p.id][0].id; });
  await pg.evaluate(id => { V.pila = []; vaiScheda('libreria'); apriPodcast(puntata(id).pid); }, eid).catch(() => {});
  await att(400);
  await pg.evaluate(id => {
    Lettore.carica = () => new Promise(() => {}); // la rete non risponde ancora
    ascolta(id);
  }, eid); await att(200); await foto('3-partenza');
  v('subito dopo il tocco: rotellina nel mini lettore', await pg.evaluate(() => !!document.querySelector('#mini-pp .carica')));
  v('subito dopo il tocco: rotellina sul tasto della riga', await pg.evaluate(id => { const bt = document.querySelector('[data-a="playEp"][data-id="' + id + '"]'); return !bt || !!bt.querySelector('.carica'); }, eid));
  const st = d => pg.evaluate(d => Lettore._emetti('stato', d), d);
  await st({ id: eid, vuole: true, playing: false, caricamento: true, pos: 0 }); await att(100);
  v('nativo "vuole suonare, sta caricando": rotellina resta', await pg.evaluate(() => !!document.querySelector('#mini-pp .carica')));
  await pg.evaluate(() => AZ.apriLettore()); await att(400); await foto('4-lettore');
  v('lettore aperto: rotellina sul tasto grande', await pg.evaluate(() => !!document.querySelector('#lt-pp .carica')));
  await st({ id: eid, vuole: true, playing: true, caricamento: false, pos: 1 }); await att(100);
  v('audio partito: tasto pausa, nessuna rotellina', await pg.evaluate(() => !document.querySelector('#lt-pp .carica') && !document.querySelector('#mini-pp .carica')));
  await st({ id: eid, vuole: false, playing: false, caricamento: false, pos: 2 }); await att(100);
  v('pausa: tasto play', await pg.evaluate(() => !playing && !inCarica));
  await st({ id: eid, vuole: true, playing: true, caricamento: false, pos: 3 }); await att(100);
  await st({ id: eid, vuole: true, playing: false, caricamento: false, inattivo: true, pos: 3 }); await att(100);
  v('rete caduta (inattivo con playWhenReady): tasto play, non pausa', await pg.evaluate(() => !playing && !inCarica));
  await st({ id: eid, vuole: true, playing: false, caricamento: false, finito: true, pos: 3 }); await att(100);
  v('fine della puntata: niente rotellina né pausa', await pg.evaluate(() => !playing && !inCarica));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
