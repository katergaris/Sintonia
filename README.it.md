<p align="center"><img src="fastlane/metadata/android/en-US/images/icon.png" width="120" alt=""></p>
<h1 align="center">Sintonia</h1>
<p align="center"><b>Podcast, radio e la tua musica. Gratuita e completa: niente pubblicità, niente abbonamenti, niente account.</b></p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="#scarica">Scarica</a> ·
  <a href="#funzioni">Funzioni</a> ·
  <a href="https://katergaris.github.io/Sintonia/privacy.html#it">Privacy</a> ·
  <a href="CONTRIBUTING.md">Contribuire</a>
</p>

<p align="center">
  <img src="fastlane/metadata/android/it-IT/images/phoneScreenshots/1.jpg" width="19%" alt="Libreria">
  <img src="fastlane/metadata/android/it-IT/images/phoneScreenshots/2.jpg" width="19%" alt="Podcast">
  <img src="fastlane/metadata/android/it-IT/images/phoneScreenshots/4.jpg" width="19%" alt="Lettore">
  <img src="fastlane/metadata/android/it-IT/images/phoneScreenshots/5.jpg" width="19%" alt="Coda">
  <img src="fastlane/metadata/android/it-IT/images/phoneScreenshots/6.jpg" width="19%" alt="Radio">
</p>

## Perché Sintonia

Molte app per podcast fanno pagare le parti migliori: cartelle, segnalibri, capitoli, temi, sincronizzazione.
Sintonia dà tutto a tutti, gratis, e tiene i dati sul telefono. Non c'è un server e nessun tracciamento. Il codice è
open source con licenza MIT.

## Funzioni

**La libreria come la vuoi**
- Griglia di copertine da riordinare col dito, con cartelle in quattro dimensioni come sulla schermata Home
- Ogni podcast piccolo, largo o grande, con la prossima puntata pronta
- Pressione lunga, pizzico per la selezione multipla, più elementi spostati insieme

**Podcast**
- Ricerca tra milioni di podcast (catalogo di Apple Podcasts) o aggiunta da indirizzo RSS; OPML in entrata e in uscita
- Ordine per data o durata, stagioni in ordine per le serie; archivio, selezione multipla, scorrimento laterale
- Coda con la durata totale; download con regole generali e per podcast, che continuano ad app chiusa
- Velocità per podcast, salto dei silenzi, voce più forte, capitoli (dal feed e ID3), note, segnalibri con nome
- Timer, salto di inizio e fine, notifiche per le puntate nuove dei podcast che scegli
- Riprende esattamente dove ti eri fermato, anche se Android chiude l'app in secondo piano

**Radio**
- Migliaia di stazioni da [radio-browser.info](https://www.radio-browser.info), per paese e genere
- Preferite nella stessa griglia con cartelle e dimensioni, brano in onda, riconnessione automatica
- Aggiunta di qualsiasi stazione da indirizzo (anche M3U e PLS), flussi HLS

**Musica** (i brani sul telefono)
- Album, artisti, brani, generi, cartelle e playlist, con ordinamento, ordinamento intelligente e scorrimento veloce
- Griglia dei Preferiti da sistemare a mano, con cartelle e dimensioni
- Coda vera: si riordina trascinando, si toglie scorrendo; casuale che mostra l'ordine reale
- Tipi di album (album, EP, singolo, live, compilation…), più artisti per brano, proprietà, condivisione
- Correzione dei dati e copertine mancanti con MusicBrainz, Deezer e iTunes, nell'app o scritte nei file
- Normalizzazione del volume ReplayGain, avvio con le cuffie, riavvolgi prima di tornare indietro

**E ancora**
- Tema chiaro e scuro; italiano, inglese, spagnolo, francese e tedesco
- Copia completa su file; sincronizzazione facoltativa tra telefoni con il tuo Google Drive (cartella nascosta dell'app)
- Comandi da cuffie, notifica, schermata di blocco e Bluetooth

## Scarica

| Dove | Cosa |
|---|---|
| **Release di GitHub** | [Versioni numerate](https://github.com/katergaris/Sintonia/releases) e l'[ultima build](https://github.com/katergaris/Sintonia/releases/tag/ultima) (APK, costruito da `main` a ogni modifica) |
| **Obtainium** | Aggiungi `https://github.com/katergaris/Sintonia` in [Obtainium](https://github.com/ImranR98/Obtainium) per gli aggiornamenti automatici |
| **Google Play** | In arrivo |

L'APK di GitHub e l'app del Play Store hanno firme diverse: per passare dall'una all'altra esporta una copia completa
(Altro → Copia di sicurezza), disinstalla, installa l'altra e ripristina la copia.

## Sostenere il progetto

Sintonia è gratuita e lo resterà. Se vuoi aiutare con le spese, la versione di GitHub ha un link a
[Ko-fi](https://ko-fi.com/perpetux); quella del Play Store offre due mance facoltative con Google Play. Pagando non si
sblocca niente. Chi vuole può comparire nell'[elenco dei sostenitori](https://perpetux.it/sintonia).

## Privacy

Sintonia non ha account, statistiche né un server suo. Libreria, avanzamento e impostazioni restano sul telefono.
L'app parla solo con i servizi che usi: i feed dei podcast e il catalogo di Apple Podcasts, radio-browser per la
radio, MusicBrainz, Deezer e iTunes quando correggi i dati della musica, e Google Drive solo se accendi la
sincronizzazione. Leggi l'[informativa completa](https://katergaris.github.io/Sintonia/privacy.html#it).

## Come è fatta

- Interfaccia in JavaScript semplice (`www/`), impacchettata con [Capacitor](https://capacitorjs.com)
- Plugin nativo in Java (`plugins/player`) con [Media3](https://developer.android.com/media/media3): riproduzione,
  sessione multimediale, download con WorkManager, musica da MediaStore
- Gli APK li costruisce GitHub Actions (`.github/workflows/android.yml`)

```sh
python3 -m http.server 8765 --bind 127.0.0.1   # dalla cartella del progetto
# apri http://127.0.0.1:8765/www/index.html
```

## Contribuire

Segnalazioni, idee e traduzioni sono benvenute: vedi [CONTRIBUTING.md](CONTRIBUTING.md).

## Licenza

[MIT](LICENSE)
