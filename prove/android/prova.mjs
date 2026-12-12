// Usa l'app vera sull'emulatore: tocchi con adb, stato letto dalla WebView (CDP) e da dumpsys.
import { execSync, spawn } from 'node:child_process'; import fs from 'node:fs';
const PK = 'com.perpetux.sintonia', aspetta = ms => new Promise(r => setTimeout(r, ms));
const adb = (c, o = {}) => { try { return execSync('adb ' + c, { encoding: 'utf8', timeout: 60000, maxBuffer: 5e7, ...o }); } catch (e) { return String(e.stdout || '') + String(e.stderr || e.message); } };
const sh = c => adb(`shell "${c.replace(/"/g, '\\"')}"`);
const cmd = async q => (await fetch('http://127.0.0.1:8765/cmd?' + q)).json();
let n = 0, esiti = []; const v = (nome, c, extra) => { esiti.push([!!c, nome]); console.log((c ? 'OK   ' : 'NO   ') + nome + (!c && extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); };
const foto = nome => { try { fs.writeFileSync(`uscita/${String(++n).padStart(2, '0')}-${nome}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 5e7, timeout: 30000 })); } catch (e) { console.log('foto', nome, e.message); } };
const pixel = (x, y) => { for (let k = 0; k < 4; k++) { try { const b = execSync('adb exec-out screencap', { maxBuffer: 5e7 }), w = b.readUInt32LE(0), h = b.readUInt32LE(4), o = b.length - w * h * 4 + (y * w + x) * 4; return [...b.subarray(o, o + 3)]; } catch (e) { execSync('sleep 1'); } } return [-1, -1, -1]; };
const rete = () => adb('reverse tcp:8765 tcp:8765');
let ws, idm = 0, attese = {}, console_ = [];
async function collega() {
  for (let i = 0; i < 40; i++) {
    const pid = sh('pidof ' + PK).trim().split(/\s+/)[0];
    if (pid && /^\d+$/.test(pid)) {
      adb(`forward tcp:9333 localabstract:webview_devtools_remote_${pid}`);
      try {
        const l = await (await fetch('http://127.0.0.1:9333/json')).json(), p = l.find(x => x.type === 'page' && /localhost/.test(x.url));
        if (p) {
          ws = new WebSocket(p.webSocketDebuggerUrl.replace(/ws:\/\/[^/]+/, 'ws://127.0.0.1:9333'));
          await new Promise((o, k) => { ws.onopen = o; ws.onerror = k; });
          ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && attese[d.id]) { attese[d.id](d); delete attese[d.id]; } else if (d.method === 'Runtime.exceptionThrown') console_.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
          await manda('Runtime.enable'); return;
        }
      } catch (e) {}
    }
    await aspetta(1000);
  }
  throw new Error('WebView non raggiungibile');
}
const manda = (method, params = {}) => new Promise((o, k) => { const id = ++idm; attese[id] = o; ws.send(JSON.stringify({ id, method, params })); setTimeout(() => { if (attese[id]) { delete attese[id]; k(new Error('tempo scaduto ' + method)); } }, 20000); });
async function js(f, ...a) { const r = await manda('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'errore js'); return r.result?.result?.value; }
async function fino(f, ms, ...a) { const t = Date.now(); let r; while (Date.now() - t < ms) { try { r = await js(f, ...a); if (r) return r; } catch (e) {} await aspetta(400); } return r; }
let scala = 2.6, sopra = 0;
async function misura() { const m = await js(() => ({ d: devicePixelRatio, w: innerWidth, h: innerHeight, t: getComputedStyle(document.documentElement).getPropertyValue('--top') })); scala = m.d; return m; }
const px = x => Math.round(x * scala), py = y => Math.round(y * scala) + sopra;
// la pagina non comincia in cima allo schermo: si misura dove cade un tocco
async function calibra() { await js(() => { window._cal = null; document.addEventListener('pointerdown', e => { window._cal = [e.clientX, e.clientY]; }, { capture: true, once: true }); }); sh('input tap 540 1500'); await aspetta(800); const c = await js(() => window._cal); if (c) sopra = Math.round(1500 - c[1] * scala); console.log('pagina a', sopra, 'px dalla cima'); }
async function tocca(sel, i = 0) { const r = await js((s, i) => { const e = document.querySelectorAll(s)[i]; if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel, i); if (!r) throw new Error('manca ' + sel); sh(`input tap ${px(r[0])} ${py(r[1])}`); await aspetta(700); }
const media = () => { const t = sh('dumpsys media_session'); const i = t.indexOf(PK); const s = t.slice(i, i + 3500); return { stato: (/state=PlaybackState \{state=([A-Z_]+)?\(?(\d*)/.exec(s) || []).slice(1).join(''), pos: +(/position=(\d+)/.exec(s) || [])[1], descr: (/description=([^\n]*)/.exec(s) || [])[1] || '', grezzo: s.slice(0, 1200) }; };
const inRiproduzione = () => /PLAYING|^3/.test(media().stato);
const notif = () => { const t = sh('dumpsys notification --noredact'); return t.split('NotificationRecord(').filter(x => x.startsWith('0x') && x.includes('pkg=' + PK)).map(x => ({ canale: (/channel=([^\s]+)/.exec(x) || [])[1], titolo: (/android\.title=\w* ?\(?([^)\n]*)/.exec(x) || [])[1], testo: (/android\.text=\w* ?\(?([^)\n]*)/.exec(x) || [])[1] })); };
const avvia = () => sh(`am start -W -n ${PK}/.MainActivity`);
const SOLO = fs.existsSync('solo.txt') ? fs.readFileSync('solo.txt', 'utf8').trim().split('\n') : null;
async function prova(nome, f) { if (SOLO && !SOLO.includes(nome)) return; rete(); console.log('\n## ' + nome); try { await f(); } catch (e) { v(nome + ': interrotta', false, e.message); foto('errore-' + nome.replace(/\W+/g, '-')); try { if (!sh('pidof ' + PK).trim()) { avvia(); await aspetta(4000); } await collega(); } catch (x) {} } }

sh('settings put system screen_off_timeout 1800000'); sh('svc power stayon true'); sh('input keyevent 82'); sh('wm dismiss-keyguard'); await cmd('lento=0');
avvia(); await aspetta(6000); await collega();
if (fs.existsSync('senza-grafica')) { await js(c => { const s = document.createElement('style'); s.textContent = c; document.head.appendChild(s); }, fs.readFileSync('senza-grafica', 'utf8')); console.log('grafica del lettore disattivata'); }

await prova('Primo avvio', async () => {
  const m = await misura(); console.log(JSON.stringify(m)); await calibra(); foto('primo-avvio');
  v('schermata di primo avvio', await js(() => document.querySelector('#avvio').classList.contains('aperto')));
  v('la pagina sta sotto la barra di stato', sopra > 40 || await js(() => parseFloat(getComputedStyle(document.querySelector('.av-in')).paddingTop) > 50), sopra);
  await tocca('#avvio [data-l="it"]'); await aspetta(2500); await collega();
  v('italiano', await js(() => LINGUA === 'it')); await tocca('#avvio [data-t="scuro"]'); foto('avvio-scuro'); await tocca('#avvio [data-t="chiaro"]'); await tocca('#avvio [data-inizia]');
  v('primo avvio chiuso', await js(() => !document.querySelector('#avvio').classList.contains('aperto'))); foto('libreria-vuota');
});
await prova('Importazione', async () => {
  const o = '<opml version="2.0"><body>' + ['Uno', 'Due', 'Serie', 'Capitoli', 'Cinque', 'Sei', 'Sette', 'Otto', 'Nove', 'Dieci', 'Undici', 'Dodici', 'Tredici', 'Quattordici', 'Quindici', 'Sedici', 'Diciassette', 'Diciotto', 'Diciannove', 'Venti'].map(x => `<outline type="rss" text="${x}" xmlUrl="http://127.0.0.1:8765/feed/${x}"/>`).join('') + '</body></opml>';
  js(o => importaOPML(o), o).catch(() => {}); v('20 podcast importati', await fino(() => Object.keys(S.podcast).length === 20, 60000), await js(() => Object.keys(S.podcast).length)); await aspetta(1500); foto('importazione');
  await js(() => chiudiFoglio()); await aspetta(600); foto('libreria');
});
await prova('Riproduzione', async () => {
  await js(() => { const p = Object.values(S.podcast).find(p => p.titolo === 'Uno'); window._e = S.ep[p.id][0].id; ascolta(_e); });
  v('parte', await fino(() => playing, 15000), media().grezzo.slice(0, 400)); await aspetta(3000); foto('mini');
  v('sessione multimediale attiva', inRiproduzione(), media());
  const a = await js(() => puntata(_e).pos); sh('input keyevent 26'); await aspetta(8000); const m = media(); v('schermo spento: continua', inRiproduzione(), m.stato);
  sh('input keyevent 26'); sh('input keyevent 82'); sh('wm dismiss-keyguard'); await aspetta(2500); const b = await js(() => puntata(_e).pos); v('posizione avanzata', b - a > 6, [a, b]);
  sh('input keyevent 127'); await aspetta(1200); v('tasto pausa cuffie', !(await js(() => playing))); sh('input keyevent 126'); await aspetta(1500); v('tasto play cuffie', await js(() => playing));
  const c = await js(() => puntata(_e).pos); sh('input keyevent 87'); await aspetta(1500); v('avanti cuffie = salto 30 s', (await js(() => puntata(_e).pos)) - c > 20, [c, await js(() => puntata(_e).pos)]);
  v('notifica del lettore', notif().some(x => /Uno/.test((x.titolo || '') + (x.testo || ''))), notif());
  sh('cmd statusbar expand-notifications'); await aspetta(1500); foto('notifica'); sh('cmd statusbar collapse'); await aspetta(3000);
  await tocca('#mini .mini .t'); await aspetta(800); foto('lettore'); await tocca('[data-a="fVel"]'); foto('velocita'); await tocca('#foglio [data-a="voce"]'); await aspetta(1000);
  const fx = sh('dumpsys media.audio_flinger'); v('voce più forte: effetto attivo', /oudness/.test(fx)); await js(() => chiudiFoglio()); await aspetta(600);
  sh('input keyevent 4'); await aspetta(900); v('indietro chiude il lettore', await js(() => !lettoreAperto()));
});
await prova('Capitoli', async () => {
  await js(() => { const p = Object.values(S.podcast).find(p => p.titolo === 'Capitoli'); window._c = S.ep[p.id][0].id; ascolta(_c); });
  v('capitoli letti dal file mp3', (await fino(() => (puntata(_c).cap || []).map(c => c.n).join(), 15000)) === 'Sigla,Sponsor,Intervista', await js(() => puntata(_c).cap));
  await js(() => { const e = puntata(_c); e.capVia = [e.cap[1].t]; Lettore.vai(5); }); await aspetta(800); await tocca('#mini .mini .t'); await js(() => AZ.ltScheda({ dataset: { v: 'capitoli' } })); await aspetta(400); foto('capitoli');
  sh('input keyevent 26'); await aspetta(10000); const p = media().pos; sh('input keyevent 26'); sh('input keyevent 82'); await aspetta(1500); const q = await js(() => puntata(_c).pos); v('schermo spento: capitolo saltato', q > 20, [p, q]);
  await js(() => chiudiStrato('lettore')); await aspetta(600); await js(() => Lettore.pausa());
});
await prova('Gesti', async () => {
  if (fs.existsSync('senza-rifiniture')) await js(() => { const s = document.createElement('style'); s.textContent = '.testa{position:static!important}.pagina.tinta,#lettore{background-image:none!important}#vista{overflow-anchor:auto}'; document.head.appendChild(s); });
  console.log('memoria', sh('dumpsys meminfo com.perpetux.sintonia | grep -E "TOTAL|Graphics|GL" | head -4'));
  await js(() => { vaiScheda('libreria'); S.ordine.forEach(o => { if (o.t === 'p') o.dim = '2'; }); render(); }); await aspetta(800);
  console.log('memoria dopo', sh('dumpsys meminfo com.perpetux.sintonia | grep -E "TOTAL|Graphics|GL" | head -4'));
  const ordine = () => js(() => S.ordine.map(o => o.id).join()); const o1 = await ordine();
  const fuori = await js(() => [innerWidth, innerHeight]); const X = px(fuori[0] * .3), Y = py(fuori[1] * .55);
  // trascinamento da fermo
  const trascina = async (dopo) => {
    sh(`input motionevent DOWN ${X} ${Y}`); await aspetta(900); const s0 = await js(() => vista.scrollTop); const arm = await js(() => !!(tocco && tocco.armato)); let segue = 0, pag = 0; const deltas = [];
    for (let i = 1; i <= 10; i++) { const x = X + px(4) * i, y = Y - px(28) * i; sh(`input motionevent MOVE ${x} ${y}`); await aspetta(60); const r = await js(() => ({ s: vista.scrollTop, m: vista.scrollHeight - vista.clientHeight, b: !!document.querySelector('.bloccato'), y: fantasma ? new DOMMatrix(fantasma.style.transform).f + tocco.dy : null })); if (r.y != null && Math.abs(r.y - (y - sopra) / scala) < 12) segue++; deltas.push(Math.round(r.s - s0) + '/' + r.m + (r.b ? 'b' : '')); if (Math.abs(r.s - s0) > 1) pag++; } console.log('pagina', Math.round(s0), deltas.join(' '));
    sh(`input motionevent UP ${X + px(40)} ${Y - px(280)}`); await aspetta(900); return { arm, segue, pag };
  };
  let r = await trascina(); v('trascinamento da fermo', r.arm && r.segue >= 8 && !r.pag, r); v('ordine cambiato', (await ordine()) !== o1); v('niente resti', await js(() => !document.querySelector('.fantasma,.bloccato,.trascinato')));
  sh(`input swipe ${px(200)} ${py(560)} ${px(200)} ${py(160)} 120`) /* sopra il mini lettore, che ora si apre trascinandolo in su */; r = await trascina(); v('trascinamento subito dopo lo scorrimento', r.arm && r.segue >= 8 && !r.pag, r); foto('dopo-trascinamento');
  await js(() => { vista.scrollTop = 0; const c = creaCartella('Prova', ordinePodcast().slice(0, 5)); window._cid = c; render(); }); await aspetta(600); foto('cartella-griglia'); await js(() => AZ.apriCart({ dataset: { id: _cid } })); await aspetta(900); foto('cartella');
  const pn = await js(() => { const b = document.querySelector('#cartella .pann').getBoundingClientRect(); return [b.left + b.width / 2, b.bottom + 30]; }); sh(`input tap ${px(pn[0])} ${py(pn[1])}`); await aspetta(900); v('tocco nel vuoto chiude la cartella', await js(() => !V.cartella));
  await js(() => AZ.apriCart({ dataset: { id: _cid } })); await aspetta(700); sh('input keyevent 4'); await aspetta(900); v('indietro chiude la cartella', await js(() => !V.cartella));
  await js(() => AZ.apriCart({ dataset: { id: _cid } })); await aspetta(700); await tocca('#cartella [data-a="rinominaCart"]'); const tast = async n => { const b = await js(() => { const b = document.querySelector('#foglio [data-a="testoOk"]').getBoundingClientRect(); return [b.left + 30, b.top + 12]; }); for (let s = 0; s < 12; s++) { const c = pixel(px(b[0]), py(b[1])); if (Math.abs(c[0] - 226) < 14 && Math.abs(c[1] - 83) < 14) { console.log(n, 'disegnato dopo', s, 's'); return true; } await aspetta(1000); } return false; };
  await aspetta(2000); foto('tastiera-rinomina'); v('tastiera sulla cartella: il tasto si vede', await tast('cartella')); foto('tastiera-rinomina-2');
  sh('input keyevent 4'); await aspetta(800); sh('input keyevent 4'); await aspetta(800); await js(() => { vaiScheda('libreria'); }); await aspetta(800);
  await js(() => AZ.nuovaCartella()); await aspetta(2500); foto('tastiera-libreria'); v('tastiera sulla libreria: il tasto si vede', await tast('libreria')); sh('input keyevent 4'); await aspetta(700); sh('input keyevent 4'); await aspetta(900);
});
await prova('Radio', async () => {
  await js(() => { S.imp.sezione = 'radio'; salvaStato(); for (const x of ['Alfa', 'Beta']) aggiungiPreferita({ id: 'r' + hash(x), titolo: 'Radio ' + x, url: 'http://127.0.0.1:8765/radio/' + x, img: '' }); aggiungiPreferita({ id: 'rhls', titolo: 'Radio HLS', url: 'http://127.0.0.1:8765/hls/r.m3u8', hls: true, img: '' }); vaiScheda('libreria'); suonaRadio(S.radio['r' + hash('Alfa')]); });
  v('parte', await fino(() => playing && !inCarica, 20000), await js(() => [playing, inCarica, radioKo])); v('brano in onda (ICY)', await fino(() => /Artista Alfa/.test(brano), 20000), await js(() => brano)); foto('radio');
  await aspetta(2500); v('brano nella sessione e nella notifica', /Artista Alfa/.test(media().descr) , media().descr);
  sh('input keyevent 127'); await aspetta(1500); v('pausa', !(await js(() => playing))); const c0 = (await cmd('')).radioConn; await aspetta(4000); sh('input keyevent 126'); v('ripresa in diretta (nuova connessione)', await fino(() => playing && !inCarica, 15000) && (await cmd('')).radioConn > c0, [c0, (await cmd('')).radioConn]);
  await aspetta(3500); sh('input keyevent 87'); v('avanti: radio successiva', (await fino(() => radioOra().titolo === 'Radio Beta', 8000)), await js(() => radioOra().titolo)); v('brano della nuova radio', await fino(() => /Artista Beta/.test(brano), 15000), await js(() => brano));
  await cmd('radioGiu=1'); await aspetta(14000); foto('radio-giu'); const st = await js(() => [playing, inCarica, radioKo]); await cmd('radioGiu=0'); v('caduta e riconnessione da sola', await fino(() => playing && !inCarica, 45000), [st, await js(() => [playing, inCarica, radioKo])]);
  await js(() => suonaRadio(S.radio.rhls)); v('radio HLS', await fino(() => playing && !inCarica && radioOra().titolo === 'Radio HLS', 25000), await js(() => [playing, inCarica, radioKo]));
  await tocca('#mini .mini .t'); await aspetta(700); foto('lettore-radio'); await js(() => chiudiStrato('lettore')); await aspetta(500);
  await js(() => { S.imp.sezione = 'podcast'; vaiScheda('libreria'); ascolta(_e); }); v('torna alla puntata dove era', await fino(() => playing && puntata(_e).pos > 20, 15000), await js(() => puntata(_e).pos)); await js(() => Lettore.pausa());
});
await prova('Musica', async () => {
  sh(`pm revoke ${PK} android.permission.READ_MEDIA_AUDIO`); await aspetta(1500); sh(`am force-stop ${PK}`); await aspetta(1500); avvia(); await aspetta(7000); await collega();
  await js(() => { S.imp.sezione = 'musica'; salvaStato(); M.permesso = null; M.brani = null; vaiScheda('libreria'); });
  v('senza permesso: tasto per consentire', await fino(() => !!document.querySelector('[data-a="musPermesso"]'), 10000)); foto('musica-permesso');
  sh(`pm grant ${PK} android.permission.READ_MEDIA_AUDIO`); await aspetta(800);
  await js(() => AZ.musAggiorna());
  v('6 brani letti da MediaStore', await fino(() => M.brani && M.brani.length === 6, 15000), await js(() => [M.permesso, M.ko, M.brani && M.brani.map(b => b.titolo + '/' + b.artista + '/' + b.album)]));
  v('2 album, 2 artisti', await js(() => Object.keys(M.album).length === 2 && Object.keys(M.artisti).length === 2), await js(() => [Object.values(M.album).map(a => a.nome), Object.keys(M.artisti)]));
  const a1 = await js(() => Object.values(M.album).find(a => a.nome === 'Album 1').id);
  v('copertina dell\'album letta dal file', await fino(a => !!M.cop[a], 10000, a1), await js(a => [M.cop[a], M.copFile[a]], a1));
  await aspetta(800); foto('musica-album');
  await tocca(`.alb[data-v="${a1}"]`); await aspetta(500); foto('musica-album-aperto');
  await tocca('.riga.mus', 0);
  v('parte il primo brano', await fino(() => playing && !inCarica && S.musicaOra && S.musicaOra.i === 0, 15000), await js(() => [playing, inCarica, S.musicaOra]));
  await aspetta(1500); v('sessione multimediale: titolo del brano', inRiproduzione() && /Brano 11/.test(media().descr), media());
  v('notifica con il brano', notif().some(x => /Brano 11/.test((x.titolo || '') + (x.testo || ''))), notif());
  sh('input keyevent 87'); v('avanti cuffie = brano successivo', await fino(() => S.musicaOra.i === 1, 8000), await js(() => S.musicaOra.i));
  sh('input keyevent 88'); v('indietro cuffie = brano precedente', await fino(() => S.musicaOra.i === 0, 8000), await js(() => S.musicaOra.i));
  await js(() => Lettore.vai(M.dur - 1.5)); v('a fine brano parte il successivo', await fino(() => S.musicaOra.i === 1 && playing, 12000), await js(() => [S.musicaOra.i, M.pos, M.dur]));
  sh('input keyevent 26'); await aspetta(6000); v('schermo spento: continua', inRiproduzione(), media().stato); sh('input keyevent 26'); sh('input keyevent 82'); sh('wm dismiss-keyguard'); await aspetta(2000);
  await tocca('#mini .mini .t'); await aspetta(800); foto('musica-lettore');
  await tocca('[data-a="musRipeti"]'); v('ripeti tutto nella parte nativa', (await js(() => Lettore.stato())).ripeti === 'tutti', await js(() => Lettore.stato()));
  await tocca('[data-a="musRipeti"]'); await js(() => Lettore.vai(M.dur - 1.5)); await aspetta(4000);
  v('ripeti il brano: resta sullo stesso', await js(() => S.musicaOra.i === 1 && playing), await js(() => [S.musicaOra.i, playing]));
  await tocca('[data-a="musRipeti"]'); await tocca('[data-a="musCasuale"]'); v('casuale: elenco rimescolato dall\'app, stesso ordine nella parte nativa', await fino(() => Lettore.stato().then(st => S.musicaOra.casuale && st.casuale === false && st.id === S.musicaOra.ids[S.musicaOra.i] && st.indice === S.musicaOra.i), 6000), await js(() => Lettore.stato()));
  await tocca('[data-a="musCasuale"]');
  await tocca('[data-a="musInAscolto"]'); await aspetta(600); foto('musica-elenco'); await js(() => { M.codaTocco = 0; document.querySelector('#coda-m .cq[data-i="2"] .t').click(); });
  v('tocco nell\'elenco: terzo brano', await fino(() => S.musicaOra.i === 2, 8000), await js(() => S.musicaOra.i));
  // coda: spostare l'ultimo brano subito dopo quello in ascolto; il successivo della parte nativa deve essere quello
  // (la coda qui è corta: si sposta il primo brano, già passato, subito dopo quello in ascolto)
  await js(() => { const mo = S.musicaOra; window._prima = mo.ids.join(); spostaInCoda(0, mo.i); window._dopo = mo.ids[mo.i + 1]; }); await aspetta(800);
  await js(() => Lettore.musicaPasso(1)); v('coda riordinata anche nella parte nativa', await fino(() => Lettore.stato().then(st => st.id === _dopo && S.musicaOra.ids[S.musicaOra.i] === _dopo), 8000), await js(() => Lettore.stato().then(st => [st.id, st.indice, _dopo, _prima, S.musicaOra.ids.join(), S.musicaOra.i])));
  await js(() => { M.codaTocco = 0; S.musicaOra && Lettore.musicaVai(2); }); await aspetta(1500);
  await js(() => chiudiStrato('lettore')); await aspetta(500);
  await js(() => Lettore.vai(M.dur - 1.5)); v('fine dell\'elenco: si ferma', await fino(() => !playing, 12000), await js(() => [playing, S.musicaOra.i])); await aspetta(500);
  await tocca('#mini-pp'); v('play dopo la fine: riparte dallo stesso brano', await fino(() => playing && S.musicaOra.i === 2, 8000), await js(() => [playing, S.musicaOra]));
  await js(() => { S.imp.sezione = 'podcast'; vaiScheda('libreria'); const p = Object.values(S.podcast).find(p => p.titolo === 'Uno'); window._e = S.ep[p.id][0].id; ascolta(_e); });
  v('podcast dopo la musica', await fino(() => playing && !S.musicaOra, 15000)); await aspetta(1500);
  const st = await js(() => Lettore.stato()); v('podcast: niente ripetizione né casuale rimasti', st.ripeti == null && st.casuale == null && /Uno/.test(media().descr), [st, media().descr]);
  await js(() => Lettore.pausa());
});
await prova('Dati della musica', async () => {
  await js(() => { Lettore.pausa(); S.imp.sezione = 'musica'; META.mb = 'http://127.0.0.1:8765/mb/'; META.caa = 'http://127.0.0.1:8765/caa/'; META.itunes = 'http://127.0.0.1:8765/itunes'; S.musicaVer = {}; S.musicaFix = {}; S.musicaAlb = {}; M.pila = []; M.f = 'album'; vaiScheda('libreria'); });
  await fino(() => M.brani && M.brani.length === 6, 10000);
  await tocca('.testa [data-a="musMenu"]'); await aspetta(600); foto('musica-menu'); await tocca('#foglio [data-a="metaAvvia"]');
  v('controllo dei 2 album finito', await fino(() => !VER.attiva && Object.keys(S.musicaVer).length === 2, 40000), await js(() => [VER, S.musicaVer]));
  v('corretti da soli', await js(() => Object.values(S.musicaVer).every(x => x.e === 'auto')), await js(() => S.musicaVer));
  v('titoli e artista corretti nell\'app', await fino(() => M.brani.some(b => b.titolo === 'Bràno 11') && M.brani.some(b => b.artista === 'Artista Uno') && M.brani.every(b => b.anno === 2020), 8000), await js(() => M.brani.map(b => [b.titolo, b.artista, b.anno])));
  v('copertina per l\'album che non l\'aveva', await fino(() => { const a = Object.values(M.album).find(a => a.oAlbum === 'Album 2'); return a && M.copFileMio[a.id]; }, 15000), await js(() => [S.musicaAlb, M.copFileMio]));
  v('album con copertina propria: non cambiata', await js(() => { const a = Object.values(M.album).find(a => a.oAlbum === 'Album 1'); return !(S.musicaAlb[a.k0] || {}).cop; }));
  const dim0 = +sh('stat -c %s /sdcard/Music/Prova/m21.mp3').trim();
  v('file non toccati dal controllo', /Brano 21/.test(sh('content query --uri content://media/external/audio/media --projection title')));
  await aspetta(800); foto('musica-corretta');
  const a2 = await js(() => Object.values(M.album).find(a => a.oAlbum === 'Album 2').id);
  await tocca(`.alb[data-v="${a2}"]`); await aspetta(500); await tocca('.testa [data-a="musMenuEl"]'); await aspetta(500); await tocca('#foglio [data-a="metaScrivi"]'); await aspetta(500); await tocca('#foglio [data-a="confSi"]'); await aspetta(2500);
  foto('musica-permesso-scrittura'); const t = toccaTesto(/^(Allow|Consenti|ALLOW)$/); console.log('conferma di sistema:', t);
  v('conferma di Android per modificare i file', !!t);
  let ok = false; for (let i = 0; i < 12 && !ok; i++) { await aspetta(2500); ok = /Bràno 21/.test(sh('content query --uri content://media/external/audio/media --projection title')); }
  v('tag scritti nel file (MediaStore li rilegge)', ok, sh('content query --uri content://media/external/audio/media --projection title:artist:album:year'));
  v('copertina scritta nel file', +sh('stat -c %s /sdcard/Music/Prova/m21.mp3').trim() > dim0 + 500, [dim0, sh('stat -c %s /sdcard/Music/Prova/m21.mp3').trim()]);
  await js(() => caricaLib(true)); 
  v('dopo la scrittura: dati dal file, niente correzioni per quell\'album', await fino(() => M.brani && M.brani.some(b => b.o.titolo === 'Bràno 21') && !M.brani.some(b => b.o.album === 'Album 2' && b.fix), 15000), await js(() => [M.brani.map(b => [b.o.titolo, b.fix]), Object.keys(S.musicaFix)]));
  foto('musica-scritta');
  await js(() => { S.imp.sezione = 'podcast'; vaiScheda('libreria'); });
});
await prova('Download', async () => {
  await cmd('lento=100000'); await js(() => { const p = Object.values(S.podcast).find(p => p.titolo === 'Due'); window._d = S.ep[p.id].slice(0, 2).map(e => e.id); _d.forEach(i => scarica(puntata(i))); vaiScheda('download'); });
  v('avanza', await fino(() => S.dl[_d[0]] && S.dl[_d[0]].letti > 100000, 20000), await js(() => S.dl)); foto('download'); v('notifica del download', notif().some(x => /download/.test(x.canale || '')), notif());
  const ids = await js(() => _d); await js(() => new Promise(r => setTimeout(r, 1500)));
  // tolta dai recenti: il processo viene chiuso
  sh('input keyevent 3'); await aspetta(1500); const sl = sh('am stack list'), tk = (/taskId=(\d+): com\.perpetux\.sintonia/.exec(sl) || [])[1]; console.log('attività', tk, sh(`am stack remove ${tk}`).trim()); await aspetta(4000); console.log('processo dopo la chiusura dai recenti:', sh('pidof ' + PK).trim() || 'chiuso'); await cmd('lento=600000'); await aspetta(30000); const fin = sh(`run-as ${PK} cat files/scaricati.json`); v('finiti ad app chiusa (registro)', ids.every(i => fin.includes(i)), fin);
  avvia(); await aspetta(5000); await collega(); await misura(); await js(ids => { window._d = ids; }, ids); v('finiti mentre l\'app era dietro', await fino(() => _d.every(i => puntata(i).file), 60000), await js(() => _d.map(i => [puntata(i).file, S.dl[i]])));
  const f = await js(() => puntata(_d[0]).file); v('file vero sul telefono', /lungo|\.mp3/.test(f || '') && +sh(`run-as ${PK} stat -c %s '${f}'`).trim() > 1e6 || +sh(`stat -c %s '${f}'`).trim() > 1e6, [f, sh(`ls -l '${f}'`)]);
  await cmd('lento=100000'); await js(() => { const p = Object.values(S.podcast).find(p => p.titolo === 'Due'); window._r = S.ep[p.id][3].id; scarica(puntata(_r)); vaiScheda('download'); }); await fino(() => S.dl[_r] && S.dl[_r].letti > 50000, 15000); const rid = await js(() => _r);
  sh(`am force-stop ${PK}`); await aspetta(2000); await cmd('lento=2000000'); avvia(); await aspetta(5000); await collega(); await misura(); await js((a, b) => { window._d = a; window._r = b; }, ids, rid); v('arresto forzato: riprende alla riapertura', await fino(() => puntata(_r).file, 60000), await js(() => [S.dl, puntata(_r).file]));
  await js(() => vaiScheda('download')); await aspetta(800); foto('scaricate'); const prima = await js(() => [scaricate().length, puntata(_d[0]).file]); const id0 = await js(() => document.querySelector('.gruppo .riga [data-a="dl"]').dataset.id); const file0 = await js(i => puntata(i).file, id0);
  await tocca('.gruppo .riga [data-a="dl"]'); await aspetta(600); foto('elimina'); await tocca('#foglio [data-a="confSi"]'); await aspetta(1500); v('cestino: riga sparita', (await js(() => scaricate().length)) === prima[0] - 1); v('cestino: file cancellato davvero', /No such file/.test(sh(`ls '${file0}'`)), sh(`ls '${file0}'`));
  await cmd('lento=0'); await js(() => { ascolta(_d[1]); }); v('ascolto del file scaricato', await fino(() => playing, 10000)); await js(() => Lettore.pausa());
});
await prova('Notifiche', async () => {
  await js(() => { for (const t of ['Uno', 'Serie']) { const p = Object.values(S.podcast).find(p => p.titolo === t); p.imp.avvisi = true; salvaPodcast(p.id); } sincronizzaAvvisi(); }); await aspetta(2500); await cmd('nuova=1'); sh('input keyevent 3'); await aspetta(800);
  await js(() => Sistema.controllaOra()); let l = []; for (let i = 0; i < 20; i++) { await aspetta(1500); l = notif().filter(x => /nuove/.test(x.canale || '')); if (l.length >= 2) break; }
  v('puntata nuova: notifica', l.some(x => /puntata 41/.test((x.testo || '') + (x.titolo || ''))), l); v('anche con il feed dalla più vecchia', l.some(x => /Serie/.test((x.titolo || '') + (x.testo || ''))), l); v('nessuna notifica di puntate vecchie', l.filter(x => !/puntata 41/.test((x.testo || '') + (x.titolo || ''))).filter(x => x.testo).length === 0, l);
  sh('cmd statusbar expand-notifications'); await aspetta(1800); foto('notifiche-nuove'); sh('cmd statusbar collapse'); avvia(); await aspetta(1500);
});
await prova('Tema', async () => {
  await js(() => { cambiaTema('auto'); }); sh('cmd uimode night yes'); await aspetta(2500); v('automatico: scuro col telefono scuro', await js(() => document.documentElement.dataset.tema === 'scuro'), await js(() => [document.documentElement.dataset.tema, temaSistemaScuro])); await js(() => vaiScheda('libreria')); await aspetta(600); foto('scuro-libreria'); await js(() => vaiScheda('altro')); await aspetta(500); foto('scuro-altro');
  sh('input keyevent 3'); await aspetta(800); sh('cmd uimode night no'); await aspetta(800); avvia(); await aspetta(2500); await collega(); v('di nuovo chiaro al ritorno', await js(() => document.documentElement.dataset.tema === 'chiaro'), await js(() => [document.documentElement.dataset.tema, temaSistemaScuro])); await js(() => vaiScheda('libreria')); await aspetta(500); foto('chiaro-libreria');
  for (const l of ['en', 'de']) { js(l => cambiaLingua(l), l).catch(() => {}); await aspetta(3000); await collega(); v('lingua ' + l, await js(l => LINGUA === l, l)); foto('lingua-' + l); } js(() => cambiaLingua('it')).catch(() => {}); await aspetta(3000); await collega();
});
await prova('Rifiniture', async () => {
  await js(() => { cambiaTema('chiaro'); S.imp.sezione = 'podcast'; vaiScheda('libreria'); vista.scrollTop = 0; window._e = Object.values(S.ep)[0][0].id; ascolta(_e); }); await fino(() => playing, 10000); await aspetta(1500);
  const cop1 = await fino(() => { const p = S.podcast[puntata(_e).pid]; return p.cop; }, 20000); v('copertina salvata sul telefono', cop1, cop1);
  const w = await js(() => [innerWidth, innerHeight]); sh(`input swipe ${px(w[0] / 3)} ${py(w[1] - 110)} ${px(w[0] / 3)} ${py(w[1] - 320)} 250`); await aspetta(1200); v('mini lettore in su: si apre', await js(() => lettoreAperto())); await aspetta(800); foto('lettore-tinta'); v('colore della copertina', await js(() => !!document.querySelector('#lettore').style.backgroundColor), await js(() => document.querySelector('#lettore .lt-cop img') && document.querySelector('#lettore .lt-cop img').src));
  await js(() => Lettore.pausa()); await aspetta(900); foto('lettore-pausa'); await js(() => { window._tl = []; ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(t => $('#lettore').addEventListener(t, e => _tl.push(t.slice(5, 9) + (e.touches[0] ? Math.round(e.touches[0].clientY) : '') + (e.cancelable ? 'c' : '') + (e.defaultPrevented ? 'p' : '')), { capture: true, passive: true })); }); sh(`input swipe ${px(w[0] / 2)} ${py(260)} ${px(w[0] / 2)} ${py(600)} 260`); await aspetta(1200); v('lettore trascinato giù: si chiude', await js(() => !lettoreAperto() && document.querySelector('#lettore').style.transform === ''));
  console.log('tocchi lettore', await js(() => JSON.stringify({ tl: _tl, tr: $('#lettore').style.transform, cls: $('#lettore').className, h: innerHeight, el: (document.elementFromPoint(innerWidth / 2, 260) || {}).className })));
  foto('libreria-finale');
  await js(() => { const p = Object.keys(S.podcast)[1]; apri({ tipo: 'podcast', id: p }); }); await aspetta(1500); foto('podcast-tinta'); sh('input keyevent 4'); await aspetta(700);
  await js(() => { const c = S.ordine.find(o => o.t === 'c'); if (c) c.dim = 'larga'; render(); vista.scrollTop = 0; }); await aspetta(800); foto('cartella-larga');
});
await prova('Audiolibri e novità native', async () => {
  // libro con due file in streaming dal server di prova (la scelta della cartella di Android non si automatizza)
  await js(() => {
    window._tp = 0; Lettore.on('timerProlungato', () => { window._tp++; });
    S.libri.bT = { id: 'bT', src: 'tel', cart: 'x', titolo: 'Libro di prova', autore: 'Autore A', file: [{ uri: 'http://127.0.0.1:8765/audio/lungo.mp3?l=1', nome: 'Primo', dur: 600 }, { uri: 'http://127.0.0.1:8765/audio/capitoli.mp3?l=2', nome: 'Secondo', dur: 0 }], pos: { i: 0, t: 0 }, gruppo: 'nuovo', segni: [] };
    ascoltaLibro('bT');
  });
  v('libro: parte il primo file', await fino(() => playing && Lettore.stato().then(s => s.id === 'bT:0' && s.pos > 1), 20000), await js(() => Lettore.stato()));
  v('libro: sessione multimediale col titolo del capitolo', /Primo/.test(media().descr) || /Libro di prova/.test(media().grezzo), media().descr);
  await js(() => vaiCapitolo(1, 5)); 
  v('libro: capitolo 2 dal nativo', await fino(() => Lettore.stato().then(s => s.id === 'bT:1' && s.pos >= 5), 15000), await js(() => Lettore.stato()));
  await aspetta(7000);
  const pos = await js(() => Lettore.posizioni());
  v('libro: posizione salvata dal servizio con l\'indice del file', pos.some(x => x.id === 'bT' && x.i === 1 && x.pos > 5), pos);
  const st = await js(() => Lettore.statistiche());
  v('statistiche: ascolto contato dal servizio', st.some(x => /^bT:/.test(x.id) && x.vero >= 4), st);
  // timer a fine capitolo: pausa a una posizione precisa
  const fino_ = await js(() => Lettore.stato().then(s => { Lettore.timer(0, false, s.pos + 4); return s.pos + 4; }));
  v('timer a fine capitolo: pausa lì', await fino(() => !playing, 15000) && (await js(() => Lettore.stato().then(s => s.pos))) >= fino_ - 1, await js(() => Lettore.stato()));
  // scuoti per prolungare: timer di 1 minuto, accelerometro dell'emulatore scosso
  await js(() => { Lettore.play(); Lettore.timer(1, false); }); await aspetta(1500);
  adb('emu sensor set acceleration 0:40:9.8'); await aspetta(400); adb('emu sensor set acceleration 0:0:9.8'); await aspetta(1500);
  v('scuoti: timer prolungato', await fino(() => window._tp > 0, 5000), await js(() => window._tp));
  await js(() => Lettore.timer(0, false));
  const sc = sh('dumpsys shortcut');
  v('scorciatoie dell\'icona registrate', /riprendi|coda/.test(sc.slice(sc.indexOf(PK), sc.indexOf(PK) + 20000)), sc.length);
  // capitoli scritti dentro i file (CapitoliFile.java): m4b Nero, m4b QuickTime, mp3 ID3 CHAP
  execSync('python3 capitoli-finti.py /tmp/capf');
  const dir = '/sdcard/Android/data/' + PK + '/files';
  for (const f of ['cap-nero.m4b', 'cap-qt.m4b', 'cap.mp3']) adb(`push /tmp/capf/${f} ${dir}/${f}`);
  adb(`push dati/libro.m4b ${dir}/libro.m4b`);
  const cf = await js(d => LibriN.dati(['cap-nero.m4b', 'cap-qt.m4b', 'cap.mp3', 'libro.m4b'].map(n => ({ uri: 'file://' + d + '/' + n, nome: n, cop: '' }))).then(r => Object.keys(r).map(k => k.split('/').pop() + '=' + (r[k].cap || []).map(c => c.t + ':' + c.n).join(','))), dir);
  console.log('capitoli nei file', JSON.stringify(cf));
  v('capitoli Nero (chpl) nell\'m4b', cf.some(x => x === 'cap-nero.m4b=0:Apertura,90.5:Seconda parte,300:Finale'), cf);
  v('capitoli QuickTime nell\'m4b', cf.some(x => x === 'cap-qt.m4b=0:Inizio,60:Àncora,180:Coda'), cf);
  v('m4b scritto da ffmpeg: Sigla, Sponsor, Intervista', cf.some(x => /^libro\.m4b=0:Sigla,10(\.\d+)?:Sponsor,20(\.\d+)?:Intervista$/.test(x)), cf);
  v('capitoli ID3 CHAP nell\'mp3, in ordine', cf.some(x => x === 'cap.mp3=0:Primo,45:Secondo,99:Terzo è qui'), cf);
  await js(() => { Lettore.pausa(); delete S.libri.bT; S.libroOra = null; salvaStato(); renderMini(); });
});
await prova('Audiobookshelf vero', async () => {
  adb('reverse tcp:13378 tcp:13378');
  const okSrv = await js(() => fetch('http://127.0.0.1:13378/status').then(r => r.ok, () => false));
  v('server Audiobookshelf raggiungibile', okSrv);
  if (!okSrv) return;
  await js(() => { S.imp.sezione = 'libri'; vaiScheda('libreria'); return Abs.accedi('http://127.0.0.1:13378', 'root', 'rootpw').then(() => Abs.aggiorna()); });
  const s0 = await js(() => ({ acc: !!(S.absSrv && S.absSrv.acc), ref: !!(S.absSrv && S.absSrv.ref), libri: Object.values(S.libri).filter(l => l.src === 'abs').map(l => ({ t: l.titolo, a: l.autore, d: durLibro(l) })) }));
  console.log('abs: dopo l\'accesso', JSON.stringify(s0));
  v('accesso: token d\'accesso e di rinnovo', s0.acc && s0.ref, s0);
  const lb = s0.libri.find(l => /Libro ABS/.test(l.t));
  v('libro della libreria con autore e durata', !!lb && lb.a === 'Autore R' && lb.d > 250, s0.libri);
  if (!lb) return;
  foto('abs-libreria');
  await js(() => { const l = Object.values(S.libri).find(l => l.src === 'abs'); window._absId = l.id; window._absItem = l.abs.item; return ascoltaLibro(l.id); });
  v('streaming con il token nell\'intestazione: suona', await fino(() => Lettore.stato().then(s => s.id === _absId + ':0' && s.playing && s.pos > 2), 25000), await js(() => Lettore.stato()));
  const caps = await js(() => capitoliLibro(S.libri[_absId]).map(c => Math.round(c.t) + ':' + c.n).join());
  v('capitoli dal server: Apertura, Centro, Chiusura', caps === '0:Apertura,60:Centro,180:Chiusura', caps);
  const tr = await js(() => S.libri[_absId].file.map(f => ({ uri: f.uri, dur: f.dur, inizio: f.inizio })));
  console.log('abs: tracce', JSON.stringify(tr));
  v('traccia senza token nell\'indirizzo', tr.length === 1 && !/token=/.test(tr[0].uri), tr);
  await js(() => vaiCapitolo(0, 70)); await aspetta(3000);
  await js(() => { VA.sync = 0; }); await aspetta(2500); await js(() => Lettore.pausa()); await aspetta(2500);
  const pr = await js(() => Abs.chiamata('GET', '/api/me/progress/' + _absItem).catch(e => ({ errore: e.message })));
  console.log('abs: avanzamento sul server', JSON.stringify(pr));
  v('avanzamento salvato sul server (dopo 70 s)', pr && pr.currentTime >= 70, pr);
  await js(() => AZ.libSegna()); await aspetta(1500);
  const bm = await js(() => Abs.chiamata('GET', '/api/me').then(m => (m.bookmarks || []).filter(b => b.libraryItemId === _absItem)));
  v('segnalibro salvato sul server', bm.length >= 1 && bm[0].time >= 70, bm);
  // download della traccia con l'intestazione Authorization (ScaricaWorker)
  await js(() => absScarica(S.libri[_absId]));
  v('download della traccia', await fino(() => S.libri[_absId].file.every(f => f.loc), 40000), await js(() => [S.libri[_absId].file, VA.dl]));
  await js(() => Abs.esci());
  v('scollegato', await js(() => !S.absSrv && !Object.values(S.libri).some(l => l.src === 'abs')));
  await js(() => { S.imp.sezione = 'podcast'; vaiScheda('libreria'); });
});
await prova('Widget, Android Auto e voce', async () => {
  await js(() => { S.imp.sezione = 'podcast'; vaiScheda('libreria'); const p = Object.values(S.podcast).find(p => p.titolo === 'Uno'); window._w = S.ep[p.id][2].id; ascolta(_w); });
  v('parte una puntata', await fino(() => playing, 15000));
  await aspetta(2500);
  const wp = sh('run-as ' + PK + ' cat shared_prefs/sintonia-widget.xml');
  v('widget: titolo e stato scritti dal servizio', /Uno: puntata/.test(wp) && /name="suona" value="true"/.test(wp), wp.slice(0, 400));
  const aw = sh('dumpsys appwidget');
  v('widget 4×1 e 4×2 registrati', /WidgetLettore\b/.test(aw) && /WidgetLettoreGrande/.test(aw), aw.length);
  // voce più chiara e volume uniforme: effetto DynamicsProcessing sulla sessione audio
  await js(() => { S.imp.chiara = true; S.imp.uniforme = true; return elaborazioneAudio(); }); await aspetta(1500);
  const fx = sh('dumpsys media.audio_flinger');
  v('voce più chiara: effetto Dynamics Processing attivo', /[Dd]ynamics ?[Pp]rocessing/.test(fx), fx.length);
  await js(() => { S.imp.chiara = false; S.imp.uniforme = false; return elaborazioneAudio(); });
  // Android Auto: libreria sfogliata come fa l'auto
  await js(() => { S.libri.bA = { id: 'bA', src: 'tel', cart: 'x', titolo: 'Libro Auto', autore: 'Autore A', file: [{ uri: 'http://127.0.0.1:8765/audio/lungo.mp3?a=1', nome: 'Primo', dur: 600 }, { uri: 'http://127.0.0.1:8765/audio/lungo.mp3?a=2', nome: 'Secondo', dur: 600 }], pos: { i: 1, t: 12 }, gruppo: 'corrente', ultimo: Date.now(), segni: [] }; scriviAutoOra(); });
  await aspetta(1500);
  const r = await js(() => Plug.autoSfoglia({ id: 'radice' }).then(x => x.voci.map(v => v.id)));
  console.log('auto: radice', JSON.stringify(r));
  v('auto: Coda, Novità, Podcast, Audiolibri', ['coda', 'novita', 'podcast', 'libri'].every(k => r.includes(k)), r);
  const pods = await js(() => Plug.autoSfoglia({ id: 'podcast' }).then(x => x.voci));
  v('auto: elenco dei podcast sfogliabili', pods.length >= 3 && pods.every(x => x.sfogliabile), pods.slice(0, 3));
  const uno = pods.find(x => x.t === 'Uno');
  const eps = await js(id => Plug.autoSfoglia({ id }).then(x => x.voci), uno ? uno.id : '');
  v('auto: puntate suonabili', eps.length > 3 && eps.every(x => x.suonabile), eps.slice(0, 2));
  // scelta in auto: si manda il solo id
  await js(id => Plug.autoSuona({ id }), eps[4].id);
  v('auto: parte la puntata scelta', await fino(id => Lettore.stato().then(s => s.id === id && s.playing), 15000, eps[4].id), await js(() => Lettore.stato()));
  await js(() => Plug.autoSuona({ id: 'libro:bA' }));
  v('auto: un libro parte dal suo capitolo (2) e dal punto (12 s)', await fino(() => Lettore.stato().then(s => s.id === 'bA:1' && s.playing && s.pos >= 11), 15000), await js(() => Lettore.stato()));
  // tornando nell'app si adotta quello che suona
  const ad = await js(() => Lettore.stato().then(st => adottaNativo(st) && S.libroOra === 'bA'));
  v('ritorno nell\'app: adotta il libro partito in auto', ad);
  await js(() => { Lettore.pausa(); delete S.libri.bA; S.libroOra = null; salvaStato(); renderMini(); });
});
await prova('Rete che cade', async () => {
  await js(() => { window._l2 = []; Lettore.on('fine', d => _l2.push('fine ' + JSON.stringify(d))); const a = window.ascolta; window.ascolta = function (id, pos, auto) { _l2.push('ascolta ' + id + ' auto=' + auto + ' ' + (new Error().stack || '').split('\n').slice(2, 5).join(' | ')); return a.apply(this, arguments); }; const f = window.finita; window.finita = function () { _l2.push('finita corrente=' + S.corrente); return f.apply(this, arguments); }; });
  await cmd('lento=20000'); await js(() => { const p = Object.values(S.podcast).find(p => p.titolo === 'Sei'); window._n = S.ep[p.id][0].id; ascolta(_n); }); for (let k = 0; k < 4; k++) { await aspetta(4000); console.log('rete: partenza ' + k, JSON.stringify(await js(() => Lettore.stato())), JSON.stringify(await js(() => [S.corrente === _n, playing, inCarica, S.libroOra, S.radioOra, !!S.musicaOra]))); }
  console.log('rete: registro', JSON.stringify(await js(() => window._l2)));
  v('parte in streaming', await fino(() => Lettore.stato().then(s => s.id === _n && s.playing && s.pos > 1), 30000)); // l'audio vero, non solo la richiesta di partire console.log('rete: partita', JSON.stringify(await js(() => Lettore.stato())), await js(() => S.corrente === _n));
  await cmd('audioGiu=1'); await js(() => Lettore.vai(400)); await aspetta(1500); console.log('rete: dopo il salto', JSON.stringify(await js(() => Lettore.stato())), await js(() => puntata(_n).pos));
  await aspetta(13500); foto('rete-giu'); const giu = await js(() => [playing, inCarica, puntata(_n).pos]); console.log('rete: giù', JSON.stringify(await js(() => Lettore.stato())));
  await cmd('audioGiu=0&lento=0'); await aspetta(1500);
  await js(() => { window._log = []; const c = Lettore.carica, p = Lettore.play; Lettore.carica = o => { _log.push('carica ' + o.id + ' ' + o.pos); return c(o); }; Lettore.play = () => { _log.push('play'); return p(); }; });
  await js(() => AZ.pp()); await aspetta(3000); console.log('rete: dopo play', JSON.stringify(await js(() => Lettore.stato())), JSON.stringify(await js(() => window._log))); v('torna la rete: il tasto play riparte dallo stesso punto', await fino(() => playing && puntata(_n).pos > 395 && puntata(_n).pos < 440, 15000), [giu, await js(() => [playing, inCarica, puntata(_n).pos])]);
  await js(() => Lettore.pausa()); await aspetta(800); await cmd('audioGiu=1'); await js(() => Lettore.vai(100)); await aspetta(14000); await cmd('audioGiu=0'); sh('input keyevent 126'); v('anche col tasto delle cuffie', await fino(() => playing, 15000), await js(() => [playing, puntata(_n).pos])); await js(() => Lettore.pausa());
});
await prova('Testo grande', async () => {
  sh('settings put system font_scale 1.3'); await aspetta(3500); avvia(); await aspetta(2500); await collega(); await misura();
  for (const s of ['libreria', 'novita', 'download', 'altro']) { await js(s => vaiScheda(s), s); await aspetta(700); foto('grande-' + s); const r = await js(() => [...document.querySelectorAll('#schede span, .seg button, .chip, .btn, .testa h1')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 2).map(e => e.textContent.trim())); v('testo grande, ' + s + ': niente tagliato', !r.length, r); }
  await js(() => { ascolta(Object.values(S.ep)[0][0].id); AZ.apriLettore(); }); await aspetta(1500); foto('grande-lettore'); v('testo grande: lettore tutto visibile', await js(() => { const x = document.querySelector('.lt-extra').getBoundingClientRect(); return x.bottom <= innerHeight + 1; }), await js(() => [document.querySelector('.lt-extra').getBoundingClientRect().bottom, innerHeight])); await js(() => { Lettore.pausa(); return chiudiStrato('lettore'); }); sh('settings put system font_scale 1.0'); await aspetta(3000); avvia(); await aspetta(2000); await collega(); await misura();
});
// tocca un elemento di un'altra app (scelta dei file di Android) cercandolo per testo
function toccaTesto(re) {
  sh('uiautomator dump /sdcard/u.xml'); const x = sh('cat /sdcard/u.xml');
  for (const m of x.matchAll(/<node [^>]*?text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)) {
    if (re.test(m[1])) { sh(`input tap ${(+m[2] + +m[4]) >> 1} ${(+m[3] + +m[5]) >> 1}`); return m[1]; }
  }
  return null;
}
await prova('Copia completa', async () => {
  sh('rm -rf /sdcard/Download/sintonia-*.json /sdcard/Download/Sintonia');
  const pid1 = sh('pidof ' + PK).trim();
  const info = await js(() => { S.imp.zavorra = 'x'.repeat(12000000); salvaStato(); window._toast = []; const t = window.toast; window.toast = m => { _toast.push(m); t(m); }; esportaCopia(); return Object.keys(S.podcast).length; });
  await aspetta(6000); foto('copia-salvata');
  const pid2 = sh('pidof ' + PK).trim();
  const ls = sh('ls -l /sdcard/Download/Sintonia/'); const dim = +((/\s(\d+)\s+\S+\s+\S+\s+sintonia-[\d-]+(?:\s\(\d+\))?\.json/.exec(ls) || [])[1] || 0);
  v('copia: l\'app resta aperta', pid1 && pid1 === pid2, [pid1, pid2]);
  v('copia: file di oltre 12 MB in Download/Sintonia', dim > 12e6, ls);
  if (pid2 !== pid1) { await aspetta(3000); await collega(); }
  v('copia: messaggio "Copia salvata"', await fino(() => (window._toast || []).some(m => m.indexOf(T('Copia salvata')) === 0), 3000), await js(() => window._toast));
  // ripristino: si svuota la zavorra e si rilegge il file
  await js(() => { S.imp.zavorra = ''; window.conferma = () => Promise.resolve(true); });
  await manda('Runtime.evaluate', { expression: 'AZ.ripristina()', userGesture: true }); // la scelta del file vuole un gesto
  await aspetta(3500); foto('ripristino-scelta');
  let f = toccaTesto(/^sintonia-[\d-]+.*\.json$/);
  if (!f) { // la scelta si apre altrove: menu delle posizioni → Download → Sintonia
    sh('uiautomator dump /sdcard/u.xml'); const x = sh('cat /sdcard/u.xml'); const m = /content-desc="(Show roots|Mostra radici|Mostra origini)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(x);
    if (m) { sh(`input tap ${(+m[2] + +m[4]) >> 1} ${(+m[3] + +m[5]) >> 1}`); await aspetta(1500); }
    toccaTesto(/^(Downloads|Download)$/); await aspetta(2000); toccaTesto(/^Sintonia$/); await aspetta(2000); foto('ripristino-cartella');
    f = toccaTesto(/^sintonia-[\d-]+.*\.json$/);
  }
  await aspetta(5000);
  v('ripristino: file scelto', f, sh('cat /sdcard/u.xml').slice(0, 300));
  v('ripristino: libreria e impostazioni tornano', await fino(n => (S.imp.zavorra || '').length === 12000000 && Object.keys(S.podcast).length === n, 8000, info), await js(() => [(S.imp.zavorra || '').length, Object.keys(S.podcast).length]));
  await js(() => { delete S.imp.zavorra; salvaStato(); });
});
await prova('Uscita e ritorno', async () => {
  await js(() => { vaiScheda('libreria'); window._e = S.corrente; ascolta(S.corrente); }); await fino(() => playing, 8000); sh('input keyevent 4'); await aspetta(1500); v('indietro dalla libreria: app dietro, audio continua', inRiproduzione() && !/sintonia/.test((/mResumedActivity[^\n]*|topResumedActivity[^\n]*/.exec(sh('dumpsys activity activities')) || [''])[0]), media().stato);
  avvia(); await aspetta(2500); await collega(); v('al ritorno il mini lettore è allineato', await js(() => playing && !!document.querySelector('#mini .mini')));
  sh(`am force-stop ${PK}`); await aspetta(1500); avvia(); await aspetta(5000); await collega(); v('dopo l\'arresto: libreria e posizione conservate', await js(() => Object.keys(S.podcast).length === 20 && S.corrente && puntata(S.corrente).pos > 0), await js(() => [Object.keys(S.podcast).length, S.corrente, S.corrente && puntata(S.corrente).pos])); foto('riavvio');
});
await prova('Posizione ad app uccisa', async () => {
  // l'app in secondo piano può essere fermata da Android mentre l'audio continua: la posizione deve venire dal servizio
  await js(() => { vaiScheda('libreria'); const p = Object.values(S.podcast).find(p => p.titolo === 'Due'); window._e = S.ep[p.id][1].id; ascolta(_e); });
  await fino(() => playing && puntata(_e).pos > 1, 15000);
  await js(() => Lettore.vai(100)); await aspetta(1500);
  // da qui l'app non salva più nulla (come una WebView fermata dal sistema)
  await js(() => { window.salvaPodcastSubito = function () {}; window.salvaPodcast = function () {}; window.salvaPuntata = function () {}; });
  const t0 = Date.now(); sh('input keyevent 3'); await aspetta(13000);
  const dove = await js(() => Lettore.stato().then(s => s.pos)).catch(() => null);
  sh(`am force-stop ${PK}`); const t1 = Date.now(); await aspetta(1500); avvia(); await aspetta(6000); await collega();
  const pos = await fino(() => S.corrente && puntata(S.corrente) && puntata(S.corrente).pos, 8000);
  console.log('posizione prima dell\'arresto', dove, 'dopo', pos, 'secondi passati', (t1 - t0) / 1000);
  v('dopo l\'arresto la puntata riprende dal punto del servizio (non da 1:40)', pos > 105 && (dove == null || Math.abs(pos - dove) < 7), [dove, pos]);
  v('lettore preparato su quel punto', await fino(p => Lettore.stato().then(s => s.pronto && Math.abs(s.pos - p) < 3), 10000, pos), await js(() => Lettore.stato()));
});
await prova('Backup di Android', async () => {
  // trasporto locale: stesso limite di 25 MB del backup su Google Drive
  sh('bmgr enable true'); sh('bmgr transport com.android.localtransport/.LocalTransport'); await aspetta(1000);
  const prima = await js(() => ({ n: Object.keys(S.podcast).length, scaricate: scaricate().length, pos: (puntata(S.corrente) || {}).pos || 0, lingua: localStorage.getItem('sintonia-lingua') }));
  const ext = sh(`du -sk /sdcard/Android/data/${PK}/files 2>/dev/null`); console.log('scaricate prima', JSON.stringify(prima), 'spazio esterno', ext.trim());
  const b = sh(`bmgr backupnow ${PK}`); console.log(b.trim().split('\n').slice(-3).join(' | '));
  v('backup: riuscito sotto i 25 MB', /Success/i.test(b) && !/quota|rejected|error/i.test(b), b.slice(-400));
  sh(`pm clear ${PK}`); await aspetta(2000);
  const sets = sh('bmgr list sets'); const tok = (/^\s*([0-9a-f]+)\s*:/m.exec(sets) || [])[1]; console.log('set', sets.trim().replace(/\n/g, ' | '));
  const r = sh(`bmgr restore ${tok} ${PK}`); console.log('ripristino', r.trim().split('\n').slice(-3).join(' | ')); await aspetta(3000);
  avvia(); await aspetta(7000); await collega(); await aspetta(2000);
  const dopo = await fino(() => Object.keys(S.podcast).length && { n: Object.keys(S.podcast).length, scaricate: scaricate().length, pos: (puntata(S.corrente) || {}).pos || 0, lingua: localStorage.getItem('sintonia-lingua'), cop: Object.values(S.podcast).filter(p => p.cop).length }, 15000);
  console.log('dopo', JSON.stringify(dopo));
  v('backup: libreria ripristinata', dopo && dopo.n === prima.n, [prima, dopo]);
  v('backup: avanzamento ripristinato', dopo && Math.abs(dopo.pos - prima.pos) < 30, [prima.pos, dopo && dopo.pos]);
  v('backup: nessuna puntata scaricata fantasma', dopo && dopo.scaricate === 0, dopo);
});
console.log('\nERRORI JS:', [...new Set(console_)].join('\n') || 'nessuno'); console.log(`\nTOTALE ${esiti.filter(x => x[0]).length}/${esiti.length}`); process.exit(0);
