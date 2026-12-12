package com.perpetux.sintonia.player;

import android.content.Context;

import android.app.PendingIntent;
import android.content.Intent;
import android.media.audiofx.LoudnessEnhancer;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.ForwardingPlayer;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Metadata;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.Tracks;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DataSource;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.datasource.ResolvingDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.drm.DrmSessionManagerProvider;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.source.MediaSource;
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy;
import androidx.media3.extractor.DefaultExtractorsFactory;
import androidx.media3.extractor.mp3.Mp3Extractor;
import androidx.media3.extractor.metadata.icy.IcyInfo;
import androidx.media3.extractor.metadata.id3.ChapterFrame;
import androidx.media3.extractor.metadata.id3.Id3Frame;
import androidx.media3.extractor.metadata.id3.TextInformationFrame;
import androidx.media3.session.DefaultMediaNotificationProvider;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import androidx.media3.session.MediaLibraryService;
import androidx.media3.session.LibraryResult;
import com.google.common.collect.ImmutableList;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * Servizio di riproduzione: tiene vivo l'audio in background e fornisce notifica, schermata di blocco,
 * tasti delle cuffie e Bluetooth. I comandi "precedente/successivo" diventano salti indietro/avanti,
 * come si usa nelle app per podcast.
 */
@OptIn(markerClass = UnstableApi.class)
public class PlaybackService extends MediaLibraryService {

    static ExoPlayer player;
    static MediaSession session;

    // ---------- voce più forte ----------
    private static final int GUADAGNO_MB = 900; // 9 dB
    private static LoudnessEnhancer effetto;
    private static boolean voce;

    static void voceForte(boolean on) { voce = on; applicaVoce(); }

    private static void applicaVoce() {
        try {
            if (effetto != null) { effetto.release(); effetto = null; }
            int s = player != null ? player.getAudioSessionId() : 0;
            if (!voce || s == 0) return;
            effetto = new LoudnessEnhancer(s);
            effetto.setTargetGain(GUADAGNO_MB);
            effetto.setEnabled(true);
        } catch (RuntimeException e) {
            effetto = null; // telefono senza questo effetto
        }
    }

    // ---------- voce più chiara e volume uniforme (DynamicsProcessing, Android 9+) ----------
    // chiara: taglio dei bassi rumorosi, presenza della voce (2-5 kHz), compressione leggera
    // uniforme: compressore con recupero del volume + limitatore, per podcast registrati a volumi diversi
    static boolean chiara, uniforme;
    private static android.media.audiofx.DynamicsProcessing dinamica;

    static void elaborazione(boolean ch, boolean un) { chiara = ch; uniforme = un; applicaDinamica(); }

    private static void applicaDinamica() {
        try {
            if (dinamica != null) { dinamica.release(); dinamica = null; }
            int s = player != null ? player.getAudioSessionId() : 0;
            if ((!chiara && !uniforme) || s == 0 || android.os.Build.VERSION.SDK_INT < 28) return;
            android.media.audiofx.DynamicsProcessing.Config c = new android.media.audiofx.DynamicsProcessing.Config.Builder(
                    android.media.audiofx.DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION, 2,
                    chiara, 4, true, 1, false, 0, true).build();
            if (chiara) {
                android.media.audiofx.DynamicsProcessing.Eq eq = new android.media.audiofx.DynamicsProcessing.Eq(true, true, 4);
                float[][] bande = { { 120, -8f }, { 1500, 0f }, { 5000, 4f }, { 20000, 1f } };
                for (int i = 0; i < 4; i++) { eq.getBand(i).setCutoffFrequency(bande[i][0]); eq.getBand(i).setGain(bande[i][1]); eq.getBand(i).setEnabled(true); }
                c.setPreEqAllChannelsTo(eq);
            }
            android.media.audiofx.DynamicsProcessing.Mbc mbc = new android.media.audiofx.DynamicsProcessing.Mbc(true, true, 1);
            android.media.audiofx.DynamicsProcessing.MbcBand b = mbc.getBand(0);
            b.setEnabled(true); b.setCutoffFrequency(20000); b.setAttackTime(10); b.setReleaseTime(200);
            b.setRatio(uniforme ? 4f : 2f); b.setThreshold(uniforme ? -28f : -20f); b.setKneeWidth(6);
            b.setNoiseGateThreshold(-90); b.setExpanderRatio(1); b.setPreGain(0); b.setPostGain(uniforme ? 9f : 3f);
            c.setMbcAllChannelsTo(mbc);
            c.setLimiterAllChannelsTo(new android.media.audiofx.DynamicsProcessing.Limiter(true, true, 0, 1, 60, 10, -2, 0));
            dinamica = new android.media.audiofx.DynamicsProcessing(0, s, c);
            dinamica.setEnabled(true);
        } catch (RuntimeException e) {
            dinamica = null; // telefono senza questo effetto
        }
    }

    // ---------- widget del mini lettore ----------
    private final Player.Listener ascoltaWidget = new Player.Listener() {
        @Override public void onEvents(@NonNull Player p, @NonNull Player.Events ev) {
            if (ev.containsAny(Player.EVENT_MEDIA_METADATA_CHANGED, Player.EVENT_IS_PLAYING_CHANGED, Player.EVENT_PLAY_WHEN_READY_CHANGED,
                    Player.EVENT_MEDIA_ITEM_TRANSITION, Player.EVENT_PLAYBACK_STATE_CHANGED)) aggiornaWidget();
        }
    };

    private void aggiornaWidget() {
        if (player == null) return;
        try {
            MediaMetadata md = player.getMediaMetadata();
            String tit = md.title != null ? md.title.toString() : "", sotto = md.artist != null ? md.artist.toString() : md.albumTitle != null ? md.albumTitle.toString() : "";
            if (eRadio(player.getCurrentMediaItem()) && !brano.isEmpty()) sotto = brano;
            String img = md.artworkUri != null ? md.artworkUri.toString() : "";
            if (img.startsWith("file:")) img = md.artworkUri.getPath();
            int st = player.getPlaybackState();
            WidgetLettore.aggiorna(this, tit, sotto, img, player.getPlayWhenReady() && st != Player.STATE_IDLE && st != Player.STATE_ENDED);
        } catch (Exception ignorata) { }
    }

    private final Player.Listener ascoltaVoce = new Player.Listener() {
        @Override public void onAudioSessionIdChanged(int id) { applicaVoce(); applicaDinamica(); }
    };

    /** Capitoli ID3 (CHAP) del file in riproduzione. */
    static JSArray capitoli() {
        JSArray l = new JSArray();
        if (player == null) return l;
        for (Tracks.Group g : player.getCurrentTracks().getGroups()) {
            for (int i = 0; i < g.length; i++) {
                Metadata md = g.getTrackFormat(i).metadata;
                if (md == null) continue;
                for (int k = 0; k < md.length(); k++) {
                    if (!(md.get(k) instanceof ChapterFrame)) continue;
                    ChapterFrame f = (ChapterFrame) md.get(k);
                    String nome = "";
                    for (int j = 0; j < f.getSubFrameCount(); j++) {
                        Id3Frame sf = f.getSubFrame(j);
                        if (sf instanceof TextInformationFrame && "TIT2".equals(sf.id) && !((TextInformationFrame) sf).values.isEmpty())
                            nome = ((TextInformationFrame) sf).values.get(0);
                    }
                    JSObject o = new JSObject();
                    o.put("inizio", f.startTimeMs / 1000.0);
                    o.put("nome", nome);
                    l.put(o);
                }
            }
        }
        return l;
    }

    // ---------- Audiobookshelf: il token d'accesso dura un'ora, quindi non sta negli indirizzi audio ----------
    // L'app lo aggiorna (absToken); ogni richiesta verso quel server riceve l'intestazione Authorization del momento.
    static final String ABS = "sintonia-abs";
    static String absHost(Context c) { return c.getSharedPreferences(ABS, 0).getString("host", ""); }
    static String absToken(Context c) { return c.getSharedPreferences(ABS, 0).getString("token", ""); }
    static boolean perAbs(Context c, Uri u) {
        String h = absHost(c);
        return u != null && !h.isEmpty() && h.equalsIgnoreCase(u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : ""));
    }

    // ---------- audiolibri: un libro è un elenco di file, id "<idLibro>:<indice>" ----------
    static boolean eLibro(MediaItem m) { return m != null && m.mediaId.startsWith("b") && m.mediaId.contains(":"); }

    static MediaItem voceLibro(org.json.JSONObject o, String libro, String autore, String img) {
        MediaMetadata.Builder md = new MediaMetadata.Builder()
                .setTitle(o.optString("titolo", libro))
                .setArtist(autore)
                .setAlbumTitle(libro)
                .setMediaType(MediaMetadata.MEDIA_TYPE_AUDIO_BOOK_CHAPTER);
        if (img != null && !img.isEmpty()) md.setArtworkUri(img.startsWith("/") ? Uri.fromFile(new File(img)) : Uri.parse(img));
        String url = o.optString("url", "");
        Uri u = url.startsWith("/") ? Uri.fromFile(new File(url)) : Uri.parse(url);
        return new MediaItem.Builder().setMediaId(o.optString("id", url)).setUri(u).setMediaMetadata(md.build()).build();
    }

    // ---------- musica sul telefono ----------
    static boolean eMusica(MediaItem m) { return m != null && m.mediaId.startsWith("m"); }

    /** Brano della musica: "url" è un indirizzo content:// di MediaStore, "img" la copertina salvata dall'app. */
    static MediaItem voceMusica(org.json.JSONObject o) {
        MediaMetadata.Builder md = new MediaMetadata.Builder()
                .setTitle(o.optString("titolo", ""))
                .setArtist(o.optString("artista", ""))
                .setAlbumTitle(o.optString("album", ""))
                .setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC);
        String img = o.optString("img", "");
        if (!img.isEmpty()) md.setArtworkUri(img.startsWith("/") ? Uri.fromFile(new File(img)) : Uri.parse(img));
        String url = o.optString("url", "");
        Uri u = url.startsWith("/") ? Uri.fromFile(new File(url)) : Uri.parse(url);
        return new MediaItem.Builder().setMediaId(o.optString("id", url)).setUri(u).setMediaMetadata(md.build()).build();
    }

    private static Boolean attrMusica = null;
    /** Musica o parlato: Android regola di conseguenza il volume delle notifiche e degli altri suoni. */
    static void attributi(boolean musica) {
        if (player == null || (attrMusica != null && attrMusica == musica)) return;
        attrMusica = musica;
        player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(musica ? C.AUDIO_CONTENT_TYPE_MUSIC : C.AUDIO_CONTENT_TYPE_SPEECH)
                .build(), true);
    }

    // ---------- opzioni della musica (modello Auxio) ----------
    static boolean riavvolgi = true, pausaRipeti = false, cuffie = false;
    static String rg = "no"; // normalizzazione del volume (ReplayGain): no | brano | album
    static float preamp = 0f;
    private static float guadagnoRg = 0f; // dB del brano in ascolto

    /** ReplayGain dai tag (ID3 TXXX, commenti Vorbis): si legge dal testo delle voci, valido per tutti i formati. */
    static void leggiRg() {
        guadagnoRg = 0f;
        if (player == null || "no".equals(rg) || !eMusica(player.getCurrentMediaItem())) return;
        Float brano = null, album = null;
        java.util.regex.Pattern pt = java.util.regex.Pattern.compile("REPLAYGAIN_(TRACK|ALBUM)_GAIN[\\s:=]+(?:values=\\[)?\\s*([-+]?\\d+(?:[.,]\\d+)?)", java.util.regex.Pattern.CASE_INSENSITIVE);
        for (Tracks.Group g : player.getCurrentTracks().getGroups()) {
            for (int i = 0; i < g.length; i++) {
                Metadata md = g.getTrackFormat(i).metadata;
                if (md == null) continue;
                for (int k = 0; k < md.length(); k++) {
                    java.util.regex.Matcher m = pt.matcher(String.valueOf(md.get(k)));
                    if (!m.find()) continue;
                    float v;
                    try { v = Float.parseFloat(m.group(2).replace(',', '.')); } catch (NumberFormatException e) { continue; }
                    if ("TRACK".equalsIgnoreCase(m.group(1))) brano = v; else album = v;
                }
            }
        }
        Float g = "album".equals(rg) ? (album != null ? album : brano) : (brano != null ? brano : album);
        if (g != null) guadagnoRg = g + preamp;
    }

    /** Solo attenuazione (un guadagno positivo distorcerebbe): volume del lettore = 10^(dB/20). */
    static void applicaRg() {
        if (player == null) return;
        boolean mus = eMusica(player.getCurrentMediaItem());
        float dB = mus && !"no".equals(rg) ? Math.min(0f, guadagnoRg) : 0f;
        player.setVolume((float) Math.pow(10, dB / 20.0));
    }

    private final Player.Listener ascoltaMusica = new Player.Listener() {
        @Override public void onTracksChanged(@NonNull Tracks t) { leggiRg(); applicaRg(); }
        @Override public void onMediaItemTransition(MediaItem m, int motivo) {
            if (motivo == Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT && pausaRipeti && player != null && eMusica(m)) player.pause();
        }
    };

    /** Avvio con le cuffie: quando si collegano cuffie (a filo, USB, Bluetooth) e c'è qualcosa in pausa, riparte. */
    private android.media.AudioDeviceCallback richiamoCuffie;
    private long cuffieDa;
    private static boolean sonoCuffie(android.media.AudioDeviceInfo d) {
        int t = d.getType();
        return t == android.media.AudioDeviceInfo.TYPE_WIRED_HEADSET || t == android.media.AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                || t == android.media.AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == android.media.AudioDeviceInfo.TYPE_USB_HEADSET
                || (android.os.Build.VERSION.SDK_INT >= 31 && t == android.media.AudioDeviceInfo.TYPE_BLE_HEADSET);
    }
    private void ascoltaCuffie() {
        android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
        if (am == null) return;
        cuffieDa = System.currentTimeMillis();
        richiamoCuffie = new android.media.AudioDeviceCallback() {
            @Override public void onAudioDevicesAdded(android.media.AudioDeviceInfo[] l) {
                if (System.currentTimeMillis() - cuffieDa < 2000) return; // all'avvio arrivano quelle già collegate
                if (!cuffie || player == null || player.isPlaying() || player.getMediaItemCount() == 0) return;
                for (android.media.AudioDeviceInfo d : l) if (sonoCuffie(d)) { main.postDelayed(() -> { if (player != null && !player.isPlaying()) { player.prepare(); player.play(); } }, 800); return; }
            }
        };
        am.registerAudioDeviceCallback(richiamoCuffie, main);
    }

    // ---------- radio ----------
    static List<MediaItem> radio = new ArrayList<>(); // preferite, per avanti e indietro
    static String brano = "";
    static boolean riprovo;
    private final Handler main = new Handler(Looper.getMainLooper());
    private static final int[] ATTESE = {2, 4, 8, 15, 30};
    private int tentativi;
    private long daQuando;
    private String tit = "", art = ""; // metadati ID3 (HLS)

    static boolean eRadio(MediaItem m) { return m != null && m.mediaId.startsWith("r"); }

    static MediaItem voceRadio(String id, String url, String titolo, String img, boolean hls) {
        MediaMetadata.Builder md = new MediaMetadata.Builder().setTitle(titolo).setStation(titolo)
                .setMediaType(MediaMetadata.MEDIA_TYPE_RADIO_STATION);
        if (img != null && !img.isEmpty()) md.setArtworkUri(Uri.parse(img));
        MediaItem.Builder b = new MediaItem.Builder().setMediaId(id).setUri(url).setMediaMetadata(md.build());
        if (hls) b.setMimeType(MimeTypes.APPLICATION_M3U8);
        return b.build();
    }

    /** Brano precedente: con "riavvolgi" prima torna all'inizio del brano (dopo 3 s), come fa Media3. */
    private static void precedente(ExoPlayer p) {
        if (riavvolgi) { p.seekToPrevious(); return; }
        if (p.hasPreviousMediaItem()) p.seekToPreviousMediaItem(); else p.seekTo(0);
    }

    /** Passa alla preferita successiva o precedente. */
    private static void cambia(ExoPlayer p, int verso) {
        MediaItem ora = p.getCurrentMediaItem();
        int n = radio.size();
        if (ora == null || n < 2) return;
        int i = -1;
        for (int k = 0; k < n; k++) if (radio.get(k).mediaId.equals(ora.mediaId)) i = k;
        p.setMediaItem(radio.get(i < 0 ? 0 : (i + verso + n) % n));
        p.prepare();
        p.play();
    }

    /** Dopo una pausa (o un errore) la radio riparte dalla diretta, non da quello che era rimasto in memoria. */
    private static void inDiretta(ExoPlayer p) {
        if (!eRadio(p.getCurrentMediaItem())) return;
        int st = p.getPlaybackState();
        if (p.getPlayWhenReady() && st != Player.STATE_IDLE && st != Player.STATE_ENDED) return;
        p.stop();
        p.seekToDefaultPosition();
        p.prepare();
    }

    private void nuovoBrano(String t) {
        if (player == null || t == null || t.trim().equals(brano)) return;
        MediaItem m = player.getCurrentMediaItem();
        if (!eRadio(m)) return;
        brano = t.trim();
        // nella notifica: il brano come titolo, la radio sotto
        CharSequence nome = m.mediaMetadata.station;
        player.replaceMediaItem(player.getCurrentMediaItemIndex(), m.buildUpon().setMediaMetadata(m.mediaMetadata.buildUpon()
                .setTitle(brano.isEmpty() ? nome : brano).setArtist(brano.isEmpty() ? null : nome).build()).build());
    }

    /** Se lo stream cade si riprova da soli, con attese crescenti. */
    private void riprova() {
        riprovo = false;
        if (player == null || !player.getPlayWhenReady()) return;
        if (daQuando > 0 && System.currentTimeMillis() - daQuando > 30000) tentativi = 0;
        daQuando = 0;
        if (tentativi >= ATTESE.length) { tentativi = 0; player.pause(); return; }
        riprovo = true;
        MediaItem m = player.getCurrentMediaItem();
        String id = m != null ? m.mediaId : "";
        main.postDelayed(() -> {
            if (player == null || !player.getPlayWhenReady()) return;
            MediaItem ora = player.getCurrentMediaItem();
            int st = player.getPlaybackState();
            if (ora == null || !ora.mediaId.equals(id) || (st != Player.STATE_IDLE && st != Player.STATE_ENDED)) return;
            player.seekToDefaultPosition();
            player.prepare();
        }, ATTESE[tentativi++] * 1000L);
    }

    private final Player.Listener ascoltaRadio = new Player.Listener() {
        @Override public void onIsPlayingChanged(boolean si) {
            if (si) { riprovo = false; if (daQuando == 0) daQuando = System.currentTimeMillis(); }
        }
        @Override public void onMediaItemTransition(MediaItem m, int motivo) {
            brano = ""; tit = ""; art = ""; riprovo = false; tentativi = 0; daQuando = 0;
        }
        @Override public void onPlaybackStateChanged(int st) {
            if (st == Player.STATE_ENDED && player != null && eRadio(player.getCurrentMediaItem())) riprova();
        }
        @Override public void onPlayerError(@NonNull PlaybackException e) {
            riprovo = false;
            if (player != null && eRadio(player.getCurrentMediaItem())) riprova();
        }
        @Override public void onMetadata(@NonNull Metadata md) {
            boolean id3 = false;
            for (int i = 0; i < md.length(); i++) {
                Metadata.Entry en = md.get(i);
                if (en instanceof IcyInfo && ((IcyInfo) en).title != null) nuovoBrano(((IcyInfo) en).title);
                else if (en instanceof TextInformationFrame) {
                    TextInformationFrame f = (TextInformationFrame) en;
                    String v = f.values.isEmpty() ? "" : f.values.get(0);
                    if ("TIT2".equals(f.id)) { tit = v; id3 = true; }
                    else if ("TPE1".equals(f.id)) { art = v; id3 = true; }
                }
            }
            if (id3) nuovoBrano(art.isEmpty() ? tit : tit.isEmpty() ? art : art + " - " + tit);
        }
    };

    // ---------- posizione delle puntate, salvata dal servizio stesso ----------
    // L'app (WebView) in secondo piano può essere fermata o uccisa dal sistema mentre l'audio continua:
    // qui la posizione si scrive ogni 5 s in ascolto, a ogni pausa o salto e alla chiusura; l'app la rilegge all'avvio.
    static final String POSIZIONI = "sintonia-posizioni";

    private void salvaPosizione() {
        if (player == null) return;
        MediaItem m = player.getCurrentMediaItem();
        if (m == null || player.getPlaybackState() == Player.STATE_IDLE) return;
        long d = player.getDuration();
        if (eLibro(m)) { // per libro: posizione nel file, ora, durata del file, indice del file
            String[] p = m.mediaId.split(":", 2);
            getSharedPreferences(POSIZIONI, 0).edit()
                    .putString(p[0], player.getCurrentPosition() + "|" + System.currentTimeMillis() + "|" + (d > 0 ? d : 0) + "|" + p[1])
                    .apply();
            return;
        }
        if (!m.mediaId.startsWith("e")) return;
        getSharedPreferences(POSIZIONI, 0).edit()
                .putString(m.mediaId, player.getCurrentPosition() + "|" + System.currentTimeMillis() + "|" + (d > 0 ? d : 0))
                .apply();
    }

    // ---------- statistiche d'ascolto: tempo vero e tempo dell'audio, per giorno e contenuto ----------
    static final String STATISTICHE = "sintonia-statistiche";
    private String statId; private long statPos, statOra;

    /** Ogni 5 s di ascolto: "giorno|id" -> "ms audio,ms veri". La differenza è il tempo risparmiato (velocità, silenzi). */
    private void contaAscolto(boolean suona) {
        MediaItem m = player != null ? player.getCurrentMediaItem() : null;
        long ora = android.os.SystemClock.elapsedRealtime(), pos = player != null ? player.getCurrentPosition() : 0;
        if (m != null && suona && m.mediaId.equals(statId) && statOra > 0) {
            long vero = ora - statOra, audio = eRadio(m) ? vero : pos - statPos;
            // salti e cambi fanno numeri strani: si contano solo i tratti plausibili
            if (vero > 0 && vero < 20_000 && audio >= 0 && audio <= vero * 5) aggiungiStat(this, m.mediaId, audio, vero);
        }
        statId = m != null && suona ? m.mediaId : null; statPos = pos; statOra = suona ? ora : 0;
    }

    static synchronized void aggiungiStat(android.content.Context c, String id, long audio, long vero) {
        String giorno = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ROOT).format(new java.util.Date());
        android.content.SharedPreferences sp = c.getSharedPreferences(STATISTICHE, 0);
        String k = giorno + "|" + id, v = sp.getString(k, "0,0");
        long a = 0, b = 0;
        try { String[] x = v.split(","); a = Long.parseLong(x[0]); b = Long.parseLong(x[1]); } catch (Exception ignorata) { }
        sp.edit().putString(k, (a + audio) + "," + (b + vero)).apply();
    }

    /** Letti dall'app e tolti insieme: il servizio non scrive a metà. */
    static synchronized java.util.Map<String, ?> prendiStat(android.content.Context c) {
        android.content.SharedPreferences sp = c.getSharedPreferences(STATISTICHE, 0);
        java.util.Map<String, ?> tutto = new java.util.HashMap<>(sp.getAll());
        sp.edit().clear().commit();
        return tutto;
    }

    private final Runnable battitoPos = new Runnable() {
        @Override public void run() {
            contaAscolto(true);
            salvaPosizione();
            if (player != null && player.isPlaying()) main.postDelayed(this, 5000);
        }
    };

    private final Player.Listener ascoltaPos = new Player.Listener() {
        @Override public void onIsPlayingChanged(boolean si) {
            // fermandosi si conta l'ultimo tratto e si azzera (la pausa non è ascolto); partendo si prende il punto di partenza
            if (!si) { contaAscolto(true); contaAscolto(false); } else contaAscolto(true);
            main.removeCallbacks(battitoPos);
            if (si) main.postDelayed(battitoPos, 5000); else salvaPosizione();
        }
        @Override public void onPositionDiscontinuity(@NonNull Player.PositionInfo prima, @NonNull Player.PositionInfo dopo, int motivo) {
            if (motivo == Player.DISCONTINUITY_REASON_SEEK || motivo == Player.DISCONTINUITY_REASON_SEEK_ADJUSTMENT) salvaPosizione();
        }
    };

    /** File sul telefono: indice dei tempi costruito leggendo il file, quindi posizione esatta anche negli mp3 a bitrate
     *  variabile senza intestazione Xing (con la stima a bitrate costante si sbagliava di minuti).
     *  In streaming resta la stima: l'indice obbligherebbe a scaricare tutto fino al punto di ripresa. */
    private static final class SceltaSorgente implements MediaSource.Factory {
        private final MediaSource.Factory rete, locale;

        SceltaSorgente(DataSource.Factory dati) {
            rete = new DefaultMediaSourceFactory(dati, new DefaultExtractorsFactory().setConstantBitrateSeekingEnabled(true));
            locale = new DefaultMediaSourceFactory(dati, new DefaultExtractorsFactory()
                    .setConstantBitrateSeekingEnabled(true)
                    .setMp3ExtractorFlags(Mp3Extractor.FLAG_ENABLE_INDEX_SEEKING));
        }

        @NonNull @Override
        public MediaSource.Factory setDrmSessionManagerProvider(@NonNull DrmSessionManagerProvider p) {
            rete.setDrmSessionManagerProvider(p); locale.setDrmSessionManagerProvider(p); return this;
        }

        @NonNull @Override
        public MediaSource.Factory setLoadErrorHandlingPolicy(@NonNull LoadErrorHandlingPolicy p) {
            rete.setLoadErrorHandlingPolicy(p); locale.setLoadErrorHandlingPolicy(p); return this;
        }

        @NonNull @Override
        public int[] getSupportedTypes() { return rete.getSupportedTypes(); }

        @NonNull @Override
        public MediaSource createMediaSource(@NonNull MediaItem m) {
            Uri u = m.localConfiguration != null ? m.localConfiguration.uri : null;
            String sc = u != null ? u.getScheme() : null;
            boolean sulTelefono = "file".equals(sc) || "content".equals(sc);
            return (sulTelefono ? locale : rete).createMediaSource(m);
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        DefaultMediaNotificationProvider avviso = new DefaultMediaNotificationProvider(this);
        avviso.setSmallIcon(R.drawable.ic_sintonia_notifica);
        setMediaNotificationProvider(avviso);
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setAllowCrossProtocolRedirects(true)
                .setUserAgent("Sintonia/0.1 (Android)")
                .setConnectTimeoutMs(15000)
                .setReadTimeoutMs(20000);
        DefaultDataSource.Factory base = new DefaultDataSource.Factory(this, http);
        final Context ctx = this;
        ResolvingDataSource.Factory dati = new ResolvingDataSource.Factory(base, spec -> {
            if (!perAbs(ctx, spec.uri)) return spec;
            String t = absToken(ctx);
            return t.isEmpty() ? spec : spec.withAdditionalHeaders(java.util.Collections.singletonMap("Authorization", "Bearer " + t));
        });
        // "Togli i silenzi" più prudente dei valori di Media3, che a volte tagliano le consonanti finali:
        // silenzio minimo 350 ms (era 100), il 40% del silenzio resta (era il 20%), soglia del silenzio più bassa
        androidx.media3.exoplayer.DefaultRenderersFactory rendering = new androidx.media3.exoplayer.DefaultRenderersFactory(this) {
            @Override
            protected androidx.media3.exoplayer.audio.AudioSink buildAudioSink(@NonNull Context c, boolean floatOut, boolean parametri) {
                return new androidx.media3.exoplayer.audio.DefaultAudioSink.Builder(c)
                        .setEnableFloatOutput(floatOut)
                        .setEnableAudioTrackPlaybackParams(parametri)
                        .setAudioProcessorChain(new androidx.media3.exoplayer.audio.DefaultAudioSink.DefaultAudioProcessorChain(
                                new androidx.media3.common.audio.AudioProcessor[0],
                                new androidx.media3.exoplayer.audio.SilenceSkippingAudioProcessor(350_000L, 0.4f, 2_000_000L, 20, (short) 512),
                                new androidx.media3.common.audio.SonicAudioProcessor()))
                        .build();
            }
        };
        player = new ExoPlayer.Builder(this, rendering)
                // molti mp3 dei podcast (megaphone, con pubblicità inserita) non hanno l'intestazione Xing/Info:
                // senza il salto a bitrate costante Media3 li considera non posizionabili e riparte sempre da 0
                .setMediaSourceFactory(new SceltaSorgente(dati))
                .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(C.USAGE_MEDIA)
                        .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH)
                        .build(), true)
                .setHandleAudioBecomingNoisy(true)
                .setSeekBackIncrementMs(getSharedPreferences("sintonia", 0).getInt("indietro", 15) * 1000L)
                .setSeekForwardIncrementMs(getSharedPreferences("sintonia", 0).getInt("avanti", 30) * 1000L)
                .setWakeMode(C.WAKE_MODE_NETWORK)
                .build();

        player.addListener(ascoltaRadio);
        player.addListener(ascoltaVoce);
        player.addListener(ascoltaPos);
        player.addListener(ascoltaMusica);
        player.addListener(ascoltaWidget);
        ascoltaCuffie();
        final ExoPlayer p = player;
        Player conSalti = new ForwardingPlayer(p) {
            // musica: brano precedente/successivo; radio: preferita; puntate: salti indietro/avanti
            @Override public void seekToPrevious() { MediaItem m = p.getCurrentMediaItem(); if (eRadio(m)) cambia(p, -1); else if (eMusica(m)) precedente(p); else p.seekBack(); }
            @Override public void seekToNext() { MediaItem m = p.getCurrentMediaItem(); if (eRadio(m)) cambia(p, 1); else if (eMusica(m)) p.seekToNext(); else p.seekForward(); }
            @Override public void seekToPreviousMediaItem() { MediaItem m = p.getCurrentMediaItem(); if (eRadio(m)) cambia(p, -1); else if (eMusica(m)) p.seekToPreviousMediaItem(); else p.seekBack(); }
            @Override public void seekToNextMediaItem() { MediaItem m = p.getCurrentMediaItem(); if (eRadio(m)) cambia(p, 1); else if (eMusica(m)) p.seekToNextMediaItem(); else p.seekForward(); }
            @Override public void play() { inDiretta(p); super.play(); }
            @Override public void setPlayWhenReady(boolean si) { if (si) inDiretta(p); super.setPlayWhenReady(si); }
            @Override public boolean isCommandAvailable(int c) {
                if (c == COMMAND_SEEK_TO_PREVIOUS || c == COMMAND_SEEK_TO_NEXT
                        || c == COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM || c == COMMAND_SEEK_TO_NEXT_MEDIA_ITEM) return true;
                return super.isCommandAvailable(c);
            }
            @NonNull @Override public Commands getAvailableCommands() {
                return super.getAvailableCommands().buildUpon()
                        .addAll(COMMAND_SEEK_TO_PREVIOUS, COMMAND_SEEK_TO_NEXT,
                                COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM, COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
                        .build();
            }
        };

        Intent apri = getPackageManager().getLaunchIntentForPackage(getPackageName());
        // libreria sfogliabile (Android Auto): AutoLibreria legge files/auto.json scritto dall'app
        MediaLibrarySession.Builder b = new MediaLibrarySession.Builder(this, conSalti, new LibreriaAuto());
        if (apri != null) {
            b.setSessionActivity(PendingIntent.getActivity(this, 0, apri,
                    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        }
        session = b.build();
    }

    @Override
    public MediaLibrarySession onGetSession(@NonNull MediaSession.ControllerInfo controllerInfo) {
        return (MediaLibrarySession) session;
    }

    /** Android Auto: albero della libreria e scelte fatte in auto (che arrivano solo con l'id). */
    private final class LibreriaAuto implements MediaLibrarySession.Callback {
        @NonNull @Override
        public ListenableFuture<LibraryResult<MediaItem>> onGetLibraryRoot(@NonNull MediaLibrarySession s, @NonNull MediaSession.ControllerInfo b, LibraryParams params) {
            return Futures.immediateFuture(LibraryResult.ofItem(AutoLibreria.radice(), params));
        }

        @NonNull @Override
        public ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> onGetChildren(@NonNull MediaLibrarySession s, @NonNull MediaSession.ControllerInfo b,
                @NonNull String parentId, int page, int pageSize, LibraryParams params) {
            List<MediaItem> l = AutoLibreria.figli(PlaybackService.this, parentId);
            int da = Math.max(0, page) * Math.max(1, pageSize), a = Math.min(l.size(), da + Math.max(1, pageSize));
            return Futures.immediateFuture(LibraryResult.ofItemList(da < l.size() ? ImmutableList.copyOf(l.subList(da, a)) : ImmutableList.of(), params));
        }

        @NonNull @Override
        public ListenableFuture<LibraryResult<MediaItem>> onGetItem(@NonNull MediaLibrarySession s, @NonNull MediaSession.ControllerInfo b, @NonNull String id) {
            MediaItem m = AutoLibreria.voce(PlaybackService.this, id);
            return Futures.immediateFuture(m != null ? LibraryResult.ofItem(m, null) : LibraryResult.ofError(LibraryResult.RESULT_ERROR_BAD_VALUE));
        }

        /** L'app stessa: i suoi elementi sono già completi e non si toccano (solo l'auto e le altre app mandano il solo id). */
        private boolean app(MediaSession.ControllerInfo c) { return getPackageName().equals(c.getPackageName()); }

        /** L'auto manda il solo id: qui si completa. */
        @NonNull @Override
        public ListenableFuture<List<MediaItem>> onAddMediaItems(@NonNull MediaSession s, @NonNull MediaSession.ControllerInfo c, @NonNull List<MediaItem> voci) {
            boolean daCompletare = false;
            for (MediaItem m : voci) if (m.localConfiguration == null) daCompletare = true;
            if (!daCompletare) return MediaLibrarySession.Callback.super.onAddMediaItems(s, c, voci); // elementi dell'app: già completi
            List<MediaItem> l = new ArrayList<>();
            for (MediaItem m : voci) {
                if (m.localConfiguration != null) { l.add(m); continue; }
                MediaItem x = AutoLibreria.voce(PlaybackService.this, m.mediaId);
                if (x != null && x.localConfiguration != null) l.add(x);
            }
            return Futures.immediateFuture(l);
        }

        @NonNull @Override
        public ListenableFuture<MediaSession.MediaItemsWithStartPosition> onSetMediaItems(@NonNull MediaSession s, @NonNull MediaSession.ControllerInfo c,
                @NonNull List<MediaItem> voci, int indice, long pos) {
            if (voci.size() == 1 && voci.get(0).localConfiguration == null) {
                String id = voci.get(0).mediaId;
                if (id.startsWith("libro:")) { // un libro: tutti i suoi file, dal punto in cui si era
                    Object[] f = AutoLibreria.fileLibro(PlaybackService.this, id.substring(6));
                    if (f != null) {
                        attributi(false);
                        @SuppressWarnings("unchecked") List<MediaItem> file = (List<MediaItem>) f[0];
                        return Futures.immediateFuture(new MediaSession.MediaItemsWithStartPosition(file, (int) f[1], (long) f[2]));
                    }
                }
                MediaItem x = AutoLibreria.voce(PlaybackService.this, id);
                if (x != null && x.localConfiguration != null) {
                    if (eRadio(x)) { radio = AutoLibreria.radioPreferite(PlaybackService.this); attributi(true); }
                    else attributi(false);
                    long da = id.startsWith("e") ? AutoLibreria.posizione(PlaybackService.this, id) : C.TIME_UNSET;
                    return Futures.immediateFuture(new MediaSession.MediaItemsWithStartPosition(ImmutableList.of(x), 0, da));
                }
            }
            return MediaLibrarySession.Callback.super.onSetMediaItems(s, c, voci, indice, pos);
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        salvaPosizione();
        if (player == null || !player.getPlayWhenReady() || player.getMediaItemCount() == 0) {
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {
        salvaPosizione();
        try { android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE); if (am != null && richiamoCuffie != null) am.unregisterAudioDeviceCallback(richiamoCuffie); } catch (Exception ignorata) { }
        main.removeCallbacksAndMessages(null);
        if (effetto != null) { effetto.release(); effetto = null; }
        if (session != null) {
            session.getPlayer().release();
            session.release();
            session = null;
            player = null;
        }
        super.onDestroy();
    }
}
