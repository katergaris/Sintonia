// Audiobookshelf con un server finto (risposte simulate): accesso con token e rinnovo, librerie, libri con avanzamento e
// segnalibri dal server, ascolto con sessione (tracce e capitoli), avanzamento e segnalibri inviati, download, scollegamento.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/abs.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'abs-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  const clic = sel => pg.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('manca ' + s); e.click(); }, sel);
  // ---- server finto
  const SRV = 'http://abs.prova:13378', log = [];
  const stato = { acc: 'acc1', ref: 'ref1', scaduto: false, prog: { I1: { libraryItemId: 'I1', currentTime: 1300, duration: 3000, isFinished: false, lastUpdate: Date.now() - 3600e3 } }, segni: [{ libraryItemId: 'I1', time: 1250, title: 'Dal server', createdAt: 1 }] };
  const j = (r, o, st = 200) => r.fulfill({ status: st, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(o) });
  await pg.route(SRV + '/**', async r => {
    const q = r.request(), u = new URL(q.url()), m = q.method(), h = q.headers(), corpo = q.postData() ? JSON.parse(q.postData() || 'null') : null;
    if (m === 'OPTIONS') return j(r, {});
    log.push(m + ' ' + u.pathname + (corpo ? ' ' + JSON.stringify(corpo) : ''));
    if (u.pathname === '/login') {
      if (corpo.password !== 'pw') return j(r, { error: 'no' }, 401);
      return j(r, { user: { id: 'U', username: corpo.username, token: 'vecchio', accessToken: stato.acc, refreshToken: h['x-return-tokens'] === 'true' ? stato.ref : null } });
    }
    if (u.pathname === '/auth/refresh') {
      if (h['x-refresh-token'] !== stato.ref) return j(r, { error: 'Invalid refresh token' }, 401);
      stato.acc = 'acc2'; stato.ref = 'ref2'; stato.scaduto = false;
      return j(r, { user: { accessToken: stato.acc, refreshToken: stato.ref } });
    }
    if (u.pathname.startsWith('/api/items/') && u.pathname.endsWith('.wav')) return r.continue();
    if (u.pathname.startsWith('/api/items/') && /\/file\//.test(u.pathname)) {
      // audio: si serve un file vero del progetto
      return r.fulfill({ status: 200, contentType: 'audio/wav', body: require('fs').readFileSync(path.resolve(__dirname, 'dati/a1.wav')) });
    }
    if ((h.authorization || '') !== 'Bearer ' + stato.acc || stato.scaduto) return j(r, { error: 'Unauthorized' }, 401);
    if (u.pathname === '/api/libraries') return j(r, { libraries: [{ id: 'L1', name: 'Libri A', mediaType: 'book' }, { id: 'P1', name: 'Podcast', mediaType: 'podcast' }] });
    if (u.pathname === '/api/libraries/L1/items') return j(r, { results: [
      { id: 'I1', media: { duration: 3000, numAudioFiles: 2, tags: ['Preferiti'], metadata: { title: 'Libro Remoto', authorName: 'Autore R', narratorName: 'Voce N', genres: ['Fantasy'], seriesName: 'Saga R #3, Ciclo Q #1' } } },
      { id: 'I3', media: { duration: 0, numAudioFiles: 0, ebookFormat: 'epub', metadata: { title: 'Solo Ebook', authorName: 'Autore R' } } },
      { id: 'I2', media: { duration: 1800, metadata: { title: 'Secondo Remoto', authorName: 'Autore R' } } }
    ], total: 2 });
    if (u.pathname === '/api/me') return j(r, { id: 'U', mediaProgress: Object.values(stato.prog), bookmarks: stato.segni });
    if (u.pathname === '/api/items/I1/play') return j(r, { id: 'S1', currentTime: 1300, updatedAt: Date.now() - 3600e3, chapters: [{ id: 0, start: 0, end: 1000, title: 'Uno' }, { id: 1, start: 1000, end: 2000, title: 'Due' }, { id: 2, start: 2000, end: 3000, title: 'Tre' }],
      audioTracks: [{ index: 1, startOffset: 0, duration: 1500, title: 'Parte 1', contentUrl: '/api/items/I1/file/101', mimeType: 'audio/mpeg' }, { index: 2, startOffset: 1500, duration: 1500, title: 'Parte 2', contentUrl: '/api/items/I1/file/102', mimeType: 'audio/mpeg' }] });
    if (u.pathname === '/api/session/S1/sync') return j(r, {});
    if (u.pathname === '/api/me/progress/I1' && m === 'PATCH') { stato.prog.I1 = Object.assign({ libraryItemId: 'I1' }, corpo, { lastUpdate: Date.now() }); return j(r, {}); }
    if (u.pathname === '/api/me/item/I1/bookmark' && m === 'POST') { stato.segni.push({ libraryItemId: 'I1', time: corpo.time, title: corpo.title, createdAt: Date.now() }); return j(r, stato.segni[stato.segni.length - 1]); }
    if (u.pathname === '/api/me/item/I1/bookmark' && m === 'PATCH') { const g = stato.segni.find(x => x.time === corpo.time); if (g) g.title = corpo.title; return j(r, g || {}); }
    if (u.pathname.startsWith('/api/me/item/I1/bookmark/') && m === 'DELETE') { const t = +u.pathname.split('/').pop(); stato.segni = stato.segni.filter(x => x.time !== t); return j(r, {}); }
    if (u.pathname === '/logout') return j(r, {});
    return j(r, { error: 'non previsto ' + u.pathname }, 404);
  });
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(800);
  await pg.evaluate(() => { S.imp.sezione = 'libri'; vaiScheda('libreria'); }); await att(300);
  v('libreria vuota: tasto Audiobookshelf', await pg.evaluate(() => !!document.querySelector('.vuoto [data-a="absCollega"]')));
  // ---- accesso: prima con la password sbagliata
  await clic('.vuoto [data-a="absCollega"]'); await att(450);
  await pg.evaluate(() => { $('#abs-url').value = 'abs.prova:13378/'; $('#abs-utente').value = 'utenteA'; $('#abs-pass').value = 'no'; }); await clic('#abs-ok'); await att(500);
  v('password sbagliata: avviso, niente collegamento', await pg.evaluate(() => !S.absSrv && /sbagliati/.test($('#toast').textContent)));
  await pg.evaluate(() => { $('#abs-pass').value = 'pw'; }); await clic('#abs-ok'); await att(1500); await foto('1-libreria');
  v('accesso con x-return-tokens: token d\'accesso e di rinnovo', await pg.evaluate(() => S.absSrv && S.absSrv.acc === 'acc1' && S.absSrv.ref === 'ref1' && S.absSrv.url === 'http://abs.prova:13378'));
  v('token passato al lettore nativo', await pg.evaluate(() => window._absToken && window._absToken.token === 'acc1' && window._absToken.url === 'http://abs.prova:13378'));
  const libri = await pg.evaluate(() => Object.values(S.libri).filter(l => l.src === 'abs').map(l => ({ t: l.titolo, a: l.autore, s: l.serie, p: l.parte, g: l.gruppo, d: durLibro(l), m: mancaLibro(l), cop: l.cop })));
  v('solo le librerie di libri: 2 libri', libri.length === 2, libri);
  const r1 = libri.find(l => l.t === 'Libro Remoto');
  v('dati del server: autore, serie "Saga R" n. 3, copertina senza token', r1 && r1.a === 'Autore R' && r1.s === 'Saga R' && r1.p === '3' && /\/api\/items\/I1\/cover\?width=600/.test(r1.cop) && !/token/.test(r1.cop), r1);
  v('avanzamento dal server: In ascolto, mancano 1700 s', r1.g === 'corrente' && Math.abs(r1.m - 1700) < 1, r1);
  v('libreria: "Continua ad ascoltare" col libro remoto', await pg.evaluate(() => /Libro Remoto/.test(document.querySelector('.lib-eroe').textContent) && !!document.querySelector('.lib-c .lib-fonte, .lib-eroe')));
  v('ebook senza audio esclusi', await pg.evaluate(() => !Object.values(S.libri).some(l => l.titolo === 'Solo Ebook')));
  v('filtri: Autore, Serie, Narratore, Genere, Tag', await pg.evaluate(() => [...document.querySelectorAll('[data-a="libFiltro"]')].map(b => b.dataset.k).join() === 'autore,serie,narr,genere,tag'));
  await pg.evaluate(() => document.querySelector('[data-a="libFiltro"][data-k="serie"]').click()); await pg.waitForTimeout(400);
  v('foglio Serie: Ciclo Q e Saga R', await pg.evaluate(() => [...document.querySelectorAll('#foglio [data-a="libFiltroV"] .t')].map(x => x.textContent).join() === 'Ciclo Q,Saga R'));
  await pg.evaluate(() => document.querySelector('#foglio [data-a="libFiltroV"][data-i="0"]').click()); await pg.waitForTimeout(500);
  v('filtro Ciclo Q: solo Libro Remoto', await pg.evaluate(() => VL.fil && VL.fil.v === 'Ciclo Q' && /Ciclo Q · 1/.test(vista.textContent) && !/Secondo Remoto/.test(vista.textContent)));
  await pg.evaluate(() => document.querySelector('[data-a="libFiltro"][data-k="serie"]').click()); await pg.waitForTimeout(300);
  v('secondo tocco: filtro tolto', await pg.evaluate(() => !VL.fil && /Secondo Remoto/.test(vista.textContent)));
  await pg.evaluate(() => vaiCercaSez()); await pg.waitForTimeout(300);
  await pg.fill('#campo-libri', 'voce n'); await pg.waitForTimeout(500);
  v('ricerca per narratore, campo non ridisegnato', await pg.evaluate(() => /Libro Remoto/.test($('#ris-libri').textContent) && !/Secondo Remoto/.test($('#ris-libri').textContent) && document.activeElement && document.activeElement.id === 'campo-libri'));
  await pg.fill('#campo-libri', 'fantasy'); await pg.waitForTimeout(500);
  v('ricerca per genere', await pg.evaluate(() => /Libro Remoto/.test($('#ris-libri').textContent)));
  await pg.evaluate(() => { VL.f = ''; VL.q = ''; render(); }); await pg.waitForTimeout(200);
  // ---- ascolto: sessione con tracce e capitoli; posizione 1300 → traccia 1 a 1300 s, capitolo "Due"
  const id1 = await pg.evaluate(() => Object.values(S.libri).find(l => l.titolo === 'Libro Remoto').id);
  stato.scaduto = true; // il token d'accesso è scaduto: la prima chiamata deve rinnovarlo
  await pg.evaluate(id => document.querySelector('.lib-eroe').click(), id1); await att(1500); await foto('2-lettore');
  v('token scaduto: rinnovato con x-refresh-token e chiamata ripetuta', log.includes('POST /auth/refresh') && await pg.evaluate(() => S.absSrv.acc === 'acc2' && S.absSrv.ref === 'ref2' && window._absToken.token === 'acc2'));
  v('sessione: 2 tracce in streaming, senza token negli indirizzi', await pg.evaluate(() => { const o = window._libroCaricato; return o && o.elenco.length === 2 && o.elenco[0].url === 'http://abs.prova:13378/api/items/I1/file/101' && !/token/.test(o.elenco[0].url); }), await pg.evaluate(() => window._libroCaricato && window._libroCaricato.elenco));
  v('posizione del server: traccia 1 a 1300 s', await pg.evaluate(id => S.libri[id].pos.i === 0 && Math.abs(S.libri[id].pos.t - 1300) < 1 && window._libroCaricato.pos === 1300, id1), await pg.evaluate(id => S.libri[id].pos, id1));
  v('capitoli del server: "2/3 · Due"', await pg.evaluate(() => /2\/3 · Due/.test(document.querySelector('.lt-cap').textContent)), await pg.evaluate(() => document.querySelector('.lt-cap').textContent));
  v('segnalibro del server unito', await pg.evaluate(id => S.libri[id].segni.some(g => g.nome === 'Dal server' && g.absT === 1250 && g.i === 0 && g.t === 1250), id1));
  // ---- avanzamento inviato: stato dal lettore (traccia 2 a 200 s = 1700 assoluti)
  await pg.evaluate(() => Lettore.pausa()); await att(200);
  log.length = 0;
  await pg.evaluate(id => { const l = S.libri[id]; l.file[0].dur = 1500; l.file[1].dur = 1500; VA.sync = 0; Lettore._emetti('stato', { id: id + ':1', vuole: true, playing: true, pos: 200, dur: 1500 }); }, id1); await att(500);
  v('ascolto: sincronizzazione della sessione con la posizione assoluta (1700)', log.some(x => /^POST \/api\/session\/S1\/sync/.test(x) && /"currentTime":1700/.test(x)), log);
  // ---- segnalibri inviati
  log.length = 0;
  await clic('[data-a="libSegna"]'); await att(400);
  v('segnalibro inviato al server (tempo assoluto)', log.some(x => /^POST \/api\/me\/item\/I1\/bookmark/.test(x) && /"time":1700/.test(x)), log);
  const q = await pg.evaluate(id => S.libri[id].segni.find(g => g.absT === 1700).quando, id1);
  await pg.evaluate(q => { foglioSegno(q); }, q); await att(400);
  await pg.evaluate(() => { $('#campo-segno').value = 'Nota A'; }); await clic('[data-a="libSegnoSalva"]'); await att(400);
  v('nota del segnalibro aggiornata sul server', log.some(x => /^PATCH \/api\/me\/item\/I1\/bookmark/.test(x) && /Nota A/.test(x)), log);
  await pg.evaluate(() => AZ.libCapitoli()); await att(400);
  await pg.evaluate(q => document.querySelector('[data-a="libSegnoVia"][data-q="' + q + '"]').click(), q); await att(400);
  v('segnalibro tolto anche dal server', log.some(x => x === 'DELETE /api/me/item/I1/bookmark/1700'), log);
  await pg.evaluate(() => chiudiFoglio()); await att(300);
  // ---- fine del libro: isFinished
  log.length = 0;
  await pg.evaluate(id => Lettore._emetti('fine', { id: id + ':1' }), id1); await att(500);
  v('fine: avanzamento con isFinished', log.some(x => /^PATCH \/api\/me\/progress\/I1/.test(x) && /"isFinished":true/.test(x)), log);
  // ---- avanzamento cambiato altrove: si prende quello del server
  await pg.evaluate(() => AZ.chiudiLettore()); await att(300);
  const id2 = await pg.evaluate(() => Object.values(S.libri).find(l => l.titolo === 'Secondo Remoto').id);
  stato.prog.I2 = { libraryItemId: 'I2', currentTime: 900, duration: 1800, isFinished: false, lastUpdate: Date.now() };
  await pg.evaluate(() => Abs.aggiorna()); await att(800);
  v('avanzamento fatto su un altro dispositivo: In ascolto a metà', await pg.evaluate(id => S.libri[id].gruppo === 'corrente' && Math.abs(percLibro(S.libri[id]) - 50) < 1, id2), await pg.evaluate(id => [S.libri[id].gruppo, percLibro(S.libri[id])], id2));
  // ---- download delle tracce (simulato)
  await pg.evaluate(id => AZ.libMenu({ dataset: { id } }), id1); await att(450);
  await clic('[data-a="absScarica"]'); await att(600);
  await pg.evaluate(id => { dlEvento({ id: id + '#0', fatto: true, file: '/dati/' + id + '-0.mp3', bytes: 10 }); dlEvento({ id: id + '#1', fatto: true, file: '/dati/' + id + '-1.mp3', bytes: 10 }); }, id1); await att(400);
  v('download: le tracce hanno il file sul telefono e il lettore lo usa', await pg.evaluate(id => { const l = S.libri[id]; return l.file.every(f => f.loc) && elencoLibro(l)[0].url === '/dati/' + id + '-0.mp3'; }, id1));
  // ---- Altro e scollegamento
  await pg.evaluate(() => vaiScheda('altro')); await att(400); await foto('3-altro');
  v('Altro: server, utente e numero di libri', await pg.evaluate(() => /abs\.prova:13378/.test(vista.textContent) && /utenteA · 2 libri/.test(vista.textContent)));
  await clic('[data-a="absScollega"]'); await att(450); await clic('[data-a="confSi"]'); await att(600);
  v('scollegato: libri remoti tolti, token cancellato anche nel lettore nativo', await pg.evaluate(() => !S.absSrv && !Object.values(S.libri).some(l => l.src === 'abs') && window._absToken.token === ''));
  v('logout con il token di rinnovo', log.some(x => x === 'POST /logout'));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
