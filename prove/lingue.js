// Primo avvio, tema e lingue: testi rimasti in italiano, etichette tagliate, contrasto del tema scuro.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/lingue.js [cartella-schermate]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const err = []; let ok = true; const v = (n, c) => { console.log((c ? 'OK   ' : 'NO   ') + n); ok = ok && c; };
  const foto = (pg, n) => process.argv[2] ? pg.screenshot({ path: path.join(process.argv[2], n + '.png') }) : null;
  const nuovo = async (locale, scuro) => { const c = await b.newContext({ locale, colorScheme: scuro ? 'dark' : 'light', viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true }); const pg = await c.newPage(); pg.on('pageerror', e => err.push(locale + ' ' + e.message)); await pg.goto('http://127.0.0.1:8765/www/index.html'); await pg.waitForTimeout(400); return pg; };
  { // primo avvio
    const pg = await nuovo('fr-FR', true);
    v('primo avvio nella lingua del telefono', await pg.evaluate(() => document.querySelector('#avvio').classList.contains('aperto') && LINGUA === 'fr' && /Langue/.test(document.querySelector('#avvio').textContent)));
    v('tema automatico = scuro col telefono scuro', await pg.evaluate(() => document.documentElement.dataset.tema === 'scuro' && window._barre === true));
    await foto(pg, 'avvio-fr-scuro');
    await pg.tap('#avvio [data-l="de"]'); await pg.waitForTimeout(700);
    v('cambio lingua: si resta sulla scelta', await pg.evaluate(() => LINGUA === 'de' && document.querySelector('#avvio').classList.contains('aperto') && /Sprache/.test(document.querySelector('#avvio').textContent)));
    await pg.tap('#avvio [data-t="chiaro"]'); await pg.waitForTimeout(100);
    v('tema chiaro subito', await pg.evaluate(() => document.documentElement.dataset.tema === 'chiaro' && getComputedStyle(document.body).backgroundColor === 'rgb(244, 239, 230)'));
    await pg.tap('#avvio [data-inizia]'); await pg.waitForTimeout(200); await pg.reload(); await pg.waitForTimeout(500);
    v('non si ripresenta, scelte ricordate', await pg.evaluate(() => !document.querySelector('#avvio').classList.contains('aperto') && LINGUA === 'de' && document.documentElement.dataset.tema === 'chiaro'));
    v('testi per le notifiche in tedesco', await pg.evaluate(() => window._testi.canale === 'Neue Folgen'));
    await pg.context().close();
  }
  { const pg = await nuovo('ja-JP'); v('lingua non prevista: inglese', await pg.evaluate(() => LINGUA === 'en')); await pg.context().close(); }
  v('dizionario completo: cinque colonne, nessun doppione', await (async () => { const pg = await nuovo('it-IT'); const r = await pg.evaluate(() => { const l = TESTI.trim().split('\n'), k = l.map(x => x.split('|')[0]); return { corte: l.filter(x => x.split('|').length !== 5), doppie: k.filter((x, i) => k.indexOf(x) !== i) }; }); if (r.corte.length || r.doppie.length) console.log(r); await pg.context().close(); return !r.corte.length && !r.doppie.length; })());
  for (const [loc, scuro] of [['en-GB', true], ['es-ES', false], ['fr-FR', true], ['de-DE', false], ['it-IT', true]]) {
    const pg = await nuovo(loc, scuro), L = loc.slice(0, 2);
    await pg.evaluate(() => { localStorage.setItem('sintonia-avvio', '1'); document.querySelector('#avvio').classList.remove('aperto'); });
    await pg.setInputFiles('#file', path.resolve(__dirname, 'dati/prova.opml'));
    await pg.waitForFunction(() => document.querySelector('#foglio [data-a="chiudiFoglio"]'), null, { timeout: 20000 });
    const visti = {}; let tagliate = [];
    const guarda = async nome => {
      const r = await pg.evaluate(() => {
        const it = new Set(TESTI.trim().split('\n').map(x => x.split('|')).filter(c => c[0].length > 2 && LINGUA !== 'it' && T(c[0]) !== c[0]).map(c => c[0])), male = [];
        const altre = new Set(Object.values(TRADUZIONI).concat(Object.values(S.cartelle).map(c => c.nome))); // i nomi delle cartelle sono dell'utente
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
        while (n = w.nextNode()) { if (n.parentElement.closest('script,style,#avvio,.note')) continue; n.textContent.split(/ · |\n/).forEach(x => { x = x.replace(/^[\s\d/]+/, '').replace(/[\s:(]+$/, ''); if (it.has(x) && !altre.has(x)) male.push(x); }); }
        document.querySelectorAll('input[placeholder]').forEach(i => { if (it.has(i.placeholder)) male.push(i.placeholder); });
        const tag = [...document.querySelectorAll('#schede span, .azsel button, .lt-extra button, .lt-schede button, .dims button, .seg button, .due .btn, .azioni button, .griglia-scelte button')].filter(e => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 || e.getBoundingClientRect().right > innerWidth + 1)).map(e => e.textContent.trim());
        const largo = document.querySelector('#vista').scrollWidth > document.querySelector('#vista').clientWidth + 1;
        return { male, tag, largo };
      });
      r.male.forEach(x => visti[x] = nome); tagliate.push(...r.tag.map(x => nome + ': ' + x)); if (r.largo) tagliate.push(nome + ': pagina larga');
    };
    await guarda('importazione'); await pg.evaluate(() => { nascondiFoglio(); STRATI = []; foglioAperto = false; });
    await guarda('libreria'); if (L !== 'es') await foto(pg, L + '-1-libreria');
    await pg.evaluate(() => { entraSel('libreria', false); V.sel.ids[S.ordine[0].t + ':' + S.ordine[0].id] = 1; aggiornaSel(); }); await guarda('selezione'); await pg.evaluate(() => fineSel());
    await pg.evaluate(() => { entraSel('libreria', true); V.sel.ids['p:' + ordinePodcast()[0]] = 1; aggiornaSel(); }); await guarda('multipla'); await foto(pg, L + '-2-selezione'); await pg.evaluate(() => fineSel());
    await pg.evaluate(() => { const l = Object.values(S.ep).flat(); l.slice(0, 2).forEach(scarica); inCoda(l[3].id, 'fondo'); archivia(l[5], true); l[0].nuova = true; l[0].data = Date.now(); });
    for (const s of ['novita', 'coda', 'download', 'altro']) { await pg.evaluate(s => vaiScheda(s), s); await pg.waitForTimeout(s === 'download' ? 3000 : 60); await guarda(s); await foto(pg, L + '-3-' + s); }
    for (const az of ['sezioni', 'menuPiu', 'sceltaBadge', 'regoleDl', 'sceltaLingua']) { await pg.evaluate(a => AZ[a]({ dataset: {} }), az); await pg.waitForTimeout(250); await guarda(az); await pg.evaluate(() => chiudiFoglio()); await pg.waitForTimeout(250); }
    for (const k of ['autoDl', 'soloWifi', 'tieni', 'dopoAscolto', 'nonAscoltate', 'limiteGB']) { await pg.evaluate(k => foglioSceltaDl(k), k); await guarda(k); }
    await pg.evaluate(() => { foglioImpPod(ordinePodcast()[0]); }); await guarda('imp podcast');
    await pg.evaluate(() => { foglioEp(Object.values(S.ep).flat()[0].id); }); await guarda('foglio puntata');
    await pg.evaluate(() => { const e = Object.values(S.ep).flat()[0]; ascolta(e.id); e.cap = [{ t: 0, f: 8, n: 'Uno A' }, { t: 8, f: 20, n: 'Due B' }]; foglioVel(); }); await guarda('velocità');
    await pg.evaluate(() => { foglioTimer(); }); await guarda('timer'); await pg.evaluate(() => chiudiFoglio()); await pg.waitForTimeout(300);
    await pg.evaluate(() => AZ.apriLettore()); await pg.waitForTimeout(350); await guarda('lettore'); await foto(pg, L + '-4-lettore');
    for (const s of ['note', 'capitoli', 'segnalibri']) { await pg.evaluate(s => AZ.ltScheda({ dataset: { v: s } }), s); await guarda('lettore ' + s); }
    await pg.evaluate(() => chiudiStrato('lettore')); await pg.waitForTimeout(350);
    await pg.evaluate(() => { vaiScheda('libreria'); apri({ tipo: 'podcast', id: ordinePodcast()[0] }); }); await pg.waitForTimeout(250); await guarda('podcast'); await foto(pg, L + '-5-podcast');
    await pg.evaluate(() => { foglioOrdine(ordinePodcast()[0]); }); await guarda('ordine'); await pg.evaluate(() => chiudiFoglio()); await pg.waitForTimeout(250);
    await pg.evaluate(() => { AZ.cerca(); }); await pg.waitForTimeout(350); await guarda('cerca');
    await pg.evaluate(() => { vaiScheda('libreria'); S.imp.sezione = 'radio'; aggiungiPreferita({ id: 'rx', titolo: 'Onda Uno', url: 'http://127.0.0.1:8765/prove/dati/a1.wav' }); S.ordineR[0].dim = '2'; suonaRadio(S.radio.rx); }); await pg.waitForTimeout(400); await guarda('radio'); await foto(pg, L + '-6-radio');
    for (const f of ['cerca', 'generi', 'recenti', 'brani']) { await pg.evaluate(f => AZ.radioFiltro({ dataset: { v: f } }), f); await pg.waitForTimeout(80); await guarda('radio ' + f); }
    await pg.evaluate(() => AZ.apriLettore()); await pg.waitForTimeout(350); await guarda('lettore radio'); await pg.evaluate(() => chiudiStrato('lettore')); await pg.waitForTimeout(300);
    await pg.evaluate(() => { VR.f = 'pref'; render(); AZ.radioNuova(); }); await pg.waitForTimeout(200); await guarda('nuova radio');
    const m = Object.entries(visti).map(x => x.join(' @ ')); tagliate = [...new Set(tagliate)];
    v(L + ': nessun testo in italiano' + (m.length ? ' → ' + m.join(', ') : ''), !m.length);
    v(L + ': nessuna etichetta tagliata' + (tagliate.length ? ' → ' + tagliate.join(', ') : ''), !tagliate.length);
    await pg.context().close();
  }
  console.log('ERRORI:', err.length ? [...new Set(err)].join('\n') : 'nessuno');
  await b.close(); process.exit(ok && !err.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
