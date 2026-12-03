// Avvia l'app con un ponte nativo finto (come su Android) e controlla che si disegni.
// Uso: NODE_PATH=/tmp/pw/node_modules node prove/nativo-finto.js [schermata.png]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const pg = await b.newPage({ locale: 'it-IT', viewport: { width: 390, height: 844 } }); await pg.addInitScript(() => localStorage.setItem('sintonia-avvio', '1'));
  const errori = [], chiamate = [];
  pg.on('pageerror', e => errori.push(e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errori.push(m.text()); if (m.text().startsWith('NATIVO')) chiamate.push(m.text()); });
  await pg.addInitScript(() => {
    // il minimo che native-bridge.js mette a disposizione su Android
    const metodi = ['carica', 'play', 'pausa', 'vai', 'salta', 'velocita', 'salti', 'silenzi', 'voce', 'leggiCapitoli', 'ferma', 'leggiStato', 'timer', 'scarica', 'annullaDownload', 'statoDownload', 'downloadRegistrato', 'elimina', 'spazio', 'preparaFile', 'salvaInDownload', 'fileMancanti', 'salvaFile', 'rete', 'esci', 'copertina', 'leggiAvviso', 'permessoNotifiche', 'impostaAvvisi', 'controllaOra', 'temaSistema', 'barre', 'testi', 'addListener', 'removeAllListeners'];
    window.androidBridge = { postMessage: () => {} };
    window.Capacitor = {
      Plugins: {},
      PluginHeaders: [{ name: 'SintoniaPlayer', methods: metodi.map(n => ({ name: n, rtype: n === 'addListener' ? 'callback' : 'promise' })) }],
      getPlatform: () => 'android',
      isNativePlatform: () => true,
      isPluginAvailable: n => n === 'SintoniaPlayer',
      nativePromise: (p, m, o) => { console.log('NATIVO ' + p + '.' + m); return Promise.resolve(m === 'spazio' ? { usati: 0, liberi: 1e10 } : m === 'leggiStato' ? { pronto: false } : {}); },
      nativeCallback: (p, m) => { console.log('NATIVO ' + p + '.' + m); return 'cb' + Math.random(); },
      removeListener: () => Promise.resolve(),
      handleError: e => console.error(e),
      DEBUG: false
    };
  });
  await pg.goto('http://127.0.0.1:8765/www/index.html');
  await pg.waitForTimeout(1200);
  const schede = await pg.$$eval('#schede button', l => l.length);
  if (process.argv[2]) await pg.screenshot({ path: process.argv[2] });
  console.log('schede disegnate:', schede);
  console.log('chiamate native:', [...new Set(chiamate)].join(', ') || 'nessuna');
  console.log('ERRORI:', errori.length ? errori.join('\n') : 'nessuno');
  await b.close();
  process.exit(schede === 5 && !errori.length && chiamate.some(c => /addListener/.test(c)) ? 0 : 1);
})();
