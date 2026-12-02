// Lettore dei podcast: schede, note, capitoli (feed e file) con preselezione, segnalibri, voce più forte.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/lettore.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1')); const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c) => { console.log((c ? 'OK   ' : 'NO   ') + n); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], n + '.png') }) : null;
  await pg.route(/capitoli-finti/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ version: '1.2.0', chapters: [{ startTime: 0, title: 'Sigla' }, { startTime: 4, title: 'Sponsor' }, { startTime: 8, title: 'Nascosto', toc: false }, { startTime: 10, title: 'Intervista' }, { startTime: 14, title: 'Saluti' }] }) }));
  // il server di prova non gestisce le richieste parziali e l'audio non potrebbe saltare: le gestisce la prova
  const fs = require('fs');
  await pg.route(/\.wav/, r => {
    const f = fs.readFileSync(path.resolve(__dirname, 'dati', path.basename(new URL(r.request().url()).pathname)));
    const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || 'bytes=0-'), da = +m[1], a = m[2] ? +m[2] : f.length - 1;
    r.fulfill({ status: 206, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': 'bytes ' + da + '-' + a + '/' + f.length }, body: f.subarray(da, a + 1) });
  });
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
  await pg.waitForSelector('text=Importazione finita', { timeout: 20000 });
  const ids = await pg.evaluate(() => { nascondiFoglio(); STRATI = []; foglioAperto = false; const p = Object.values(S.podcast).find(p => /mare/i.test(p.titolo)), l = S.ep[p.id]; l[0].capitoli = 'https://example.com/capitoli-finti.json'; l[1].capitoli = ''; return l.slice(0, 2).map(e => e.id); });
  await pg.evaluate(id => ascolta(id), ids[0]); await pg.waitForTimeout(1500);
  console.log('durata audio', await pg.evaluate(id => puntata(id).dur, ids[0]));
  v('capitoli dal feed: 4, quello nascosto escluso', await pg.evaluate(id => { const c = puntata(id).cap; return c && c.map(x => x.n).join() === 'Sigla,Sponsor,Intervista,Saluti'; }, ids[0]));
  await pg.tap('#mini .mini .t'); await pg.waitForTimeout(450); await foto('1-ascolto');
  v('schede e capitolo in corso', await pg.evaluate(() => [...document.querySelectorAll('.lt-schede button')].map(x => x.textContent).join() === 'Ascolto,Note,Capitoli,Segnalibri' && document.querySelector('.lt-cap').textContent === 'Sigla'));
  await pg.tap('[data-a="ltScheda"][data-v="note"]'); await pg.waitForTimeout(150); await foto('2-note');
  v('note nel lettore, senza script', await pg.evaluate(() => /Note della puntata/.test(document.querySelector('#lt-corpo').textContent) && !/alert/.test(document.querySelector('#lt-corpo').innerHTML)));
  await pg.tap('#lt-corpo a.tempo'); await pg.waitForTimeout(400);
  v('tempo nelle note: salta', await pg.evaluate(id => Math.abs(puntata(id).pos - 5) < 1.5, ids[0]));
  await pg.evaluate(() => { Lettore.pausa(); }); await pg.waitForTimeout(150);
  await pg.tap('.lt-schede [data-v="capitoli"]'); await pg.waitForTimeout(150);
  v('capitolo in corso evidenziato', await pg.evaluate(() => /Sponsor/.test(document.querySelector('.riga.cap.ora').textContent)));
  await pg.tap('[data-a="capScegli"][data-i="1"]'); await pg.waitForTimeout(100); await foto('3-capitoli');
  v('capitolo tolto: segnato e non toccabile', await pg.evaluate(() => { const r = document.querySelectorAll('.riga.cap')[1]; return r.classList.contains('via') && !r.dataset.a; }));
  await pg.tap('.riga.cap[data-i="0"] .t'); await pg.waitForTimeout(100); await pg.evaluate(() => Lettore.vai(3.5)); await pg.waitForTimeout(1600);
  v('in ascolto salta lo Sponsor', await pg.evaluate(id => puntata(id).pos >= 10 && puntata(id).pos < 13, ids[0]));
  for (const i of [0, 2]) { await pg.tap('[data-a="capScegli"][data-i="' + i + '"]'); await pg.waitForTimeout(80); }
  await pg.evaluate(() => document.querySelector('[data-a="capScegli"][data-i="3"]').click());
  v('almeno un capitolo resta', await pg.evaluate(id => puntata(id).capVia.length === 3, ids[0]));
  await pg.evaluate(id => { Lettore.pausa(); puntata(id).capVia = []; salvaPuntata(puntata(id)); }, ids[0]); await pg.waitForTimeout(200);
  await pg.tap('.lt-schede [data-v="ascolto"]'); await pg.tap('[data-a="segnalibro"]'); await pg.waitForTimeout(200);
  await pg.tap('#toast [data-a="azioneToast"]'); await pg.waitForTimeout(450); await pg.fill('#campo-t', 'Punto A'); await pg.tap('[data-a="testoOk"]'); await pg.waitForTimeout(500);
  await pg.tap('.lt-schede [data-v="segnalibri"]'); await pg.waitForTimeout(150); await foto('4-segnalibri');
  v('segnalibro con nome nella scheda', await pg.evaluate(() => /Punto A/.test(document.querySelector('#lt-corpo').textContent)));
  await pg.tap('#lt-corpo [data-a="segnVia"]'); await pg.waitForTimeout(150);
  v('segnalibro eliminato', await pg.evaluate(() => /Nessun segnalibro/.test(document.querySelector('#lt-corpo').textContent)));
  await pg.tap('#toast [data-a="azioneToast"]'); await pg.waitForTimeout(150);
  v('Annulla lo rimette', await pg.evaluate(() => S.segnalibri.length === 1 && S.segnalibri[0].nome === 'Punto A'));
  await pg.tap('.lt-schede [data-v="ascolto"]'); await pg.tap('[data-a="fVel"]'); await pg.waitForTimeout(400); await pg.tap('#foglio [data-a="voce"]'); await pg.waitForTimeout(150); await foto('5-voce');
  v('voce più forte accesa', await pg.evaluate(() => S.imp.voce === true && window._voce === true && document.querySelector('#foglio [data-a="voce"] .int').classList.contains('on')));
  await pg.evaluate(() => chiudiFoglio()); await pg.waitForTimeout(400); await pg.evaluate(() => chiudiStrato('lettore')); await pg.waitForTimeout(400);
  await pg.evaluate(() => { vaiScheda('altro'); }); await pg.tap('[data-a="segnalibri"]'); await pg.waitForTimeout(350); await foto('6-tutti');
  v('elenco generale dei segnalibri', await pg.evaluate(() => /Punto A/.test(document.querySelector('#vista').textContent) && /mare/i.test(document.querySelector('#vista .riga').textContent)));
  await pg.evaluate(() => history.back()); await pg.waitForTimeout(300);
  await pg.evaluate(id => { window._capFile = [{ inizio: 0, nome: 'Parte A' }, { inizio: 6, nome: 'Parte B' }]; ascolta(id); }, ids[1]); await pg.waitForTimeout(1500);
  v('capitoli dal file audio', await pg.evaluate(id => (puntata(id).cap || []).map(c => c.n).join() === 'Parte A,Parte B', ids[1]));
  await pg.evaluate(() => { suonaRadio({ id: 'rprova', titolo: 'Onda Uno', url: 'http://127.0.0.1:8765/prove/dati/a1.wav' }); }); await pg.waitForTimeout(500);
  v('radio: voce più forte spenta, lettore senza schede', await pg.evaluate(() => { AZ.apriLettore(); return window._voce === false && !document.querySelector('.lt-schede'); }));
  await pg.waitForTimeout(700); await pg.reload(); await pg.waitForTimeout(700);
  v('dopo il riavvio restano capitoli e segnalibri', await pg.evaluate(ids => puntata(ids[0]).cap.length === 4 && S.segnalibri.length === 1, ids));
  console.log('ERRORI:', err.length ? err.join('\n') : 'nessuno');
  await b.close(); process.exit(ok && !err.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
