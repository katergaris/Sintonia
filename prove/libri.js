// Audiolibri (modello Voice): cartella finta, tre modi con il consigliato, libri e capitoli in ordine naturale,
// libreria a gruppi, lettore del libro (capitoli, velocità e silenzi per libro, segnalibri, riavvolgi), fine del libro,
// menu del libro, nascosti, cambio di modo, statistiche.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/libri.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ locale: 'it-IT', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const err = []; pg.on('pageerror', e => err.push(e.message));
  let ok = true; const v = (n, c, x) => { console.log((c ? 'OK   ' : 'NO   ') + n + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); ok = ok && c; };
  const foto = n => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], 'lib-' + n + '.png') }) : null;
  const att = (ms = 300) => pg.waitForTimeout(ms);
  const clic = sel => pg.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('manca ' + s); e.click(); }, sel);
  await pg.goto('http://127.0.0.1:8765/www/index.html'); await att(800);
  await pg.evaluate(() => {
    const A = 'http://127.0.0.1:8765/prove/dati/a1.wav', U = 'content://A';
    const f = (cart, nome, i) => ({ uri: U + '/' + cart.concat(nome).join('/'), nome, cart, dim: 1000, mod: 0, _a: A });
    const voci = [
      f(['Autore A', 'Libro Uno'], '10 Fine.mp3'), f(['Autore A', 'Libro Uno'], '01 Inizio.mp3'), f(['Autore A', 'Libro Uno'], '02 Mezzo.mp3'),
      f(['Autore A', 'Libro Due', 'CD 2'], 'b.mp3'), f(['Autore A', 'Libro Due', 'CD 1'], 'a.mp3'),
      f(['Autore B'], 'Libro Tre.m4b'),
      f(['Autore C', 'Libro Quattro'], 'unico.m4b'),
      f([], 'Sciolto.m4b')
    ];
    const dati = {}; voci.forEach((x, i) => { dati[x.uri] = { dur: 600 + i * 60, titolo: x.nome === '02 Mezzo.mp3' ? 'Il mezzo del libro' : '', autore: '' }; });
    dati[U + '/Autore B/Libro Tre.m4b'].cap = [{ t: 0, n: 'Prologo' }, { t: 200, n: 'Uno' }, { t: 400, n: 'Due' }]; // capitoli dentro il file
    window._libriFinti = { [U]: { voci, immagini: [{ uri: U + '/Autore A/Libro Uno/cover.jpg', nome: 'cover.jpg', cart: ['Autore A', 'Libro Uno'] }, { uri: U + '/Autore A/Libro Uno/retro.jpg', nome: 'retro.jpg', cart: ['Autore A', 'Libro Uno'] }], dati } };
    window._cartellaScelta = { uri: U, nome: 'Audiolibri' };
    // l'audio vero dei file finti: tutti lo stesso wav
    const car = Lettore.caricaLibro; Lettore.caricaLibro = o => car(Object.assign({}, o, { elenco: o.elenco.map(x => Object.assign({}, x, { url: A })) }));
    S.imp.sezione = 'libri'; vaiScheda('libreria');
  });
  await att(400); await foto('1-vuota');
  v('sezione vuota: "Scegli una cartella"', await pg.evaluate(() => !!document.querySelector('.vuoto [data-a="libAggiungi"]')));
  v('barra in basso: Libreria · Cerca · Altro', await pg.evaluate(() => [...document.querySelectorAll('#schede button')].map(x => x.dataset.v).join() === 'libreria,cerca,altro'));
  await clic('.vuoto [data-a="libAggiungi"]'); await att(700); await foto('2-modi');
  const modi = await pg.evaluate(() => [...document.querySelectorAll('[data-a="libModoV"]')].map(x => x.dataset.v + ':' + x.querySelector('small').textContent));
  v('tre modi con quanti libri e il consigliato (autori)', modi.length === 3 && /^uno:1 libro$/.test(modi[0]) && /^cartelle:4 libri$/.test(modi[1]) && /^autori:5 libri · consigliato$/.test(modi[2]), modi);
  await clic('[data-a="libModoV"][data-v="autori"]'); await att(1200); await foto('3-libreria');
  const libri = await pg.evaluate(() => Object.values(S.libri).map(l => ({ t: l.titolo, a: l.autore, n: l.file.map(f => f.nome).join('|'), d: durLibro(l), img: l.imgCart })));
  const uno = libri.find(l => l.t === 'Libro Uno'), due = libri.find(l => l.t === 'Libro Due');
  v('5 libri, autore dalla cartella', libri.length === 5 && uno.a === 'Autore A' && libri.find(l => l.t === 'Libro Tre').a === 'Autore B' && libri.find(l => l.t === 'Sciolto').a === '', libri);
  v('capitoli in ordine naturale (01, 02, 10)', uno.n === '01 Inizio|02 Mezzo|10 Fine', uno.n);
  v('CD 1 prima di CD 2 nello stesso libro', due.n === 'a|b', due.n);
  v('durate lette dai file', uno.d > 0 && libri.every(l => l.d > 0), libri.map(l => l.d));
  v('copertina della cartella: cover.jpg prima delle altre', /cover\.jpg$/.test(uno.img), uno.img);
  v('libreria: gruppo "Da iniziare" con 5 libri in griglia', await pg.evaluate(() => /Da iniziare · 5/.test(document.querySelector('#vista').textContent) && document.querySelectorAll('.lib-c').length === 5));
  // apertura: lettore caricato in pausa
  const id1 = await pg.evaluate(() => Object.values(S.libri).find(l => l.titolo === 'Libro Uno').id);
  await pg.evaluate(id => document.querySelector('.lib-c[data-id="' + id + '"]').click(), id1); await att(700); await foto('4-lettore');
  v('lettore del libro: 3 capitoli in pausa', await pg.evaluate(id => window._libroCaricato && window._libroCaricato.elenco.length === 3 && window._libroCaricato.play === false && S.libroOra === id && /1\/3 · 01 Inizio/.test(document.querySelector('.lt-cap').textContent), id1));
  v('titolo del capitolo dai dati del file', await pg.evaluate(id => S.libri[id].file[1].tit === 'Il mezzo del libro', id1));
  await clic('#lt-pp'); await att(800);
  v('play: in ascolto, gruppo "In ascolto"', await pg.evaluate(id => S.libri[id].gruppo === 'corrente' && playing, id1));
  // stati del lettore nativo: capitolo 2 a 30 s
  await pg.evaluate(id => Lettore._emetti('stato', { id: id + ':1', vuole: true, playing: true, pos: 30, dur: 660 }), id1); await att(200);
  v('posizione per capitolo', await pg.evaluate(id => S.libri[id].pos.i === 1 && S.libri[id].pos.t === 30 && /2\/3/.test(document.querySelector('.lt-cap').textContent), id1));
  await clic('[data-a="libCapSucc"]'); await att(300);
  v('capitolo successivo', await pg.evaluate(id => S.libri[id].pos.i === 2 && S.libri[id].pos.t < 2, id1), await pg.evaluate(id => S.libri[id].pos, id1));
  await pg.evaluate(id => { S.libri[id].pos.t = 2; }, id1); await clic('[data-a="libCapPrec"]'); await att(300);
  v('precedente nei primi 3 s: capitolo prima', await pg.evaluate(id => S.libri[id].pos.i === 1, id1));
  await pg.evaluate(id => { S.libri[id].pos.t = 40; }, id1); await clic('[data-a="libCapPrec"]'); await att(300);
  v('precedente dopo 3 s: inizio del capitolo', await pg.evaluate(id => S.libri[id].pos.i === 1 && S.libri[id].pos.t < 2, id1), await pg.evaluate(id => S.libri[id].pos, id1));
  await clic('[data-a="libVel"]'); await att(450); await foto('5-vel');
  await clic('[data-a="libVelPasso"][data-v="0.1"]'); await att(200); await clic('[data-a="libVelV"][data-v="1.5"]'); await att(200);
  v('velocità per libro (1,5×)', await pg.evaluate(id => S.libri[id].vel === 1.5 && (S.imp.vel || 1) === 1, id1));
  await pg.evaluate(() => chiudiFoglio()); await att(400);
  await clic('[data-a="libSilenzi"]'); await att(200);
  v('silenzi per libro', await pg.evaluate(id => S.libri[id].silenzi === true && !S.imp.silenzi, id1));
  await clic('[data-a="libSegna"]'); await att(200);
  v('segnalibro', await pg.evaluate(id => S.libri[id].segni.length === 1 && S.libri[id].segni[0].i === 1, id1));
  // modifica del segnalibro: nota, tipo, spostamento
  await pg.evaluate(id => foglioSegno(S.libri[id].segni[0].quando), id1); await att(450);
  await pg.evaluate(() => { document.querySelector('#campo-segno').value = 'Frase da ricordare'; }); await clic('[data-a="libSegnoTipo"][data-v="citazione"]'); await clic('[data-a="libSegnoSposta"][data-v="-15"]'); await att(100);
  const tPrima = await pg.evaluate(id => S.libri[id].segni[0].t, id1);
  await clic('[data-a="libSegnoSalva"]'); await att(450);
  v('segnalibro: nota, tipo Citazione', await pg.evaluate(id => { const g = S.libri[id].segni[0]; return g.nome === 'Frase da ricordare' && g.tipo === 'citazione'; }, id1), await pg.evaluate(id => S.libri[id].segni[0], id1));
  await clic('.lt-extra [data-a="libCapitoli"]'); await att(500); await foto('6-capitoli');
  v('foglio Capitoli: filtro per tipo', await pg.evaluate(() => [...document.querySelectorAll('[data-a="libSegniF"]')].map(x => x.textContent).join() === 'Tutti,Citazione'));
  v('foglio Capitoli con segnalibri e capitolo in corso', await pg.evaluate(() => document.querySelectorAll('[data-a="libSegnoVai"]').length === 1 && document.querySelectorAll('.lib-capitoli .riga').length === 3 && !!document.querySelector('.lib-capitoli .ora')));
  await pg.evaluate(() => chiudiFoglio()); await att(400);
  // riavvolgi alla ripresa (2 s predefinito)
  await pg.evaluate(() => Lettore.pausa()); await att(300);
  await pg.evaluate(id => { Lettore._emetti('stato', { id: id + ':1', vuole: false, playing: false, pos: 50, dur: 660 }); window._vai = null; const vai = Lettore.vai; Lettore.vai = p => { window._vai = p; return vai(p); }; Lettore.stato = () => Promise.resolve({ id: id + ':1', pos: 50, pronto: true }); }, id1); await att(200);
  await clic('#lt-pp'); await att(300);
  v('ripresa: torna indietro di 2 s', await pg.evaluate(() => window._vai === 48));
  // fine del libro
  await pg.evaluate(() => Lettore.pausa()); await att(300);
  await pg.evaluate(id => Lettore._emetti('fine', { id: id + ':2' }), id1); await att(300);
  console.log(await pg.evaluate(id => JSON.stringify({ g: S.libri[id].gruppo, playing, ora: S.libroOra }), id1));
  v('fine: libro tra i Finiti', await pg.evaluate(id => S.libri[id].gruppo === 'finito' && !playing, id1));
  await pg.evaluate(() => { AZ.chiudiLettore(); }); await att(400); await foto('7-gruppi');
  v('libreria: Finiti e Da iniziare', await pg.evaluate(() => /Finiti · 1/.test(vista.textContent) && /Da iniziare · 4/.test(vista.textContent)));
  // menu del libro: segna come da iniziare, nascondi, mostra di nuovo
  await pg.evaluate(id => document.querySelector('[data-a="libMenu"][data-id="' + id + '"]').click(), id1); await att(450); await foto('8-menu');
  await clic('[data-a="libGruppo"][data-v="nuovo"]'); await att(400);
  v('"Da iniziare": dall\'inizio', await pg.evaluate(id => S.libri[id].gruppo === 'nuovo' && S.libri[id].pos.i === 0 && S.libri[id].pos.t < 2, id1), await pg.evaluate(id => [S.libri[id].gruppo, S.libri[id].pos], id1));
  const id3 = await pg.evaluate(() => Object.values(S.libri).find(l => l.titolo === 'Sciolto').id);
  await pg.evaluate(id => document.querySelector('[data-a="libMenu"][data-id="' + id + '"]').click(), id3); await att(450);
  await clic('[data-a="libNascondi"]'); await att(400);
  v('nascosto: sparisce dalla libreria', await pg.evaluate(id => S.libri[id].nascosto && !document.querySelector('.lib-c[data-id="' + id + '"]'), id3));
  await pg.evaluate(() => vaiScheda('altro')); await att(400); await foto('9-altro');
  console.log(await pg.evaluate(() => [...document.querySelectorAll('[data-a="libCartella"], [data-a="libNascosti"], [data-a="libRiavScelta"]')].map(x => x.textContent).join(' | ')));
  v('Altro: cartella con modo e numero di libri, nascosti, riavvolgi', await pg.evaluate(() => /Le cartelle sono autori · 4 libri/.test(vista.textContent) && !!document.querySelector('[data-a="libNascosti"]') && /2 s/.test(document.querySelector('[data-a="libRiavScelta"]').textContent)));
  await clic('[data-a="libNascosti"]'); await att(450); await clic('[data-a="libMostra"]'); await att(400);
  v('mostrato di nuovo', await pg.evaluate(id => !S.libri[id].nascosto, id3));
  // serie dal menu del libro e raggruppamento
  const id2 = await pg.evaluate(() => Object.values(S.libri).find(l => l.titolo === 'Libro Due').id);
  await pg.evaluate(id => { vaiScheda('libreria'); AZ.libMenu({ dataset: { id } }); }, id2); await att(450);
  await clic('[data-a="libSerie"]'); await att(500);
  await pg.evaluate(() => { document.querySelector('#campo-t').value = 'Saga A'; AZ.testoOk(); }); await att(600);
  await pg.evaluate(() => { document.querySelector('#campo-t').value = '2'; AZ.testoOk(); }); await att(500);
  v('serie e numero salvati', await pg.evaluate(id => S.libri[id].serie === 'Saga A' && S.libri[id].parte === '2', id2));
  await pg.evaluate(() => { S.imp.libRagg = 'autore'; render(); }); await att(300); await foto('11-autori');
  const sez = await pg.evaluate(() => [...document.querySelectorAll('#vista h3.sez')].map(x => x.textContent));
  v('raggruppati per autore, "Senza autore" in fondo', sez.join('|') === 'Autore A · 2|Autore B · 1|Autore C · 1|Senza autore · 1', sez);
  await pg.evaluate(() => { S.imp.libRagg = 'serie'; render(); }); await att(300);
  const sez2 = await pg.evaluate(() => [...document.querySelectorAll('#vista h3.sez')].map(x => x.textContent));
  v('raggruppati per serie', sez2.join('|') === 'Saga A · 1|Senza serie · 4', sez2);
  await pg.evaluate(() => { S.imp.libRagg = ''; render(); }); await att(300);
  // unisci e dividi (restano dopo una nuova scansione)
  const t3 = await pg.evaluate(() => Object.values(S.libri).find(l => l.titolo === 'Libro Tre').id);
  await pg.evaluate(id => AZ.libMenu({ dataset: { id } }), t3); await att(450);
  await clic('[data-a="libUnisci"]'); await att(450);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('[data-a="libUnisciV"]')].find(x => /Libro Quattro/.test(x.textContent)); b.click(); }); await att(900);
  const unito = await pg.evaluate(() => { const l = Object.values(S.libri).find(l => l.titolo === 'Libro Quattro'); return l && l.file.length; });
  v('unisci: Libro Tre dentro Libro Quattro (2 file)', unito === 2 && await pg.evaluate(() => !Object.values(S.libri).some(l => l.titolo === 'Libro Tre')), unito);
  await pg.evaluate(() => scansionaCartella(S.cartLibri[0])); await att(500);
  v('unione rimasta dopo una nuova scansione', await pg.evaluate(() => Object.values(S.libri).find(l => l.titolo === 'Libro Quattro').file.length === 2));
  const q4 = await pg.evaluate(() => Object.values(S.libri).find(l => l.titolo === 'Libro Quattro').id);
  await pg.evaluate(id => AZ.libMenu({ dataset: { id } }), q4); await att(450); await clic('[data-a="libSepara"]'); await att(800);
  v('separa: di nuovo due libri', await pg.evaluate(() => Object.values(S.libri).some(l => l.titolo === 'Libro Tre') && Object.values(S.libri).find(l => l.titolo === 'Libro Quattro').file.length === 1));
  await pg.evaluate(id => AZ.libMenu({ dataset: { id } }), id2); await att(450); await clic('[data-a="libDividi"]'); await att(800);
  v('dividi: Libro Due diventa CD 1 e CD 2', await pg.evaluate(() => { const t = Object.values(S.libri).map(l => l.titolo); return t.includes('CD 1') && t.includes('CD 2') && !t.includes('Libro Due'); }), await pg.evaluate(() => Object.values(S.libri).map(l => l.titolo)));
  const cd1 = await pg.evaluate(() => Object.values(S.libri).find(l => l.titolo === 'CD 1').id);
  await pg.evaluate(id => AZ.libMenu({ dataset: { id } }), cd1); await att(450); await clic('[data-a="libRiunisci"]'); await att(800);
  v('riunisci: di nuovo Libro Due con 2 file', await pg.evaluate(() => { const l = Object.values(S.libri).find(l => l.titolo === 'Libro Due'); return l && l.file.length === 2 && !Object.values(S.libri).some(l => /^CD /.test(l.titolo)); }));
  await pg.evaluate(() => vaiScheda('altro')); await att(400);
  // cambio di modo: un libro solo
  await pg.evaluate(() => document.querySelector('[data-a="libCartella"]').click()); await att(450);
  await clic('[data-a="libCambiaModo"]'); await att(800);
  await clic('[data-a="libModoV"][data-v="uno"]'); await att(1200);
  v('modo "Un libro": un solo libro con 8 capitoli (resta quello in ascolto)', await pg.evaluate(id => { const l = Object.values(S.libri).filter(l => l.id !== id); return l.length === 1 && l[0].file.length === 8 && l[0].titolo === 'Audiolibri'; }, id1), await pg.evaluate(() => Object.values(S.libri).map(l => l.titolo)));
  // ricerca
  await pg.evaluate(() => { S.cartLibri[0].modo = 'autori'; return scansionaCartella(S.cartLibri[0]); }); await att(600);
  await pg.evaluate(() => vaiScheda('cerca')); await att(400);
  await pg.fill('#campo-libri', 'mezzo'); await att(700);
  v('ricerca anche nei capitoli', await pg.evaluate(() => [...document.querySelectorAll('.lib-c b')].map(x => x.textContent).join() === 'Libro Uno'));
  // statistiche: sezione Audiolibri
  await pg.evaluate(id => { window._statNative = [{ giorno: giornoDi(Date.now()), id: id + ':0', audio: 900, vero: 600 }]; return raccogliStatistiche(); }, id1);
  v('statistiche: sezione audiolibri', await pg.evaluate(() => S.stat.s.audiolibri && S.stat.s.audiolibri.v === 600));
  // un file da solo
  await pg.evaluate(() => { window._fileScelto = { uri: 'content://F/racconto.m4b', nome: 'Racconto A.m4b' }; vaiScheda('altro'); }); await att(400);
  await clic('[data-a="libAggiungiFile"]'); await att(900);
  v('file singolo: un libro col nome del file', await pg.evaluate(() => { const l = Object.values(S.libri).find(l => l.cart === 'content://F/racconto.m4b'); return l && l.titolo === 'Racconto A' && l.file.length === 1 && l.file[0].dur > 0 && S.cartLibri.some(c => c.modo === 'file'); }));
  await pg.evaluate(() => vaiScheda('altro')); await att(400);
  v('Altro: il file con la sua riga', await pg.evaluate(() => [...document.querySelectorAll('[data-a="libCartella"]')].some(x => /Racconto A\.m4bFile/.test(x.textContent))), await pg.evaluate(() => [...document.querySelectorAll('[data-a="libCartella"]')].map(x => x.textContent)));
  await pg.evaluate(() => scansionaCartella(S.cartLibri.find(c => c.modo === 'file'))); await att(400);
  v('riletto senza scansione: resta un libro', await pg.evaluate(() => Object.values(S.libri).filter(l => l.cart === 'content://F/racconto.m4b').length === 1 && !S.cartLibri.find(c => c.modo === 'file').err));
  await pg.evaluate(() => vaiScheda('libreria')); await att(300);
  // copertina da internet (risposte finte del catalogo Apple) e dal telefono
  await pg.route(/itunes\.apple\.com\/search/, r => {
    const media = /media=(\w+)/.exec(r.request().url())[1];
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ results: [{ artworkUrl100: 'https://example.com/' + media + '/a/100x100bb.jpg' }, { artworkUrl100: 'https://example.com/comune/100x100bb.jpg' }] }) });
  });
  await pg.route(/example\.com\/.*\.jpg/, r => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }));
  const idc = await pg.evaluate(() => Object.values(S.libri).find(l => l.titolo === 'Libro Quattro').id);
  await pg.evaluate(id => AZ.libMenu({ dataset: { id } }), idc); await att(450);
  await clic('[data-a="libCopertina"]'); await att(900); await foto('12-copertina');
  const ris = await pg.evaluate(() => [...document.querySelectorAll('#cop-ris img')].map(x => x.getAttribute('src')));
  v('copertine da internet a 600 px, senza doppioni', ris.length === 3 && ris.every(u => /600x600bb\.jpg$/.test(u)), ris);
  await clic('[data-a="libCopV"][data-i="1"]'); await att(500);
  v('scelta: copertina del libro', await pg.evaluate(id => S.libri[id].cop === 'https://example.com/comune/600x600bb.jpg' && S.libri[id].copMan, idc), await pg.evaluate(id => S.libri[id].cop, idc));
  await pg.evaluate(id => { window._immagineScelta = '/files/libri/' + id + '-m.jpg'; foglioCopertina(id); }, idc); await att(600);
  await clic('[data-a="libCopTel"]'); await att(500);
  v('dal telefono', await pg.evaluate(id => /-m\.jpg$/.test(S.libri[id].cop), idc));
  await pg.evaluate(id => foglioCopertina(id), idc); await att(500); await clic('[data-a="libCopOriginale"]'); await att(500);
  v('originale: torna quella della cartella o del file', await pg.evaluate(id => !S.libri[id].copMan, idc));
  // capitoli dentro un m4b
  const id4 = await pg.evaluate(() => { Lettore.stato = () => Promise.resolve({}); Lettore.libroVai = () => Promise.resolve(); const l = Object.values(S.libri).find(l => l.titolo === 'Libro Tre'); ascoltaLibro(l.id, false); AZ.apriLettore(); return l.id; }); await att(600);
  v('m4b: capitoli letti dal file', await pg.evaluate(() => /1\/3 · Prologo/.test(document.querySelector('.lt-cap').textContent)), await pg.evaluate(() => document.querySelector('.lt-cap').textContent));
  await pg.evaluate(id => Lettore._emetti('stato', { id: id + ':0', vuole: false, playing: false, pos: 250, dur: 960 }), id4); await att(300);
  v('m4b: capitolo in corso e barra sul capitolo', await pg.evaluate(() => /2\/3 · Uno/.test(document.querySelector('.lt-cap').textContent) && document.querySelector('#lt-pos').textContent === '0:50' && document.querySelector('#lt-rest').textContent === '−2:30'));
  await clic('.lt-extra [data-a="fTimer"]'); await att(450); await clic('[data-a="timerV"][data-v="ep"]'); await att(400);
  v('m4b: "Fine capitolo" si ferma a 400 s nel file', await pg.evaluate(() => window._timer.finoA === 400 && V.timerCap));
  await pg.evaluate(() => Lettore.timer(0, false)); await pg.evaluate(() => { V.timerCap = false; });
  await clic('[data-a="libCapSucc"]'); await att(300);
  v('m4b: successivo = stesso file a 400 s, con "Torna a"', await pg.evaluate(id => S.libri[id].pos.i === 0 && Math.abs(S.libri[id].pos.t - 400) < 2 && !!document.querySelector('[data-a="libTorna"]'), id4), await pg.evaluate(id => S.libri[id].pos, id4));
  await clic('[data-a="libTorna"]'); await att(300);
  v('"Torna a": di nuovo a 250 s', await pg.evaluate(id => Math.abs(S.libri[id].pos.t - 250) < 2, id4));
  await clic('.lt-extra [data-a="libCapitoli"]'); await att(500); await foto('10-capitoli-m4b');
  v('foglio Capitoli: i tre capitoli del file', await pg.evaluate(() => [...document.querySelectorAll('.lib-capitoli b')].map(x => x.textContent).join() === 'Prologo,Uno,Due'));
  await pg.evaluate(() => chiudiFoglio()); await att(400);
  // la sezione è nel menu delle sezioni
  await pg.evaluate(() => AZ.sezioni()); await att(450);
  v('menu sezioni: Audiolibri attiva', await pg.evaluate(() => !!document.querySelector('[data-a="vaiSezione"][data-v="libri"] .dx')));
  v('nessun errore di pagina', !err.length, err);
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await b.close(); process.exit(ok ? 0 : 1);
})();
