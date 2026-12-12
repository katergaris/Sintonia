/* Lingua e tema. Caricato per primo: T() e il tema servono già mentre gli altri script si caricano.
   La lingua si sceglie al primo avvio o in Altro → Aspetto; il cambio ricarica l'interfaccia (l'audio continua). */
'use strict';

var LINGUE = [['it', 'Italiano'], ['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch']];
var LINGUA = (function () {
  var s = localStorage.getItem('sintonia-lingua'), d = (navigator.language || 'en').slice(0, 2).toLowerCase();
  function c(x) { return LINGUE.some(function (l) { return l[0] === x; }); }
  return c(s) ? s : c(d) ? d : 'en';
})();
document.documentElement.lang = LINGUA;
function paeseLocale() { // paese per la radio e la ricerca dei podcast
  var m = /[-_]([A-Z]{2})\b/i.exec(navigator.language || '');
  return m ? m[1].toUpperCase() : { it: 'IT', en: 'GB', es: 'ES', fr: 'FR', de: 'DE' }[LINGUA];
}
function decim(s) { return LINGUA === 'en' ? s : s.replace('.', ','); }

/* italiano|inglese|spagnolo|francese|tedesco */
var TESTI = `
Voce più chiara|Clearer voice|Voz más clara|Voix plus claire|Klarere Stimme
Volume uniforme|Even volume|Volumen uniforme|Volume uniforme|Gleichmäßige Lautstärke
solo questo podcast|this podcast only|solo este pódcast|ce podcast uniquement|nur dieser Podcast
come per tutti|same as all|igual que todos|comme pour tous|wie bei allen
Nelle tue puntate|In your episodes|En tus episodios|Dans vos épisodes|In deinen Folgen
Nuovi podcast|New podcasts|Pódcasts nuevos|Nouveaux podcasts|Neue Podcasts
Mostra tutte|Show all|Mostrar todos|Tout afficher|Alle anzeigen
Testo|Transcript|Transcripción|Transcription|Transkript
Testo non disponibile|Transcript not available|Transcripción no disponible|Transcription indisponible|Transkript nicht verfügbar
Cerca nel testo|Search the transcript|Buscar en la transcripción|Rechercher dans la transcription|Im Transkript suchen
Poi, in automatico|Up next, automatically|Después, automáticamente|Ensuite, automatiquement|Danach, automatisch
Di solito la ascolti dopo questa|You usually play it after this one|Sueles escucharlo después de este|Vous l'écoutez souvent après celui-ci|Hörst du meist danach
Di solito a quest'ora|Usually at this time|Sueles escucharlo a esta hora|Souvent à cette heure|Meist um diese Uhrzeit
Tra le più ascoltate|One of your most played|De los más escuchados|Parmi les plus écoutés|Oft gehört
Prossima dello stesso podcast|Next from the same podcast|Siguiente del mismo pódcast|Suivant du même podcast|Nächste Folge desselben Podcasts
La più recente|Most recent|El más reciente|Le plus récent|Die neueste
Ora|Now|Ahora|Maintenant|Jetzt
Telefono|Phone|Teléfono|Téléphone|Telefon
Accedi di nuovo|Sign in again|Inicia sesión de nuevo|Se reconnecter|Erneut anmelden
accesso scaduto|session expired|sesión caducada|session expirée|Sitzung abgelaufen
Librerie|Libraries|Bibliotecas|Bibliothèques|Bibliotheken
Scollega|Disconnect|Desconectar|Déconnecter|Trennen
Scollegare il server?|Disconnect the server?|¿Desconectar el servidor?|Déconnecter le serveur ?|Server trennen?
Indirizzo del server|Server address|Dirección del servidor|Adresse du serveur|Serveradresse
Utente|Username|Usuario|Utilisateur|Benutzer
Password|Password|Contraseña|Mot de passe|Passwort
Collega|Connect|Conectar|Connecter|Verbinden
Collegato|Connected|Conectado|Connecté|Verbunden
Utente o password sbagliati|Wrong username or password|Usuario o contraseña incorrectos|Identifiant ou mot de passe incorrect|Benutzername oder Passwort falsch
Server non raggiungibile|Server not reachable|Servidor no disponible|Serveur injoignable|Server nicht erreichbar
Scaricato|Downloaded|Descargado|Téléchargé|Geladen
Download iniziato|Download started|Descarga iniciada|Téléchargement lancé|Download gestartet
Togli il download|Remove download|Quitar la descarga|Supprimer le téléchargement|Download entfernen
Parte|Part|Parte|Partie|Teil
Preferito|Favorite|Favorito|Favori|Favorit
Nota|Note|Nota|Note|Notiz
Citazione|Quote|Cita|Citation|Zitat
Da rivedere|Revisit|Para revisar|À revoir|Nochmal hören
Segnalibro|Bookmark|Marcador|Signet|Lesezeichen
Copertina|Cover|Portada|Couverture|Cover
Dal telefono|From the phone|Del teléfono|Depuis le téléphone|Vom Telefon
Immagine non valida|Invalid image|Imagen no válida|Image non valide|Ungültiges Bild
Unisci con…|Join with…|Unir con…|Fusionner avec…|Zusammenführen mit…
Riunisci|Join again|Volver a unir|Regrouper|Wieder zusammenführen
Separa|Separate|Separar|Séparer|Trennen
Dividi|Split|Dividir|Diviser|Aufteilen
Libri uniti|Books joined|Libros unidos|Livres fusionnés|Bücher zusammengeführt
Ferma prima l'ascolto di questo libro|Stop listening to this book first|Primero deja de escuchar este libro|Arrêtez d'abord l'écoute de ce livre|Stoppe zuerst die Wiedergabe dieses Buchs
Serie|Series|Serie|Série|Reihe
Raggruppa|Group by|Agrupar|Regrouper|Gruppieren
Senza serie|No series|Sin serie|Sans série|Ohne Reihe
Senza autore|No author|Sin autor|Sans auteur|Ohne Autor
Numero nella serie|Number in the series|Número en la serie|Numéro dans la série|Nummer in der Reihe
Aggiungi un file|Add a single file|Añadir un archivo|Ajouter un fichier|Einzelne Datei hinzufügen
Scegli un file|Choose a file|Elige un archivo|Choisir un fichier|Datei wählen
File già presente|File already added|El archivo ya está|Fichier déjà ajouté|Datei bereits vorhanden
File non disponibile|File not available|Archivo no disponible|Fichier indisponible|Datei nicht verfügbar
File|File|Archivo|Fichier|Datei
Togli dalla libreria|Remove from library|Quitar de la biblioteca|Retirer de la bibliothèque|Aus der Bibliothek entfernen
Torna a|Back to|Volver a|Retour à|Zurück zu
Aggiorna la libreria|Refresh the library|Actualizar la biblioteca|Actualiser la bibliothèque|Bibliothek aktualisieren
Aggiungi una cartella|Add a folder|Añadir una carpeta|Ajouter un dossier|Ordner hinzufügen
Autore|Author|Autor|Auteur|Autor
Cartella già presente|Folder already added|La carpeta ya está|Dossier déjà ajouté|Ordner bereits vorhanden
Cartella non disponibile|Folder not available|Carpeta no disponible|Dossier indisponible|Ordner nicht verfügbar
Cartelle degli audiolibri|Audiobook folders|Carpetas de audiolibros|Dossiers des livres audio|Hörbuch-Ordner
Collega un server|Connect a server|Conectar un servidor|Connecter un serveur|Server verbinden
Come è organizzata|How it is organized|Cómo está organizada|Organisation|Aufbau
Continua ad ascoltare|Continue listening|Seguir escuchando|Reprendre l'écoute|Weiterhören
Da iniziare|Not started yet|Sin empezar|Pas encore commencés|Noch nicht begonnen
Finiti|Completed|Terminados|Terminés|Beendet
Finito|Completed|Terminado|Terminé|Beendet
Griglia|Grid|Cuadrícula|Grille|Raster
Le cartelle sono autori|Folders are authors|Las carpetas son autores|Les dossiers sont des auteurs|Ordner sind Autoren
Lettura della cartella…|Reading the folder…|Leyendo la carpeta…|Lecture du dossier…|Ordner wird gelesen…
Libri nascosti|Hidden books|Libros ocultos|Livres masqués|Ausgeblendete Bücher
Libro nascosto|Book hidden|Libro oculto|Livre masqué|Buch ausgeblendet
Mancano|Left:|Quedan|Reste|Noch
Mostra|Show|Mostrar|Afficher|Anzeigen
Nascondi|Hide|Ocultar|Masquer|Ausblenden
Nessun audiolibro|No audiobooks|Sin audiolibros|Aucun livre audio|Keine Hörbücher
Nessun file audio in|No audio files in|No hay archivos de audio en|Aucun fichier audio dans|Keine Audiodateien in
Ogni cartella è un libro|Every folder is a book|Cada carpeta es un libro|Chaque dossier est un livre|Jeder Ordner ist ein Buch
Riavvolgi alla ripresa|Auto rewind|Rebobinar al reanudar|Retour arrière à la reprise|Beim Fortsetzen zurückspulen
Scegli la stessa cartella|Choose the same folder|Elige la misma carpeta|Choisissez le même dossier|Denselben Ordner wählen
Scegli una cartella|Choose a folder|Elige una carpeta|Choisir un dossier|Ordner wählen
Segnalibro aggiunto|Bookmark added|Marcador añadido|Signet ajouté|Lesezeichen hinzugefügt
Titolo, autore o capitolo|Title, author or chapter|Título, autor o capítulo|Titre, auteur ou chapitre|Titel, Autor oder Kapitel
Togli la cartella|Remove the folder|Quitar la carpeta|Retirer le dossier|Ordner entfernen
Togliere la cartella dalla libreria?|Remove the folder from the library?|¿Quitar la carpeta de la biblioteca?|Retirer le dossier de la bibliothèque ?|Ordner aus der Bibliothek entfernen?
Un libro|One book|Un libro|Un livre|Ein Buch
consigliato|suggested|recomendado|suggéré|empfohlen
file|files|archivos|fichiers|Dateien
libri|books|libros|livres|Bücher
libro|book|libro|livre|Buch
nessun accesso|no access|sin acceso|aucun accès|kein Zugriff
File non riproducibile|File can't be played|Archivo no reproducible|Fichier illisible|Datei nicht abspielbar
Brevi|Short ones|Breves|Courts|Kurze
Nuove della settimana|New this week|Nuevos de la semana|Nouveautés de la semaine|Neu diese Woche
Tutti i podcast|All podcasts|Todos los pódcasts|Tous les podcasts|Alle Podcasts
Regole|Rules|Reglas|Règles|Regeln
Uscite|Released|Publicados|Publiés|Erschienen
Puntate|Episodes|Episodios|Épisodes|Folgen
Ordine|Order|Orden|Ordre|Reihenfolge
Solo scaricate|Downloaded only|Solo descargados|Téléchargés uniquement|Nur geladene
Intelligente|Smart|Inteligente|Intelligente|Intelligent
Nome della playlist|Playlist name|Nombre de la lista|Nom de la playlist|Name der Playlist
Aggiungi a playlist|Add to playlist|Añadir a una lista|Ajouter à une playlist|Zur Playlist hinzufügen
Aggiunta a|Added to|Añadido a|Ajouté à|Hinzugefügt zu
Tolta da|Removed from|Quitado de|Retiré de|Entfernt aus
puntata aggiunta alla coda|episode added to the queue|episodio añadido a la cola|épisode ajouté à la file|Folge zur Liste hinzugefügt
puntate aggiunte alla coda|episodes added to the queue|episodios añadidos a la cola|épisodes ajoutés à la file|Folgen zur Liste hinzugefügt
Metti in coda|Add to queue|Añadir a la cola|Ajouter à la file|Zur Liste hinzufügen
Sempre|Any time|Siempre|Toujours|Immer
Ultime 24 ore|Last 24 hours|Últimas 24 horas|Dernières 24 heures|Letzte 24 Stunden
Ultimi 3 giorni|Last 3 days|Últimos 3 días|3 derniers jours|Letzte 3 Tage
Ultima settimana|Last week|Última semana|Dernière semaine|Letzte Woche
Ultime 2 settimane|Last 2 weeks|Últimas 2 semanas|2 dernières semaines|Letzte 2 Wochen
Ultimo mese|Last month|Último mes|Dernier mois|Letzter Monat
Qualsiasi|Any|Cualquiera|Toutes|Beliebig
Meno di 15 min|Under 15 min|Menos de 15 min|Moins de 15 min|Unter 15 Min.
Meno di 25 min|Under 25 min|Menos de 25 min|Moins de 25 min|Unter 25 Min.
Meno di 45 min|Under 45 min|Menos de 45 min|Moins de 45 min|Unter 45 Min.
Più di 45 min|Over 45 min|Más de 45 min|Plus de 45 min|Über 45 Min.
Più di 1 ora|Over 1 hour|Más de 1 hora|Plus d'1 heure|Über 1 Stunde
Non iniziate|Not started|Sin empezar|Non commencés|Nicht angefangen
Riprendi|Resume|Reanudar|Reprendre|Fortsetzen
Statistiche|Statistics|Estadísticas|Statistiques|Statistiken
di ascolto dal|listened since|de escucha desde el|d'écoute depuis le|gehört seit
Questa settimana|This week|Esta semana|Cette semaine|Diese Woche
Questo mese|This month|Este mes|Ce mois-ci|Diesen Monat
Tempo risparmiato|Time saved|Tiempo ahorrado|Temps gagné|Gesparte Zeit
Velocità e silenzi|Speed and silences|Velocidad y silencios|Vitesse et silences|Tempo und Stille
Per sezione|By section|Por sección|Par section|Nach Bereich
Podcast più ascoltati|Most played podcasts|Pódcasts más escuchados|Podcasts les plus écoutés|Meistgehörte Podcasts
Ospite|Guest|Invitado|Invité|Gast
Conduce|Host|Presenta|Animateur|Moderation
Sostieni il podcast|Support the podcast|Apoya el pódcast|Soutenir le podcast|Podcast unterstützen
Stagione|Season|Temporada|Saison|Staffel
Fine capitolo|End of chapter|Fin del capítulo|Fin du chapitre|Kapitelende
Pausa a fine capitolo|Pause at the end of the chapter|Pausa al final del capítulo|Pause à la fin du chapitre|Pause am Kapitelende
Timer prolungato|Timer extended|Temporizador ampliado|Minuteur prolongé|Timer verlängert
scuoti per prolungare|shake to extend|agita para ampliar|secouez pour prolonger|zum Verlängern schütteln
Scuoti per prolungare il timer|Shake to extend the sleep timer|Agita para ampliar el temporizador|Secouer pour prolonger le minuteur|Schütteln verlängert den Timer
In tendenza|Trending|Tendencias|Tendances|Im Trend
Comicità|Comedy|Comedia|Humour|Comedy
Società e cultura|Society & Culture|Sociedad y cultura|Société et culture|Gesellschaft und Kultur
True crime|True Crime|True crime|True crime|True Crime
Storia|History|Historia|Histoire|Geschichte
Scienza|Science|Ciencia|Sciences|Wissenschaft
Tecnologia|Technology|Tecnología|Technologie|Technologie
Economia|Business|Negocios|Économie|Wirtschaft
Sport|Sports|Deportes|Sport|Sport
Salute|Health & Fitness|Salud y forma física|Santé et forme|Gesundheit und Fitness
Istruzione|Education|Educación|Éducation|Bildung
TV e cinema|TV & Film|TV y cine|TV et cinéma|TV und Film
Narrativa|Fiction|Ficción|Fiction|Fiktion
Bambini e famiglia|Kids & Family|Niños y familia|Enfants et famille|Kinder und Familie
Classifica non disponibile|Chart not available|Clasificación no disponible|Classement indisponible|Charts nicht verfügbar
Download ad app chiusa|Downloads with the app closed|Descargas con la app cerrada|Téléchargements app fermée|Downloads bei geschlossener App
Avvio automatico|Autostart|Inicio automático|Démarrage automatique|Autostart
Batteria senza restrizioni|Battery without restrictions|Batería sin restricciones|Batterie sans restrictions|Akku ohne Einschränkungen
Metti il tuo nome|Add your name|Añade tu nombre|Ajoutez votre nom|Namen eintragen
Metti il tuo nome tra i sostenitori|Add your name to the supporters|Añade tu nombre a los colaboradores|Ajoutez votre nom aux soutiens|Namen bei den Unterstützern eintragen
Sostieni Sintonia|Support Sintonia|Apoya Sintonia|Soutenir Sintonia|Sintonia unterstützen
Un caffè|A coffee|Un café|Un café|Einen Kaffee
Una colazione|A breakfast|Un desayuno|Un petit-déjeuner|Ein Frühstück
Grazie!|Thank you!|¡Gracias!|Merci !|Danke!
Pagamento in attesa|Payment pending|Pago pendiente|Paiement en attente|Zahlung ausstehend
Pagamento non disponibile|Payment not available|Pago no disponible|Paiement indisponible|Zahlung nicht verfügbar
Aggiunto il|Added on|Añadido el|Ajouté le|Hinzugefügt am
Bitrate|Bit rate|Tasa de bits|Débit|Bitrate
Colonna sonora|Soundtrack|Banda sonora|Bande originale|Soundtrack
Colonne sonore|Soundtracks|Bandas sonoras|Bandes originales|Soundtracks
Compare in|Appears on|Aparece en|Apparaît sur|Erscheint auf
Compilation|Compilation|Recopilatorio|Compilation|Kompilation
Condividi|Share|Compartir|Partager|Teilen
DJ mix|DJ mix|DJ mix|DJ mix|DJ-Mix
Demo|Demo|Demo|Démo|Demo
EP|EP|EP|EP|EP
Formato|Format|Formato|Format|Format
Frequenza di campionamento|Sample rate|Frecuencia de muestreo|Fréquence d'échantillonnage|Abtastrate
Genere|Genre|Género|Genre|Genre
Narratore|Narrator|Narrador|Narrateur|Sprecher
Etichette|Tags|Etiquetas|Étiquettes|Schlagwörter
Live|Live|En directo|Live|Live
Mixtape|Mixtape|Mixtape|Mixtape|Mixtape
Non disponibile|Not available|No disponible|Non disponible|Nicht verfügbar
Percorso|Path|Ruta|Chemin|Pfad
Proprietà|Properties|Propiedades|Propriétés|Eigenschaften
Remix|Remix|Remix|Remix|Remix
Separatori degli artisti|Artist separators|Separadores de artistas|Séparateurs d'artistes|Künstler-Trennzeichen
Singoli|Singles|Sencillos|Singles|Singles
Singolo|Single|Sencillo|Single|Single
Traccia|Track|Pista|Piste|Titelnummer
Tolto dalla coda|Removed from queue|Quitado de la cola|Retiré de la file|Aus der Warteschlange entfernt
Spenta|Off|Desactivada|Désactivée|Aus
Per brano|Per song|Por canción|Par titre|Pro Titel
Per album|Per album|Por álbum|Par album|Pro Album
Per album se si ascolta un album|Per album when playing an album|Por álbum si se escucha un álbum|Par album si on écoute un album|Pro Album, wenn ein Album läuft
Riproduzione della musica|Music playback|Reproducción de música|Lecture de la musique|Musikwiedergabe
Tasto della mini barra|Mini player button|Botón del minirreproductor|Bouton du mini-lecteur|Taste im Mini-Player
Successivo|Next|Siguiente|Suivant|Weiter
Ripeti|Repeat|Repetir|Répéter|Wiederholen
Ricorda il casuale|Remember shuffle|Recordar el aleatorio|Mémoriser l'aléatoire|Zufallswiedergabe merken
Riavvolgi prima di tornare indietro|Rewind before skipping back|Rebobinar antes de retroceder|Revenir au début avant le titre précédent|Vor dem Zurückspringen zum Anfang
Pausa alla ripetizione|Pause on repeat|Pausa al repetir|Pause à la répétition|Pause bei Wiederholung
Avvio con le cuffie|Play when headphones connect|Reproducir al conectar auriculares|Lecture à la connexion du casque|Wiedergabe beim Verbinden von Kopfhörern
Normalizzazione del volume|Volume normalization|Normalización del volumen|Normalisation du volume|Lautstärkeausgleich
Preferiti|Favorites|Favoritos|Favoris|Favoriten
Aggiungi ai Preferiti|Add to Favorites|Añadir a Favoritos|Ajouter aux Favoris|Zu Favoriten hinzufügen
Aggiunto ai Preferiti|Added to Favorites|Añadido a Favoritos|Ajouté aux Favoris|Zu Favoriten hinzugefügt
Togli dai Preferiti|Remove from Favorites|Quitar de Favoritos|Retirer des Favoris|Aus Favoriten entfernen
Tolto dai Preferiti|Removed from Favorites|Quitado de Favoritos|Retiré des Favoris|Aus Favoriten entfernt
elementi dai Preferiti|items from Favorites|elementos de Favoritos|éléments des Favoris|Elemente aus den Favoriten
I preferiti|Favorites|Los favoritos|Les favoris|Die Favoriten
i preferiti|favorites|los favoritos|les favoris|die Favoriten
preferiti|favorites|favoritos|favoris|Favoriten
Non trovato|Not found|No encontrado|Introuvable|Nicht gefunden
Non trovato nella libreria|Not found in the library|No encontrado en la biblioteca|Introuvable dans la bibliothèque|Nicht in der Bibliothek gefunden
MusicBrainz è occupato: riprova tra poco|MusicBrainz is busy: try again shortly|MusicBrainz está ocupado: inténtalo de nuevo en breve|MusicBrainz est occupé : réessayez bientôt|MusicBrainz ist ausgelastet: bitte gleich erneut versuchen
Cerca dati e copertine dei brani|Find tags and covers for these songs|Buscar datos y portadas de las canciones|Chercher infos et pochettes des titres|Daten und Cover der Titel suchen
Nessun brano trovato|No songs found|No se encontraron canciones|Aucun titre trouvé|Keine Titel gefunden
brani messi nel loro album|songs placed in their album|canciones colocadas en su álbum|titres placés dans leur album|Titel ihrem Album zugeordnet
Aggiungi alla coda|Add to queue|Añadir a la cola|Ajouter à la file|Zur Warteschlange hinzufügen
Aggiunto alla coda|Added to queue|Añadido a la cola|Ajouté à la file|Zur Warteschlange hinzugefügt
brani aggiunti alla coda|songs added to queue|canciones añadidas a la cola|titres ajoutés à la file|Titel zur Warteschlange hinzugefügt
brani dopo questo|songs after this one|canciones después de esta|titres après celui-ci|Titel nach diesem
Brani senza album|Songs without album|Canciones sin álbum|Titres sans album|Titel ohne Album
Genere sconosciuto|Unknown genre|Género desconocido|Genre inconnu|Unbekanntes Genre
Disco|Disc|Disco|Disque|CD
Ordina|Sort|Ordenar|Trier|Sortieren
Crescente|Ascending|Ascendente|Croissant|Aufsteigend
Decrescente|Descending|Descendente|Décroissant|Absteigend
Ascoltati di recente|Recently played|Escuchados recientemente|Écoutés récemment|Zuletzt gehört
Tempo rimasto|Time left|Tiempo restante|Temps restant|Restzeit
Anno di pubblicazione|Publication year|Año de publicación|Année de publication|Erscheinungsjahr
Fissa tra i preferiti|Pin to favorites|Fijar en favoritos|Épingler aux favoris|An Favoriten anheften
Togli dai preferiti|Remove from favorites|Quitar de favoritos|Retirer des favoris|Aus Favoriten entfernen
Sul telefono|On this phone|En el teléfono|Sur le téléphone|Auf dem Telefon
Durata|Duration|Duración|Durée|Dauer
Numero di brani|Song count|Número de canciones|Nombre de titres|Anzahl der Titel
Data di aggiunta|Date added|Fecha de adición|Date d'ajout|Hinzugefügt am
Ordinamento intelligente|Intelligent sorting|Orden inteligente|Tri intelligent|Intelligente Sortierung
Schede della libreria|Library tabs|Pestañas de la biblioteca|Onglets de la bibliothèque|Bibliothek-Tabs
Brano toccato nella libreria|Song tapped in the library|Canción tocada en la biblioteca|Titre touché dans la bibliothèque|Titel in der Bibliothek angetippt
Brano toccato in album, artista o genere|Song tapped in album, artist or genre|Canción tocada en álbum, artista o género|Titre touché dans un album, artiste ou genre|Titel in Album, Künstler oder Genre angetippt
Dall'elenco mostrato|From the list shown|Desde la lista mostrada|Depuis la liste affichée|Aus der angezeigten Liste
Da tutti i brani|From all songs|Desde todas las canciones|Depuis tous les titres|Aus allen Titeln
Dall'album|From the album|Desde el álbum|Depuis l'album|Aus dem Album
Dall'artista|From the artist|Desde el artista|Depuis l'artiste|Vom Künstler
Dal genere|From the genre|Desde el género|Depuis le genre|Aus dem Genre
Solo il brano|Only the song|Solo la canción|Le titre seul|Nur den Titel
Copia di sicurezza|Backup|Copia de seguridad|Sauvegarde|Sicherung
Dati e copertine|Tags and covers|Datos y portadas|Infos et pochettes|Daten und Cover
Lettura della musica|Reading your music|Leyendo la música|Lecture de la musique|Musik wird gelesen
A fine coda|At end of queue|Al acabar la cola|En fin de file|Am Ende der Warteschlange
Aggiorna i podcast|Refresh podcasts|Actualizar podcasts|Actualiser les podcasts|Podcasts aktualisieren
Aggiornamenti|Updates|Actualizaciones|Mises à jour|Aktualisierung
Aggiornamento non riuscito|Refresh failed|Error al actualizar|Échec de l'actualisation|Aktualisierung fehlgeschlagen
Aggiornamento…|Refreshing…|Actualizando…|Actualisation…|Wird aktualisiert…
Aggiungi|Add|Añadir|Ajouter|Hinzufügen
Aggiungi a|Add to|Añadir a|Ajouter à|Hinzufügen zu
Aggiungi da indirizzo|Add from address|Añadir desde dirección|Ajouter depuis une adresse|Über Adresse hinzufügen
Aggiungi da indirizzo RSS|Add from RSS address|Añadir desde dirección RSS|Ajouter depuis une adresse RSS|Über RSS-Adresse hinzufügen
Aggiungi questo feed|Add this feed|Añadir este feed|Ajouter ce flux|Diesen Feed hinzufügen
Aggiunta in corso…|Adding…|Añadiendo…|Ajout en cours…|Wird hinzugefügt…
Aggiunti|Added|Añadidos|Ajoutés|Hinzugefügt
Altre|More|Más|Plus|Mehr
Altro|More|Más|Plus|Mehr
Anche con i dati|Mobile data too|También con datos|Aussi en données mobiles|Auch mobil
Annulla|Cancel|Cancelar|Annuler|Abbrechen
Annulla iscrizione|Unsubscribe|Cancelar suscripción|Se désabonner|Abo beenden
Annulla tutti|Cancel all|Cancelar todo|Tout annuler|Alle abbrechen
Annullare l'iscrizione a|Unsubscribe from|Cancelar la suscripción: |Se désabonner de|Abo beenden:
Apri|Open|Abrir|Ouvrir|Öffnen
Archivia|Archive|Archivar|Archiver|Archivieren
Ascolta|Play|Escuchar|Écouter|Anhören
Ascoltata|Played|Escuchado|Écouté|Gehört
Ascoltate|Played|Escuchados|Écoutés|Gehört
Ascoltati|Played|Escuchados|Écoutés|Gehört
Aspetto|Appearance|Apariencia|Apparence|Darstellung
Audiolibri|Audiobooks|Audiolibros|Livres audio|Hörbücher
Auto|Auto|Auto|Auto|Auto
Automatico|Automatic|Automático|Automatique|Automatisch
Avanti|Next|Siguiente|Suivant|Weiter
Caricamento…|Loading…|Cargando…|Chargement…|Wird geladen…
Cartella|Folder|Carpeta|Dossier|Ordner
Cerca|Search|Buscar|Rechercher|Suchen
Cerca un podcast|Search podcasts|Buscar un podcast|Chercher un podcast|Podcast suchen
Cerca una radio|Search stations|Buscar una radio|Chercher une radio|Sender suchen
Cerca nelle puntate|Search episodes|Buscar episodios|Chercher un épisode|Folgen durchsuchen
Nome del podcast o indirizzo RSS|Podcast name or RSS address|Nombre del podcast o dirección RSS|Nom du podcast ou adresse RSS|Podcast-Name oder RSS-Adresse
Nome della radio|Station name|Nombre de la radio|Nom de la radio|Sendername
Indirizzo (http, m3u, pls)|Address (http, m3u, pls)|Dirección (http, m3u, pls)|Adresse (http, m3u, pls)|Adresse (http, m3u, pls)
Immagine|Image|Imagen|Image|Bild
Coda|Queue|Cola|File|Liste
Coda vuota|Queue is empty|Cola vacía|File vide|Liste ist leer
Codice sorgente|Source code|Código fuente|Code source|Quellcode
Privacy|Privacy|Privacidad|Confidentialité|Datenschutz
Sincronizzazione|Sync|Sincronización|Synchronisation|Synchronisierung
Sincronizza ora|Sync now|Sincronizar ahora|Synchroniser|Jetzt synchronisieren
Non riuscita|Failed|Fallida|Échec|Fehlgeschlagen
Accesso a Google annullato|Google sign-in cancelled|Acceso a Google cancelado|Connexion Google annulée|Google-Anmeldung abgebrochen
Accesso a Google non disponibile|Google sign-in unavailable|Acceso a Google no disponible|Connexion Google indisponible|Google-Anmeldung nicht verfügbar
Sincronizzazione non riuscita|Sync failed|Sincronización fallida|Échec de la synchronisation|Synchronisierung fehlgeschlagen
Sincronizzazione attiva|Sync on|Sincronización activada|Synchronisation activée|Synchronisierung aktiv
Eliminare anche i dati su Google Drive?|Also delete the data on Google Drive?|¿Borrar también los datos de Google Drive?|Supprimer aussi les données sur Google Drive ?|Auch die Daten in Google Drive löschen?
Colonne|Columns|Columnas|Colonnes|Spalten
Conferma|Confirm|Confirmar|Confirmer|Bestätigen
Continua|Continue|Continuar|Continuer|Weiter
Controlla le puntate nuove|Check for new episodes|Buscar episodios nuevos|Vérifier les nouveautés|Nach neuen Folgen suchen
Controllo avviato|Check started|Búsqueda iniciada|Vérification lancée|Suche gestartet
Copia ripristinata|Backup restored|Copia restaurada|Sauvegarde restaurée|Sicherung wiederhergestellt
Salvataggio non riuscito|Could not save|No se pudo guardar|Échec de l'enregistrement|Speichern fehlgeschlagen
Il file è vuoto|The file is empty|El archivo está vacío|Le fichier est vide|Die Datei ist leer
Copia salvata|Backup saved|Copia guardada|Sauvegarde enregistrée|Sicherung gespeichert
Crea|Create|Crear|Créer|Erstellen
Da ascoltare|Unplayed|Por escuchar|À écouter|Ungehört
Dalla prima|Oldest first|Desde el primero|Depuis le premier|Älteste zuerst
Dimensione|Size|Tamaño|Taille|Größe
Dopo questa|Play next|Después|Ensuite|Als Nächstes
Dopo questa puntata|Playing next|Sonará después|Lu ensuite|Wird als Nächstes gespielt
Download|Downloads|Descargas|Téléch.|Downloads
Download automatici|Automatic downloads|Descargas automáticas|Téléchargements auto|Automatische Downloads
Download non riuscito|Download failed|Error de descarga|Échec du téléchargement|Download fehlgeschlagen
Elimina|Delete|Eliminar|Supprimer|Löschen
Elimina cartella|Delete folder|Eliminar carpeta|Supprimer le dossier|Ordner löschen
Elimina dopo l'ascolto|Delete after playing|Eliminar tras escuchar|Supprimer après écoute|Nach dem Hören löschen
Elimina file|Delete file|Eliminar archivo|Supprimer le fichier|Datei löschen
Elimina file scaricati|Delete downloaded files|Eliminar archivos descargados|Supprimer les fichiers|Dateien löschen
Elimina le non ascoltate dopo|Delete unplayed after|Eliminar no escuchados tras|Supprimer les non écoutés après|Ungehörte löschen nach
Eliminare|Delete|Eliminar|Supprimer|Löschen:
Eliminare il file scaricato?|Delete the downloaded file?|¿Eliminar el archivo descargado?|Supprimer le fichier téléchargé ?|Heruntergeladene Datei löschen?
Eliminare la cartella?|Delete the folder?|¿Eliminar la carpeta?|Supprimer le dossier ?|Ordner löschen?
Errore all'avvio|Startup error|Error al iniciar|Erreur au démarrage|Fehler beim Start
Esporta OPML|Export OPML|Exportar OPML|Exporter OPML|OPML exportieren
Esporta copia completa|Export full backup|Exportar copia completa|Exporter une sauvegarde|Vollständige Sicherung
Fatto|Done|Listo|Terminé|Fertig
Feed non raggiungibile|Feed unreachable|Feed no disponible|Flux injoignable|Feed nicht erreichbar
Feed non valido|Invalid feed|Feed no válido|Flux non valide|Ungültiger Feed
Fermati|Stop|Parar|Arrêter|Stopp
File eliminato|File deleted|Archivo eliminado|Fichier supprimé|Datei gelöscht
File non valido|Invalid file|Archivo no válido|Fichier non valide|Ungültige Datei
Fine|End|Fin|Fin|Ende
Fine puntata|End of episode|Fin del episodio|Fin de l'épisode|Ende der Folge
Fuori dalle cartelle|Out of folders|Fuera de carpetas|Hors des dossiers|Ohne Ordner
Generale|General|General|Général|Allgemein
Già presenti|Already there|Ya presentes|Déjà présents|Bereits vorhanden
Grande|Large|Grande|Grand|Groß
I podcast|Podcasts|Los podcasts|Les podcasts|Podcasts
Importa OPML|Import OPML|Importar OPML|Importer OPML|OPML importieren
Importa da un'altra app|Import from another app|Importar de otra app|Importer d'une autre app|Aus anderer App importieren
Importazione|Importing|Importación|Importation|Import
Importazione finita|Import finished|Importación terminada|Importation terminée|Import abgeschlossen
Impossibile riprodurre la puntata|Can't play this episode|No se puede reproducir|Lecture impossible|Wiedergabe nicht möglich
In arrivo nelle prossime versioni|Coming in a future version|Próximamente|Bientôt disponible|Kommt in einer späteren Version
In ascolto|Now playing|Escuchando|En écoute|Läuft gerade
In attesa|Waiting|En espera|En attente|Wartet
In coda|Queued|En cola|En file|In Liste
Iniziate|Started|Empezados|Commencés|Begonnen
In corso|In progress|En curso|En cours|Läuft
In fondo|Play last|Al final|À la fin|Ans Ende
In fondo alla coda|Added to queue|Al final de la cola|En fin de file|Ans Ende der Liste
Indietro|Back|Atrás|Retour|Zurück
Indirizzo RSS|RSS address|Dirección RSS|Adresse RSS|RSS-Adresse
Iscritto|Subscribed|Suscrito|Abonné|Abonniert
Iscritto a|Subscribed to|Suscrito a|Abonné à|Abonniert:
Iscriviti|Subscribe|Suscribirse|S'abonner|Abonnieren
Larga|Wide|Ancha|Large|Breit
Le radio|Stations|Las radios|Les radios|Sender
Lettore|Player|Reproductor|Lecteur|Player
Lettore nativo non disponibile|Native player unavailable|Reproductor nativo no disponible|Lecteur natif indisponible|Nativer Player nicht verfügbar
Libera|Free up|Liberar|Libérer|Freigeben:
Libreria|Library|Biblioteca|Bibliothèque|Mediathek
Libreria vuota|Library is empty|Biblioteca vacía|Bibliothèque vide|Mediathek ist leer
Lingua|Language|Idioma|Langue|Sprache
Mai|Never|Nunca|Jamais|Nie
Manuale|Manual|Manual|Manuel|Manuell
Media|Medium|Mediana|Moyen|Mittel
Modifica|Edit|Editar|Modifier|Bearbeiten
Mostra archiviate|Show archived|Mostrar archivados|Afficher les archivés|Archivierte zeigen
Musica|Music|Música|Musique|Musik
NUOVA|NEW|NUEVO|NOUVEAU|NEU
Nascondi archiviate|Hide archived|Ocultar archivados|Masquer les archivés|Archivierte ausblenden
Nessun file scaricato|No downloaded files|Ningún archivo descargado|Aucun fichier téléchargé|Keine Dateien
Nessun limite|No limit|Sin límite|Sans limite|Kein Limit
Nessun podcast nel file|No podcasts in the file|No hay podcasts en el archivo|Aucun podcast dans le fichier|Keine Podcasts in der Datei
Nessun risultato|No results|Sin resultados|Aucun résultat|Keine Ergebnisse
Nessuna|None|Ninguno|Aucun|Keine
Nessuna puntata|No episodes|Ningún episodio|Aucun épisode|Keine Folgen
Nessuna puntata nuova|No new episodes|Ningún episodio nuevo|Aucune nouveauté|Keine neuen Folgen
Nessuna puntata scaricata|No downloaded episodes|Ningún episodio descargado|Aucun épisode téléchargé|Keine heruntergeladenen Folgen
Nessuno|None|Ninguno|Aucun|Keine
Niente di nuovo|Nothing new|Nada nuevo|Rien de nouveau|Nichts Neues
No|No|No|Non|Nein
Nome|Name|Nombre|Nom|Name
Nome della cartella|Folder name|Nombre de la carpeta|Nom du dossier|Ordnername
Non riusciti|Failed|Fallidos|Échecs|Fehlgeschlagen
Non è una copia di Sintonia|Not a Sintonia backup|No es una copia de Sintonia|Pas une sauvegarde Sintonia|Keine Sintonia-Sicherung
Notifiche|Notifications|Notificaciones|Notifications|Mitteilungen
Notifiche disattivate per|Notifications off for|Notificaciones desactivadas: |Notifications désactivées :|Mitteilungen aus:
Notifiche non permesse: attivale nelle impostazioni di Android|Notifications not allowed: turn them on in Android settings|Notificaciones no permitidas: actívalas en los ajustes de Android|Notifications non autorisées : activez-les dans les réglages Android|Mitteilungen nicht erlaubt: in den Android-Einstellungen aktivieren
Novità|New|Nuevos|Nouveaux|Neu
Numero sulle copertine|Badge on covers|Número en las portadas|Badge sur les pochettes|Zahl auf den Covern
Nuova cartella|New folder|Nueva carpeta|Nouveau dossier|Neuer Ordner
Nuove|New|Nuevos|Nouveaux|Neu
OK|OK|OK|OK|OK
OPML salvato|OPML saved|OPML guardado|OPML enregistré|OPML gespeichert
Ordine delle puntate|Episode order|Orden de los episodios|Ordre des épisodes|Reihenfolge der Folgen
Pallino|Dot|Punto|Point|Punkt
Pallino se c'è una novità|Dot if there's something new|Punto si hay novedades|Point s'il y a du nouveau|Punkt bei neuen Folgen
Pausa|Pause|Pausa|Pause|Pause
Pausa a fine puntata|Pause at end of episode|Pausa al final del episodio|Pause en fin d'épisode|Pause am Ende der Folge
Pausa tra|Pausing in|Pausa en|Pause dans|Pause in
Piccola|Small|Pequeña|Petit|Klein
Più brevi|Shortest|Más cortos|Plus courts|Kürzeste
Più lunghe|Longest|Más largos|Plus longs|Längste
Più recenti|Newest|Más recientes|Plus récents|Neueste
Podcast|Podcasts|Podcasts|Podcasts|Podcasts
Podcast con notifica|Podcasts with notifications|Podcasts con notificación|Podcasts avec notification|Podcasts mit Mitteilung
Presto|Soon|Pronto|Bientôt|Bald
Prossime|Up next|Siguientes|À suivre|Als Nächstes
Puntata archiviata|Episode archived|Episodio archivado|Épisode archivé|Folge archiviert
Puntate da ascoltare|Unplayed episodes|Episodios por escuchar|Épisodes à écouter|Ungehörte Folgen
Puntate nuove|New episodes|Episodios nuevos|Nouveaux épisodes|Neue Folgen
Radio|Radio|Radio|Radio|Radio
Regole dei download|Download rules|Reglas de descarga|Règles de téléchargement|Download-Regeln
Regole proprie|Custom rules|Reglas propias|Règles propres|Eigene Regeln
Ricerca non riuscita|Search failed|Error de búsqueda|Échec de la recherche|Suche fehlgeschlagen
Rinomina|Rename|Renombrar|Renommer|Umbenennen
Riordina|Reorder|Reordenar|Réordonner|Sortieren
Ripristina|Restore|Restaurar|Restaurer|Wiederherstellen
Ripristina una copia|Restore a backup|Restaurar una copia|Restaurer une sauvegarde|Sicherung wiederherstellen
Riproduzione non riuscita|Playback failed|Error de reproducción|Échec de la lecture|Wiedergabe fehlgeschlagen
Riprova i non riusciti|Retry failed|Reintentar fallidos|Réessayer les échecs|Fehlgeschlagene wiederholen
Salta l'inizio|Skip intro|Saltar el inicio|Passer le début|Anfang überspringen
Salta la fine|Skip outro|Saltar el final|Passer la fin|Ende überspringen
Salva|Save|Guardar|Enregistrer|Speichern
Scarica|Download|Descargar|Télécharger|Laden
Scarica la coda|Download queue|Descargar cola|Télécharger la file|Liste laden
Scarica le nuove puntate|Download new episodes|Descargar episodios nuevos|Télécharger les nouveautés|Neue Folgen laden
Scaricate|Downloaded|Descargados|Téléchargés|Geladen
Segna|Bookmark|Marcar|Marquer|Merken
Segna come ascoltati|Mark as played|Marcar como escuchados|Marquer comme écoutés|Als gehört markieren
Segna da ascoltare|Mark as unplayed|Marcar como no escuchado|Marquer non écouté|Als ungehört markieren
Segnalibri|Bookmarks|Marcadores|Signets|Lesezeichen
Segnalibro a|Bookmark at|Marcador en|Signet à|Lesezeichen bei
Segnare come ascoltate tutte le puntate di|Mark all episodes as played:|Marcar todos los episodios como escuchados:|Marquer tous les épisodes comme écoutés :|Alle Folgen als gehört markieren:
Seleziona|Select|Seleccionar|Choisir|Auswählen
Sezioni|Sections|Secciones|Sections|Bereiche
Silenzi|Silence|Silencios|Silences|Stille
Sistema nelle cartelle|Sort into folders|Organizar en carpetas|Ranger en dossiers|In Ordner sortieren
Solo con Wi-Fi|Wi-Fi only|Solo con Wi-Fi|Wi-Fi uniquement|Nur WLAN
Solo per questo podcast|Only for this podcast|Solo este podcast|Seulement ce podcast|Nur für diesen Podcast
Sostituire la libreria con la copia?|Replace the library with the backup?|¿Reemplazar la biblioteca con la copia?|Remplacer la bibliothèque par la sauvegarde ?|Mediathek durch die Sicherung ersetzen?
Spazio massimo|Maximum space|Espacio máximo|Espace maximal|Maximaler Speicher
Spegni il timer|Turn off timer|Apagar el temporizador|Désactiver la minuterie|Timer ausschalten
Sposta|Move|Mover|Déplacer|Verschieben:
Sposta in|Move to|Mover a|Déplacer|Verschieben
Sposta in altra cartella|Move to another folder|Mover a otra carpeta|Changer de dossier|In anderen Ordner
Sposta in cartella|Move to folder|Mover a carpeta|Mettre dans un dossier|In Ordner verschieben
Subito|Right away|Enseguida|Aussitôt|Sofort
Svuota|Clear|Vaciar|Vider|Leeren
Svuotare la coda?|Clear the queue?|¿Vaciar la cola?|Vider la file ?|Liste leeren?
Sì|Yes|Sí|Oui|Ja
Tema|Theme|Tema|Thème|Design
Chiaro|Light|Claro|Clair|Hell
Scuro|Dark|Oscuro|Sombre|Dunkel
Inizia|Start|Empezar|Commencer|Los geht's
Ti avviso quando esce una puntata di|You'll be notified of new episodes of|Te avisaré de los episodios nuevos de|Vous serez averti des nouveautés de|Mitteilung bei neuen Folgen von
Tieni per podcast|Keep per podcast|Conservar por podcast|Garder par podcast|Pro Podcast behalten
Tieni scaricate|Keep downloaded|Conservar descargados|Garder téléchargés|Geladen behalten
Timer|Timer|Timer|Minuterie|Timer
Togli|Remove|Quitar|Retirer|Entfernen
Togli dall'archivio|Unarchive|Desarchivar|Désarchiver|Aus Archiv holen
Togli dalla cartella|Remove from folder|Quitar de la carpeta|Retirer du dossier|Aus Ordner entfernen
Togli i silenzi|Trim silence|Recortar silencios|Couper les silences|Stille kürzen
Tolta dall'archivio|Unarchived|Desarchivado|Désarchivé|Aus Archiv geholt
Tutte|All|Todos|Tous|Alle
Tutti|All|Todos|Tous|Alle
Velocità|Speed|Velocidad|Vitesse|Tempo
Versione|Version|Versión|Version|Version
Voce più forte|Volume boost|Voz más fuerte|Voix plus forte|Lautere Stimme
1 giorno|1 day|1 día|1 jour|1 Tag
3 giorni|3 days|3 días|3 jours|3 Tage
1 settimana|1 week|1 semana|1 semaine|1 Woche
2 settimane|2 weeks|2 semanas|2 semaines|2 Wochen
1 mese|1 month|1 mes|1 mois|1 Monat
3 mesi|3 months|3 meses|3 mois|3 Monate
1,5 min|1.5 min|1,5 min|1,5 min|1,5 Min.
giorni|days|días|jours|Tage
settimane|weeks|semanas|semaines|Wochen
ore|hours|horas|heures|Stunden
mai|never|nunca|jamais|nie
subito|right away|enseguida|aussitôt|sofort
a puntate in sequenza|serial episodes|episodios en serie|épisodes en série|fortlaufende Folgen
annullare l'iscrizione a|unsubscribe from|cancelar la suscripción a|se désabonner de|Abo beenden:
eliminare|delete|eliminar|supprimer|löschen:
togliere|remove|quitar|retirer|entfernen:
e|and|y|et|und
archiviata|archived|archivado|archivé|archiviert
archiviate|archived|archivados|archivés|archiviert
ascoltata|played|escuchado|écouté|gehört
cartelle|folders|carpetas|dossiers|Ordner
la cartella|the folder|la carpeta|le dossier|den Ordner
restano|stay|se conservan|sont conservés|bleiben
i podcast|podcasts|los podcasts|les podcasts|Podcasts
le radio|stations|las radios|les radios|Sender
podcast|podcasts|podcasts|podcasts|Podcasts
podcast?|podcasts?|podcasts?|podcasts ?|Podcasts?
radio|stations|radios|radios|Sender
radio dalle preferite|stations from favourites|radios de favoritas|radios des favoris|Sender aus Favoriten
download avviati|downloads started|descargas iniciadas|téléchargements lancés|Downloads gestartet
elimina dopo|delete after|eliminar tras|suppr. après|löschen nach
elimina subito|delete right away|eliminar enseguida|suppr. aussitôt|sofort löschen
file scaricati?|downloaded files?|archivos descargados?|fichiers téléchargés ?|Dateien?
file scaricato?|downloaded file?|archivo descargado?|fichier téléchargé ?|Datei?
in|to|a|vers|nach
in coda|queued|en cola|en file|in der Liste
liberi sul telefono|free on the phone|libres en el teléfono|libres sur le téléphone|frei auf dem Telefon
nuove|new|nuevos|nouveaux|neu
preferita|favourite|favorita|favorite|Favorit
preferite|favourites|favoritas|favorites|Favoriten
puntata|episode|episodio|épisode|Folge
puntate|episodes|episodios|épisodes|Folgen
puntata archiviata|episode archived|episodio archivado|épisode archivé|Folge archiviert
puntate archiviate|episodes archived|episodios archivados|épisodes archivés|Folgen archiviert
puntata eliminata|episode deleted|episodio eliminado|épisode supprimé|Folge gelöscht
puntate eliminate|episodes deleted|episodios eliminados|épisodes supprimés|Folgen gelöscht
puntata nuova|new episode|episodio nuevo|nouvel épisode|neue Folge
puntate nuove|new episodes|episodios nuevos|nouveaux épisodes|neue Folgen
puntata segnata come ascoltata|episode marked as played|episodio marcado como escuchado|épisode marqué écouté|Folge als gehört markiert
puntate segnate come ascoltate|episodes marked as played|episodios marcados como escuchados|épisodes marqués écoutés|Folgen als gehört markiert
puntate ascoltate?|played episodes?|episodios escuchados?|épisodes écoutés ?|gehörte Folgen?
scaricata|downloaded|descargado|téléchargé|geladen
scaricate|downloaded|descargados|téléchargés|geladen
selezionata|selected|seleccionado|sélectionné|ausgewählt
selezionate|selected|seleccionados|sélectionnés|ausgewählt
selezionato|selected|seleccionado|sélectionné|ausgewählt
selezionati|selected|seleccionados|sélectionnés|ausgewählt
spostati|moved|movidos|déplacés|verschoben
creata|created|creada|créé|erstellt
tolte dall'archivio|unarchived|desarchivados|désarchivés|aus Archiv geholt
tolti dalla cartella|removed from folder|quitados de la carpeta|retirés du dossier|aus Ordner entfernt
errore|error|error|erreur|Fehler
File OPML non leggibile|Unreadable OPML file|Archivo OPML ilegible|Fichier OPML illisible|OPML-Datei nicht lesbar
Ieri|Yesterday|Ayer|Hier|Gestern
Oggi|Today|Hoy|Aujourd'hui|Heute
Non è un feed di podcast|Not a podcast feed|No es un feed de podcast|Pas un flux de podcast|Kein Podcast-Feed
Puntata nuova|New episode|Episodio nuevo|Nouvel épisode|Neue Folge
Puntata|Episode|Episodio|Épisode|Folge
feed con errori di formato|malformed feed|feed con errores de formato|flux mal formé|fehlerhafter Feed
feed non più disponibile|feed no longer available|feed ya no disponible|flux indisponible|Feed nicht mehr verfügbar
feed privato o bloccato|private or blocked feed|feed privado o bloqueado|flux privé ou bloqué|privater oder gesperrter Feed
errore del server|server error|error del servidor|erreur du serveur|Serverfehler
server non raggiungibile|server unreachable|servidor no disponible|serveur injoignable|Server nicht erreichbar
l'indirizzo porta a una pagina web, non a un feed|the address is a web page, not a feed|la dirección es una página web, no un feed|l'adresse mène à une page web, pas à un flux|die Adresse ist eine Webseite, kein Feed
Almeno un capitolo|At least one chapter|Al menos un capítulo|Au moins un chapitre|Mindestens ein Kapitel
Ascolto|Playing|Escucha|Écoute|Hören
Capitoli|Chapters|Capítulos|Chapitres|Kapitel
Capitolo|Chapter|Capítulo|Chapitre|Kapitel
Nessun segnalibro|No bookmarks|Ningún marcador|Aucun signet|Keine Lesezeichen
Nome del segnalibro|Bookmark name|Nombre del marcador|Nom du signet|Name des Lesezeichens
Note|Notes|Notas|Notes|Notizen
Segnalibro eliminato|Bookmark deleted|Marcador eliminado|Signet supprimé|Lesezeichen gelöscht
Aggiunta alle preferite|Added to favourites|Añadida a favoritas|Ajoutée aux favoris|Zu Favoriten hinzugefügt
Anni 60|60s|Años 60|Années 60|60er
Anni 70|70s|Años 70|Années 70|70er
Anni 80|80s|Años 80|Années 80|80er
Anni 90|90s|Años 90|Années 90|90er
Brani|Songs|Canciones|Titres|Titel
Catalogo non raggiungibile|Catalogue unreachable|Catálogo no disponible|Catalogue injoignable|Verzeichnis nicht erreichbar
Classica|Classical|Clásica|Classique|Klassik
Connessione…|Connecting…|Conectando…|Connexion…|Verbindung…
Copiato|Copied|Copiado|Copié|Kopiert
Cultura|Culture|Cultura|Culture|Kultur
Elettronica|Electronic|Electrónica|Électronique|Elektronik
Generi|Genres|Géneros|Genres|Genres
IN ONDA|ON AIR|EN VIVO|EN DIRECT|LIVE
In diretta|Live|En directo|En direct|Live
in diretta|live|en directo|en direct|live
Indirizzo non leggibile|Unreadable address|Dirección ilegible|Adresse illisible|Adresse nicht lesbar
Indirizzo non valido|Invalid address|Dirección no válida|Adresse non valide|Ungültige Adresse
Latina|Latin|Latina|Latine|Latin
Nessun brano|No songs|Ninguna canción|Aucun titre|Keine Titel
Nessuna radio|No stations|Ninguna radio|Aucune radio|Keine Sender
Non raggiungibile|Unreachable|No disponible|Injoignable|Nicht erreichbar
Notizie|News|Noticias|Infos|Nachrichten
Nuova radio|New station|Nueva radio|Nouvelle radio|Neuer Sender
Paesi|Countries|Países|Pays|Länder
Parlato|Talk|Hablada|Parlé|Talk
Preferita|Favourite|Favorita|Favorite|Favorit
Preferite|Favourites|Favoritas|Favorites|Favoriten
Radio non raggiungibile|Station unreachable|Radio no disponible|Radio injoignable|Sender nicht erreichbar
Recenti|Recent|Recientes|Récentes|Zuletzt
Religione|Religion|Religión|Religion|Religion
Riprova|Retry|Reintentar|Réessayer|Wiederholen
Svuotare i brani?|Clear the songs?|¿Vaciar las canciones?|Vider les titres ?|Titel leeren?
Tolta dalle preferite|Removed from favourites|Quitada de favoritas|Retirée des favoris|Aus Favoriten entfernt
Avvisi quando esce una puntata dei podcast con il campanello acceso|Alerts for new episodes of podcasts with the bell on|Avisos de episodios nuevos de los podcasts con campana|Alertes des podcasts dont la cloche est active|Hinweise zu Podcasts mit aktiver Glocke
Aggiorna|Refresh|Actualizar|Actualiser|Aktualisieren
Aggiungi a una playlist|Add to a playlist|Añadir a una lista|Ajouter à une playlist|Zu einer Playlist hinzufügen
Aggiunto a|Added to|Añadido a|Ajouté à|Hinzugefügt zu
Album|Albums|Álbumes|Albums|Alben
Altri|More|Más|Plus|Mehr
Apri le impostazioni|Open settings|Abrir ajustes|Ouvrir les réglages|Einstellungen öffnen
Artista sconosciuto|Unknown artist|Artista desconocido|Artiste inconnu|Unbekannter Künstler
Artisti|Artists|Artistas|Artistes|Künstler
Artisti vari|Various artists|Varios artistas|Artistes variés|Verschiedene Künstler
Brano non trovato|Track not found|Canción no encontrada|Titre introuvable|Titel nicht gefunden
Brano, artista o album|Track, artist or album|Canción, artista o álbum|Titre, artiste ou album|Titel, Künstler oder Album
Cartelle|Folders|Carpetas|Dossiers|Ordner
Casuale|Shuffle|Aleatorio|Aléatoire|Zufällig
Consenti l'accesso|Allow access|Permitir acceso|Autoriser l'accès|Zugriff erlauben
Dopo questo brano|After this track|Después de esta canción|Après ce titre|Nach diesem Titel
Elenco|List|Lista|Liste|Liste
Elimina playlist|Delete playlist|Eliminar lista|Supprimer la playlist|Playlist löschen
Eliminare la playlist?|Delete the playlist?|¿Eliminar la lista?|Supprimer la playlist ?|Playlist löschen?
I brani restano sul telefono|The tracks stay on the phone|Las canciones siguen en el teléfono|Les titres restent sur le téléphone|Die Titel bleiben auf dem Telefon
In ordine|In order|En orden|Dans l'ordre|Der Reihe nach
Memoria del telefono|Phone storage|Memoria del teléfono|Mémoire du téléphone|Telefonspeicher
Musica non leggibile|Music can't be read|No se puede leer la música|Musique illisible|Musik nicht lesbar
Nessun accesso alla musica|No access to music|Sin acceso a la música|Pas d'accès à la musique|Kein Zugriff auf Musik
Nessun album|No albums|Ningún álbum|Aucun album|Keine Alben
Nessun brano sul telefono|No tracks on the phone|No hay canciones en el teléfono|Aucun titre sur le téléphone|Keine Titel auf dem Telefon
Nessuna playlist|No playlists|Ninguna lista|Aucune playlist|Keine Playlists
Nuova playlist|New playlist|Nueva lista|Nouvelle playlist|Neue Playlist
Playlist|Playlists|Listas|Playlists|Playlists
Playlist eliminata|Playlist deleted|Lista eliminada|Playlist supprimée|Playlist gelöscht
Playlist vuota|Empty playlist|Lista vacía|Playlist vide|Leere Playlist
Ripeti il brano|Repeat track|Repetir canción|Répéter le titre|Titel wiederholen
Ripeti tutto|Repeat all|Repetir todo|Tout répéter|Alle wiederholen
Ripetizione spenta|Repeat off|Repetición desactivada|Répétition désactivée|Wiederholen aus
Riproduci|Play|Reproducir|Lire|Abspielen
Riproduci dopo|Play next|Reproducir después|Lire ensuite|Als Nächstes abspielen
Senza album|No album|Sin álbum|Sans album|Ohne Album
Senza titolo|Untitled|Sin título|Sans titre|Ohne Titel
Togli dalla playlist|Remove from playlist|Quitar de la lista|Retirer de la playlist|Aus Playlist entfernen
Tolto dalla playlist|Removed from playlist|Quitada de la lista|Retiré de la playlist|Aus Playlist entfernt
Tutti i brani|All tracks|Todas las canciones|Tous les titres|Alle Titel
Vai all'album|Go to album|Ir al álbum|Aller à l'album|Zum Album
Vai all'artista|Go to artist|Ir al artista|Aller à l'artiste|Zum Künstler
brani|tracks|canciones|titres|Titel
brani aggiunti a|tracks added to|canciones añadidas a|titres ajoutés à|Titel hinzugefügt zu
brano|track|canción|titre|Titel
casuale|shuffle|aleatorio|aléatoire|zufällig
Brano non riproducibile|Track can't be played|No se puede reproducir la canción|Titre illisible|Titel kann nicht abgespielt werden
Album non trovato|Album not found|Álbum no encontrado|Album introuvable|Album nicht gefunden
Anno|Year|Año|Année|Jahr
Applica|Apply|Aplicar|Appliquer|Anwenden
Applica tutte|Apply all|Aplicar todas|Tout appliquer|Alle anwenden
Applicare tutte le correzioni?|Apply all corrections?|¿Aplicar todas las correcciones?|Appliquer toutes les corrections ?|Alle Korrekturen anwenden?
Artista|Artist|Artista|Artiste|Künstler
Cambia copertina|Change cover|Cambiar portada|Changer la pochette|Cover ändern
Cerca dati e copertina|Find details and cover|Buscar datos y portada|Chercher infos et pochette|Daten und Cover suchen
Controlla i nuovi album|Check new albums|Revisar álbumes nuevos|Vérifier les nouveaux albums|Neue Alben prüfen
Controllo dei dati|Checking details|Revisando datos|Vérification des infos|Daten werden geprüft
Controllo dei nuovi album spento|New album check off|Revisión de álbumes nuevos desactivada|Vérification des nouveaux albums désactivée|Prüfung neuer Alben aus
Controllo fermato|Check stopped|Revisión detenida|Vérification arrêtée|Prüfung angehalten
Copertina cambiata|Cover changed|Portada cambiada|Pochette changée|Cover geändert
Correggi dati e copertine|Fix details and covers|Corregir datos y portadas|Corriger infos et pochettes|Daten und Cover korrigieren
Da controllare|To review|Por revisar|À vérifier|Zu prüfen
Dati corretti|Details corrected|Datos corregidos|Infos corrigées|Daten korrigiert
Dati già corretti|Details already correct|Datos ya correctos|Infos déjà correctes|Daten bereits korrekt
Dati originali|Original details|Datos originales|Infos d'origine|Originaldaten
Ferma il controllo|Stop checking|Detener la revisión|Arrêter la vérification|Prüfung anhalten
I file non sono stati toccati|The files were not changed|Los archivos no se han modificado|Les fichiers n'ont pas été modifiés|Die Dateien wurden nicht verändert
I nuovi album si controllano da soli|New albums are checked automatically|Los álbumes nuevos se revisan solos|Les nouveaux albums sont vérifiés automatiquement|Neue Alben werden automatisch geprüft
Ignora|Ignore|Ignorar|Ignorer|Ignorieren
Modifica dati|Edit details|Editar datos|Modifier les infos|Daten bearbeiten
Nessuna copertina trovata|No cover found|No se encontró ninguna portada|Aucune pochette trouvée|Kein Cover gefunden
Niente da controllare|Nothing to review|Nada por revisar|Rien à vérifier|Nichts zu prüfen
Numero|Number|Número|Numéro|Nummer
Originale|Original|Original|Originale|Original
Ricerca in corso…|Searching…|Buscando…|Recherche…|Suche läuft…
Cartelle della musica|Music folders|Carpetas de música|Dossiers de musique|Musikordner
Nessuna cartella scelta|No folder selected|Ninguna carpeta elegida|Aucun dossier choisi|Kein Ordner ausgewählt
Scegli le cartelle|Choose folders|Elegir carpetas|Choisir les dossiers|Ordner auswählen
Scelte|Selected|Elegidas|Choisis|Ausgewählt
Rileggi la musica del telefono|Rescan phone music|Volver a leer la música del teléfono|Relire la musique du téléphone|Musik auf dem Telefon neu einlesen
Scrittura non riuscita|Writing failed|No se pudo escribir|Échec de l'écriture|Schreiben fehlgeschlagen
Scrivere i dati corretti e la copertina nei file?|Write the corrected details and cover to the files?|¿Escribir los datos corregidos y la portada en los archivos?|Écrire les infos corrigées et la pochette dans les fichiers ?|Korrigierte Daten und Cover in die Dateien schreiben?
Scrivi|Write|Escribir|Écrire|Schreiben
Scrivi nei file|Write to files|Escribir en los archivos|Écrire dans les fichiers|In Dateien schreiben
Senza rete|No connection|Sin conexión|Pas de connexion|Keine Verbindung
Senza rete: controllo sospeso|No connection: check paused|Sin conexión: revisión en pausa|Pas de connexion : vérification en pause|Keine Verbindung: Prüfung pausiert
Serve Android 11 o successivo|Requires Android 11 or later|Requiere Android 11 o posterior|Nécessite Android 11 ou plus récent|Erfordert Android 11 oder neuer
Titolo|Title|Título|Titre|Titel
Togli tutte le correzioni|Remove all corrections|Quitar todas las correcciones|Retirer toutes les corrections|Alle Korrekturen entfernen
Togliere tutte le correzioni?|Remove all corrections?|¿Quitar todas las correcciones?|Retirer toutes les corrections ?|Alle Korrekturen entfernen?
Tutti gli album sono già controllati|All albums already checked|Todos los álbumes ya están revisados|Tous les albums sont déjà vérifiés|Alle Alben sind bereits geprüft
album|album|álbumes|albums|Alben
album corretti|albums corrected|álbumes corregidos|albums corrigés|Alben korrigiert
album da controllare|album to review|álbum por revisar|album à vérifier|Album zu prüfen
album da controllare |albums to review|álbumes por revisar|albums à vérifier|Alben zu prüfen
da controllare|to review|por revisar|à vérifier|zu prüfen
file aggiornati|files updated|archivos actualizados|fichiers mis à jour|Dateien aktualisiert
file aggiornato|file updated|archivo actualizado|fichier mis à jour|Datei aktualisiert
non riusciti|failed|fallidos|échoués|fehlgeschlagen
album corretto|album corrected|álbum corregido|album corrigé|Album korrigiert
`;
var TRADUZIONI = {};
(function () {
  var k = { en: 1, es: 2, fr: 3, de: 4 }[LINGUA];
  if (!k) return;
  TESTI.split('\n').forEach(function (r) { var c = r.split('|'); if (c.length === 5) TRADUZIONI[c[0]] = c[k]; });
})();
function T(s) { var t = TRADUZIONI[s]; return t == null ? s : t.replace(/ $/, ''); }

/* ---------- tema ---------- */
function temaScelto() { return localStorage.getItem('sintonia-tema') || 'auto'; }
var temaSistemaScuro = !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
function applicaTema() {
  var t = temaScelto(), scuro = t === 'scuro' || t === 'auto' && temaSistemaScuro;
  document.documentElement.dataset.tema = scuro ? 'scuro' : 'chiaro';
  var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = scuro ? '#171512' : '#f4efe6';
  if (window.Sistema && Sistema.barre) Sistema.barre(scuro); // icone della barra di stato
}
applicaTema();
if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) { temaSistemaScuro = e.matches; applicaTema(); });
function cambiaLingua(l) { localStorage.setItem('sintonia-lingua', l); location.reload(); }
function cambiaTema(t) { localStorage.setItem('sintonia-tema', t); applicaTema(); }

/* ---------- primo avvio ---------- */
function primoAvvio() {
  if (localStorage.getItem('sintonia-avvio')) return;
  var el = document.getElementById('avvio');
  function disegna() {
    el.innerHTML = '<div class="av-in"><img class="av-logo" src="img/logo.png" alt=""><h1>Sintonia</h1>' +
      '<h3 class="sez">' + T('Lingua') + '</h3><div class="griglia-scelte">' + LINGUE.map(function (l) { return '<button class="' + (l[0] === LINGUA ? 'on' : '') + '" data-l="' + l[0] + '">' + l[1] + '</button>'; }).join('') + '</div>' +
      '<h3 class="sez">' + T('Tema') + '</h3><div class="griglia-scelte">' + [['auto', 'Automatico'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']].map(function (t) { return '<button class="' + (t[0] === temaScelto() ? 'on' : '') + '" data-t="' + t[0] + '">' + T(t[1]) + '</button>'; }).join('') + '</div>' +
      '<button class="btn" data-inizia="1">' + T('Inizia') + '</button></div>';
  }
  el.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.l) { if (b.dataset.l !== LINGUA) cambiaLingua(b.dataset.l); }
    else if (b.dataset.t) { cambiaTema(b.dataset.t); disegna(); }
    else { localStorage.setItem('sintonia-avvio', '1'); localStorage.setItem('sintonia-lingua', LINGUA); el.classList.remove('aperto'); }
  });
  disegna(); el.classList.add('aperto');
}
