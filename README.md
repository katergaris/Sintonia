# Sintonia — podcast e media player

App Android per ascoltare podcast: gratuita, senza pubblicità, senza account e senza funzioni a pagamento.
Tutto resta sul telefono.

## Cosa fa (0.1)
- Ricerca dei podcast (catalogo pubblico di Apple Podcasts) o aggiunta da indirizzo RSS
- Importazione ed esportazione **OPML** (anche da Pocket Casts, AntennaPod, Podcast Addict…)
- Libreria a griglia con **cartelle di più dimensioni** (piccola, media, grande, larga), podcast 1×1, 2×1 o 2×2,
  ordine personale trascinando, 3–5 colonne
- Novità, coda riordinabile con "mischia", download con schermata unica e regole per podcast
  (scarica le nuove, tieni le ultime N, elimina dopo l'ascolto)
- Lettore in background con notifica, schermata di blocco e cuffie; velocità 0,8–3×, salti configurabili,
  togli i silenzi, voce più forte, timer di spegnimento, capitoli (dal feed o dal file) con scelta di quelli da saltare,
  note, segnalibri con nome, salto di inizio e fine per podcast
- **Radio**: catalogo libero [radio-browser.info](https://www.radio-browser.info) (nome, Italia, generi, paesi),
  preferite nella griglia con cartelle e dimensioni, brano in onda ed elenco dei brani, recenti, timer, riconnessione
  automatica, aggiunta da indirizzo (anche M3U e PLS)
- Tema chiaro, scuro o automatico; italiano, inglese, spagnolo, francese e tedesco (scelti al primo avvio)
- Copia completa della libreria su file e ripristino

In arrivo: audiolibri (anche da Audiobookshelf), musica.

## Come è fatta
- Interfaccia web in JavaScript semplice (`www/`), impacchettata con [Capacitor](https://capacitorjs.com)
- Plugin nativo `plugins/player` (Java, [Media3](https://developer.android.com/media/media3)) per riproduzione,
  sessione multimediale e download
- L'APK si costruisce con GitHub Actions (`.github/workflows/android.yml`) e si scarica dalle
  [Release](../../releases)

## Prove nel browser
```sh
python3 -m http.server 8765 --bind 127.0.0.1   # dalla cartella del progetto
# apri http://127.0.0.1:8765/www/index.html
node prove/flusso.js /tmp/schermate            # prova automatica con Playwright (feed finti in prove/dati)
```

## Licenza
[MIT](LICENSE)
