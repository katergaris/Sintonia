// Trascrizioni (podcast:transcript): formati JSON/VTT/SRT/HTML, scheda Testo nel lettore che segue l'audio, tocco = salto,
// ricerca nel testo, copia salvata sul telefono.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/trascrizioni.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'tr-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  let richieste = 0;
  const vtt = 'WEBVTT\n\n00:00:00.000 --> 00:00:05.000\n<v Persona A>Benvenuti alla puntata.\n\n00:00:05.000 --> 00:00:12.000\n<v Persona B>Oggi parliamo del mare e delle barche.\n\n00:00:12.000 --> 00:00:20.000\n<v Persona B>Il mare d\'inverno è diverso.\n';
  await pg.route(/example\.com\/t\.vtt/, r => { richieste++; r.fulfill({ status: 200, contentType: 'text/vtt', headers: { 'access-control-allow-origin': '*' }, body: vtt }); });
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(600);
  // formati
  const f = await pg.evaluate(() => {
    const j = analizzaTrascrizione(JSON.stringify({ version: '1.0.0', segments: [{ startTime: 0, endTime: .4, body: 'Ciao' }, { startTime: .4, endTime: .8, body: 'a' }, { startTime: .8, endTime: 1.2, body: 'tutti.' }, { startTime: 1.5, endTime: 2, body: 'Seconda', speaker: 'B' }, { startTime: 2, endTime: 2.5, body: 'frase' }] }), 'application/json');
    const s = analizzaTrascrizione('1\n00:00:01,000 --> 00:00:03,500\nPrima riga\n\n2\n00:01:02,000 --> 00:01:04,000\nSeconda <i>riga</i>\n', 'application/x-subrip');
    const h = analizzaTrascrizione('<p>Uno</p><p>Due &amp; tre</p>', 'text/html');
    return { j, s, h };
  });
  v('JSON: parole unite in frasi, cambio di voce', f.j.length === 2 && f.j[0].x === 'Ciao a tutti.' && f.j[1].s === 'B' && f.j[1].x === 'Seconda frase', f.j);
  v('SRT: tempi con la virgola, tag tolti', f.s.length === 2 && f.s[1].t === 62 && f.s[1].x === 'Seconda riga', f.s);
  v('HTML: paragrafi senza tempi', f.h.length === 2 && f.h[1].x === 'Due & tre' && f.h[0].t === null, f.h);
  // scheda nel lettore
  const pid = await pg.evaluate(() => iscrivi('http://127.0.0.1:8765/prove/dati/feed-p20.xml'));
  const eid = await pg.evaluate(pid => { Lettore.carica = () => Promise.resolve(); const e = S.ep[pid].find(e => e.trascr && e.trascr.length); ascolta(e.id); AZ.apriLettore(); return e.id; }, pid); await att(500);
  v('scheda "Testo" solo con la trascrizione', await pg.evaluate(() => [...document.querySelectorAll('.lt-schede button')].some(b => b.textContent === 'Testo')));
  await pg.evaluate(() => AZ.ltScheda({ dataset: { v: 'testo' } })); await att(800); await foto('1-testo');
  v('testo con chi parla', await pg.evaluate(() => document.querySelectorAll('.tr-testo p').length === 3 && /Persona A/.test(document.querySelector('.tr-testo p small').textContent)));
  await pg.evaluate(id => { puntata(id).pos = 13; aggiornaTempo(); }, eid); await att(300);
  v('riga in corso segue l\'audio (13 s → terza)', await pg.evaluate(() => document.querySelector('.tr-testo p.ora').dataset.i === '2'));
  await pg.evaluate(() => { window._vai = null; Lettore.vai = t => { window._vai = t; return Promise.resolve(); }; document.querySelector('.tr-testo p[data-i="1"]').click(); }); await att(200);
  v('tocco: salta a quella frase', await pg.evaluate(() => window._vai === 5));
  await pg.fill('#campo-tr', 'mare'); await att(700); await foto('2-cerca');
  v('ricerca: 2 risultati evidenziati', await pg.evaluate(() => document.querySelectorAll('.tr-testo mark').length === 2 && /2/.test(document.querySelector('.tr-cerca span').textContent)));
  // copia salvata: niente nuovo download
  await pg.evaluate(id => { VT.cache = {}; return caricaTrascrizione(puntata(id)); }, eid);
  v('seconda volta: dal telefono, senza scaricarla di nuovo', richieste === 1, richieste);
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
