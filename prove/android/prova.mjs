// Usa l'app vera sull'emulatore: tocchi con adb, stato letto dalla WebView (CDP) e da dumpsys.
import { execSync, spawn } from 'node:child_process'; import fs from 'node:fs';
const PK = 'it.perpetux.sintonia', aspetta = ms => new Promise(r => setTimeout(r, ms));
const adb = (c, o = {}) => { try { return execSync('adb ' + c, { encoding: 'utf8', timeout: 60000, maxBuffer: 5e7, ...o }); } catch (e) { return String(e.stdout || '') + String(e.stderr || e.message); } };
const sh = c => adb(`shell "${c.replace(/"/g, '\\"')}"`);
const cmd = async q => (await fetch('http://127.0.0.1:8765/cmd?' + q)).json();
let n = 0, esiti = []; const v = (nome, c, extra) => { esiti.push([!!c, nome]); console.log((c ? 'OK   ' : 'NO   ') + nome + (!c && extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); };
const foto = nome => { try { fs.writeFileSync(`uscita/${String(++n).padStart(2, '0')}-${nome}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 5e7, timeout: 30000 })); } catch (e) { console.log('foto', nome, e.message); } };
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
async function prova(nome, f) { if (SOLO && !SOLO.includes(nome)) return; console.log('\n## ' + nome); try { await f(); } catch (e) { v(nome + ': interrotta', false, e.message); foto('errore-' + nome.replace(/\W+/g, '-')); try { if (!sh('pidof ' + PK).trim()) { avvia(); await aspetta(4000); } await collega(); } catch (x) {} } }

sh('settings put system screen_off_timeout 1800000'); sh('svc power stayon true'); sh('input keyevent 82'); sh('wm dismiss-keyguard'); await cmd('lento=0');
avvia(); await aspetta(6000); await collega();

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
  sh('cmd statusbar expand-notifications'); await aspetta(1500); foto('notifica'); sh('cmd statusbar collapse'); await aspetta(800);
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
  await js(() => { vaiScheda('libreria'); S.ordine.forEach(o => { if (o.t === 'p') o.dim = '2'; }); render(); }); await aspetta(800);
  const ordine = () => js(() => S.ordine.map(o => o.id).join()); const o1 = await ordine();
  const fuori = await js(() => [innerWidth, innerHeight]); const X = px(fuori[0] * .3), Y = py(fuori[1] * .55);
  // trascinamento da fermo
  const trascina = async (dopo) => {
    sh(`input motionevent DOWN ${X} ${Y}`); await aspetta(900); const s0 = await js(() => vista.scrollTop); const arm = await js(() => !!(tocco && tocco.armato)); let segue = 0, pag = 0;
    for (let i = 1; i <= 10; i++) { const x = X + px(4) * i, y = Y - px(28) * i; sh(`input motionevent MOVE ${x} ${y}`); await aspetta(60); const r = await js(() => ({ s: vista.scrollTop, y: fantasma ? new DOMMatrix(fantasma.style.transform).f + tocco.dy : null })); if (r.y != null && Math.abs(r.y - (y - sopra) / scala) < 12) segue++; if (Math.abs(r.s - s0) > 1) pag++; }
    sh(`input motionevent UP ${X + px(40)} ${Y - px(280)}`); await aspetta(900); return { arm, segue, pag };
  };
  let r = await trascina(); v('trascinamento da fermo', r.arm && r.segue >= 8 && !r.pag, r); v('ordine cambiato', (await ordine()) !== o1); v('niente resti', await js(() => !document.querySelector('.fantasma,.bloccato,.trascinato')));
  sh(`input swipe ${px(200)} ${py(650)} ${px(200)} ${py(200)} 120`); r = await trascina(); v('trascinamento subito dopo lo scorrimento', r.arm && r.segue >= 8 && !r.pag, r); foto('dopo-trascinamento');
  await js(() => { vista.scrollTop = 0; const c = creaCartella('Prova', ordinePodcast().slice(0, 5)); window._cid = c; render(); }); await aspetta(600); foto('cartella-griglia'); await js(() => AZ.apriCart({ dataset: { id: _cid } })); await aspetta(900); foto('cartella');
  const pn = await js(() => { const b = document.querySelector('#cartella .pann').getBoundingClientRect(); return [b.left + b.width / 2, b.bottom + 30]; }); sh(`input tap ${px(pn[0])} ${py(pn[1])}`); await aspetta(900); v('tocco nel vuoto chiude la cartella', await js(() => !V.cartella));
  await js(() => AZ.apriCart({ dataset: { id: _cid } })); await aspetta(700); sh('input keyevent 4'); await aspetta(900); v('indietro chiude la cartella', await js(() => !V.cartella));
  await js(() => AZ.apriCart({ dataset: { id: _cid } })); await aspetta(700); await tocca('#cartella [data-a="rinominaCart"]'); const pr = await js(() => ({ ih: innerHeight, vv: visualViewport.height, ot: visualViewport.offsetTop, f: document.querySelector('#foglio').getBoundingClientRect().toJSON() })); await aspetta(2500); foto('tastiera-rinomina'); await manda('Page.enable'); const cs = await manda('Page.captureScreenshot', { format: 'png' }); if (cs.result?.data) fs.writeFileSync('uscita/tastiera-cdp.png', Buffer.from(cs.result.data, 'base64')); await js(() => { const f = document.querySelector('#foglio'); f.style.outline = '1px solid #0000'; void f.offsetHeight; }); await aspetta(1500); foto('tastiera-dopo-ridisegno'); await js(() => { const f = document.querySelector('#foglio'); f.style.transition = 'none'; f.style.display = 'none'; void f.offsetHeight; f.style.display = ''; }); await aspetta(1500); foto('tastiera-dopo-forzato'); console.log('prima', JSON.stringify(pr), 'dopo', JSON.stringify(await js(() => ({ ih: innerHeight, vv: visualViewport.height, ot: visualViewport.offsetTop, pt: visualViewport.pageTop, sy: scrollY, de: document.documentElement.scrollTop, f: document.querySelector('#foglio').getBoundingClientRect().toJSON(), app: document.querySelector('#app').getBoundingClientRect().toJSON(), cls: document.querySelector('#foglio').className, campo: !!document.querySelector('#campo-t'), attivo: document.activeElement && document.activeElement.id, ua: navigator.userAgent })))); console.log(sh('dumpsys window | grep -E "mImeInsets|type=ime|ITYPE_IME|InsetsSource.*ime|mFrame.*InputMethod" | head -5'), sh('dumpsys activity top | grep -iE "webview|DecorView|content" | head -12'));
  const k = await js(() => { const b = document.querySelector('#foglio').getBoundingClientRect(), p = document.querySelector('#foglio [data-a="testoOk"]').getBoundingClientRect(); return { tasto: p.bottom, alt: innerHeight, zona: 0, vv: visualViewport.height }; }); const ime = sh('dumpsys input_method'); const imeSu = /mInputShown=true/.test(ime); const cima = +(/ITYPE_IME.*?mFrame=\[\d+,(\d+)/s.exec(sh('dumpsys window InsetsController')) || [])[1] || 0; v('tastiera aperta: il tasto Salva si vede', imeSu && k.tasto <= k.vv + 1 && (k.alt < 700 || !cima || py(k.tasto) <= cima), { ...k, imeSu, cima });
  sh('input keyevent 4'); await aspetta(800); sh('input keyevent 4'); await aspetta(800); await js(() => { vaiScheda('libreria'); }); await aspetta(500);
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
await prova('Download', async () => {
  await cmd('lento=100000'); await js(() => { const p = Object.values(S.podcast).find(p => p.titolo === 'Due'); window._d = S.ep[p.id].slice(0, 2).map(e => e.id); _d.forEach(i => scarica(puntata(i))); vaiScheda('download'); });
  v('avanza', await fino(() => S.dl[_d[0]] && S.dl[_d[0]].letti > 100000, 20000), await js(() => S.dl)); foto('download'); v('notifica del download', notif().some(x => /download/.test(x.canale || '')), notif());
  const ids = await js(() => _d); await js(() => new Promise(r => setTimeout(r, 1500)));
  // tolta dai recenti: il processo viene chiuso
  sh('input keyevent 3'); await aspetta(1500); const sl = sh('am stack list'), tk = (/taskId=(\d+): it\.perpetux\.sintonia/.exec(sl) || [])[1]; console.log('attività', tk, sh(`am stack remove ${tk}`).trim()); await aspetta(4000); console.log('processo dopo la chiusura dai recenti:', sh('pidof ' + PK).trim() || 'chiuso'); await cmd('lento=600000'); await aspetta(30000); const fin = sh(`run-as ${PK} cat files/scaricati.json`); v('finiti ad app chiusa (registro)', ids.every(i => fin.includes(i)), fin);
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
await prova('Uscita e ritorno', async () => {
  await js(() => { vaiScheda('libreria'); window._e = S.corrente; ascolta(S.corrente); }); await fino(() => playing, 8000); sh('input keyevent 4'); await aspetta(1500); v('indietro dalla libreria: app dietro, audio continua', inRiproduzione() && !/sintonia/.test((/mResumedActivity[^\n]*|topResumedActivity[^\n]*/.exec(sh('dumpsys activity activities')) || [''])[0]), media().stato);
  avvia(); await aspetta(2500); await collega(); v('al ritorno il mini lettore è allineato', await js(() => playing && !!document.querySelector('#mini .mini')));
  sh(`am force-stop ${PK}`); await aspetta(1500); avvia(); await aspetta(5000); await collega(); v('dopo l\'arresto: libreria e posizione conservate', await js(() => Object.keys(S.podcast).length === 20 && S.corrente && puntata(S.corrente).pos > 0), await js(() => [Object.keys(S.podcast).length, S.corrente, S.corrente && puntata(S.corrente).pos])); foto('riavvio');
});
console.log('\nERRORI JS:', [...new Set(console_)].join('\n') || 'nessuno'); console.log(`\nTOTALE ${esiti.filter(x => x[0]).length}/${esiti.length}`); process.exit(0);
