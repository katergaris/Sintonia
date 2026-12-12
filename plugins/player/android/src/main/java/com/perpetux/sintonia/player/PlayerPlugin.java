package com.perpetux.sintonia.player;

import android.app.Activity;
import android.content.ComponentName;
import android.content.ContentUris;
import android.database.Cursor;
import android.provider.Settings;
import android.util.Size;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.content.Intent;
import android.Manifest;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.content.ContentValues;
import android.net.Uri;
import android.provider.MediaStore;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.StatFs;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import androidx.annotation.OptIn;
import androidx.core.content.ContextCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import com.google.common.util.concurrent.ListenableFuture;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

/**
 * Ponte tra l'interfaccia web e la parte nativa: riproduzione (Media3), timer, download, salvataggio file.
 * Eventi: "stato" (posizione, durata, in riproduzione), "fine" (puntata finita), "download" (avanzamento).
 */
@OptIn(markerClass = UnstableApi.class)
@CapacitorPlugin(name = "SintoniaPlayer", permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifiche"),
        @Permission(strings = { Manifest.permission.READ_MEDIA_AUDIO }, alias = "musica"),
        @Permission(strings = { Manifest.permission.READ_EXTERNAL_STORAGE }, alias = "musicaVecchia")
})
public class PlayerPlugin extends Plugin {

    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaController ctl;
    private ListenableFuture<MediaController> futuro;
    private final List<Consumer<MediaController>> inAttesa = new ArrayList<>();
    private Runnable battito;
    private Runnable timer, finoA, fineScossa, sfuma;
    private static final long SFUMATURA = 10_000L; // il volume scende negli ultimi 10 s del timer (Voice)
    private int timerMinuti;          // durata scelta: scuotendo il telefono si riparte da qui
    private long timerScattato, ultimaScossa;
    private boolean scuoti;
    private android.hardware.SensorEventListener scossa;
    private static final long FINESTRA_SCOSSA = 5 * 60_000L; // dopo la pausa del timer, scuotendo si riprende

    private final ExecutorService poolCopertine = Executors.newFixedThreadPool(3);

    // ---------- tasto indietro di Android: lo gestisce l'interfaccia ----------

    private JSObject avvisoInAttesa;

    private static JSObject avvisoDa(Intent i) {
        if (i != null && i.getStringExtra("sintonia_scorciatoia") != null) {
            JSObject o = new JSObject();
            o.put("scorciatoia", i.getStringExtra("sintonia_scorciatoia"));
            i.removeExtra("sintonia_scorciatoia");
            return o;
        }
        if (i == null || i.getStringExtra("sintonia_pid") == null) return null;
        JSObject o = new JSObject();
        o.put("pid", i.getStringExtra("sintonia_pid"));
        o.put("guid", i.getStringExtra("sintonia_guid"));
        o.put("azione", i.getStringExtra("sintonia_azione"));
        i.removeExtra("sintonia_pid");
        return o;
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        JSObject a = avvisoDa(intent);
        if (a != null) notifyListeners("avviso", a, true);
    }

    /** Scorciatoie dalla pressione lunga sull'icona: [{id: riprendi|coda|radio, corto, lungo}] (dinamiche: niente manifest). */
    @PluginMethod
    public void scorciatoie(PluginCall call) {
        try {
            com.getcapacitor.JSArray voci = call.getArray("voci", new com.getcapacitor.JSArray());
            List<androidx.core.content.pm.ShortcutInfoCompat> l = new ArrayList<>();
            Context c = getContext();
            for (int k = 0; k < voci.length() && k < 4; k++) {
                org.json.JSONObject v = voci.getJSONObject(k);
                String id = v.getString("id");
                Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
                if (i == null) continue;
                i.setAction(Intent.ACTION_VIEW);
                i.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
                i.putExtra("sintonia_scorciatoia", id);
                int icona = "coda".equals(id) ? R.drawable.ic_scorc_coda : "radio".equals(id) ? R.drawable.ic_scorc_radio : R.drawable.ic_scorc_play;
                l.add(new androidx.core.content.pm.ShortcutInfoCompat.Builder(c, id)
                        .setShortLabel(v.optString("corto", id))
                        .setLongLabel(v.optString("lungo", v.optString("corto", id)))
                        .setIcon(androidx.core.graphics.drawable.IconCompat.createWithResource(c, icona))
                        .setIntent(i).setRank(k).build());
            }
            androidx.core.content.pm.ShortcutManagerCompat.setDynamicShortcuts(c, l);
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void leggiAvviso(PluginCall call) {
        JSObject r = new JSObject();
        if (avvisoInAttesa != null) { r.put("avviso", avvisoInAttesa); avvisoInAttesa = null; }
        call.resolve(r);
    }

    @PluginMethod
    public void permessoNotifiche(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifiche") == PermissionState.GRANTED) {
            JSObject o = new JSObject(); o.put("concesso", true); call.resolve(o); return;
        }
        requestPermissionForAlias("notifiche", call, "permessoFatto");
    }

    @PermissionCallback
    private void permessoFatto(PluginCall call) {
        JSObject o = new JSObject();
        o.put("concesso", getPermissionState("notifiche") == PermissionState.GRANTED);
        call.resolve(o);
    }

    /** Elenco dei podcast con il campanello + frequenza del controllo: salvato su file per il controllo in background. */
    @PluginMethod
    public void impostaAvvisi(PluginCall call) {
        try {
            File f = new File(getContext().getFilesDir(), "avvisi.json");
            ControlloWorker.scriviFile(f, call.getData().toString());
            org.json.JSONArray pod = call.getData().optJSONArray("podcast");
            WorkManager wm = WorkManager.getInstance(getContext());
            if (pod == null || pod.length() == 0) {
                wm.cancelUniqueWork("sintonia-controllo");
            } else {
                // Android non scende sotto i 15 minuti per un lavoro periodico
                int minuti = Math.max(15, call.getInt("minuti", 60 * Math.max(1, call.getInt("ore", 1))));
                PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(ControlloWorker.class, minuti, TimeUnit.MINUTES)
                        .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                        .build();
                wm.enqueueUniquePeriodicWork("sintonia-controllo", ExistingPeriodicWorkPolicy.UPDATE, req);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    // ---------- tema e lingua ----------

    /** Il telefono è in tema scuro? */
    @PluginMethod
    public void temaSistema(PluginCall call) {
        JSObject o = new JSObject();
        o.put("scuro", (getActivity().getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES);
        call.resolve(o);
    }

    /** Icone chiare o scure nelle barre di stato e di navigazione, e fondo dietro la pagina. */
    @PluginMethod
    public void barre(PluginCall call) {
        boolean scuro = call.getBoolean("scuro", false);
        getActivity().runOnUiThread(() -> {
            android.view.Window w = getActivity().getWindow();
            androidx.core.view.WindowInsetsControllerCompat c = androidx.core.view.WindowCompat.getInsetsController(w, w.getDecorView());
            c.setAppearanceLightStatusBars(!scuro);
            c.setAppearanceLightNavigationBars(!scuro);
            int fondo = scuro ? 0xFF171512 : 0xFFF4EFE6;
            w.getDecorView().setBackgroundColor(fondo);
            getBridge().getWebView().setBackgroundColor(fondo);
            call.resolve();
        });
    }

    /** Testi delle notifiche nella lingua dell'app. */
    @PluginMethod
    public void testi(PluginCall call) {
        android.content.SharedPreferences.Editor e = getContext().getSharedPreferences("sintonia-testi", 0).edit();
        for (String k : new String[]{"canale", "descrizione", "nuova", "ascolta", "download"})
            if (call.getString(k) != null) e.putString(k, call.getString(k));
        e.apply();
        call.resolve();
    }

    /** Controllo immediato (per provare le notifiche). */
    @PluginMethod
    public void controllaOra(PluginCall call) {
        WorkManager.getInstance(getContext()).enqueue(new OneTimeWorkRequest.Builder(ControlloWorker.class).build());
        call.resolve();
    }

    @Override
    public void load() {
        consensoDrive = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::consensoDriveFinito);
        accessoVecchio = getActivity().registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), this::accessoVecchioFinito);
        consensoScrittura = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::scritturaConcessa);
        sceltaCartella = getActivity().registerForActivityResult(new ActivityResultContracts.OpenDocumentTree(), this::cartellaScelta);
        sceltaFileLibro = getActivity().registerForActivityResult(new ActivityResultContracts.OpenDocument(), this::fileLibroScelto);
        sceltaImmagine = getActivity().registerForActivityResult(new ActivityResultContracts.GetContent(), this::immagineScelta);
        avvisoInAttesa = avvisoDa(getActivity().getIntent());
        ScaricaWorker.ascolto = o -> notifyListeners("download", o);
        getActivity().runOnUiThread(() -> getActivity().getOnBackPressedDispatcher().addCallback(getActivity(),
                new OnBackPressedCallback(true) {
                    @Override public void handleOnBackPressed() { notifyListeners("indietro", new JSObject()); }
                }));
    }

    /** Manda l'app in secondo piano (la riproduzione continua). */
    @PluginMethod
    public void esci(PluginCall call) {
        getActivity().runOnUiThread(() -> getActivity().moveTaskToBack(true));
        call.resolve();
    }

    /** Wi-Fi (o rete non a consumo) per i download automatici. */
    @PluginMethod
    public void rete(PluginCall call) {
        JSObject o = new JSObject();
        try {
            ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            Network n = cm.getActiveNetwork();
            NetworkCapabilities c = n != null ? cm.getNetworkCapabilities(n) : null;
            boolean wifi = c != null && (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET));
            o.put("connesso", c != null);
            o.put("wifi", wifi || (c != null && !cm.isActiveNetworkMetered()));
        } catch (Exception e) {
            o.put("connesso", true);
            o.put("wifi", true);
        }
        call.resolve(o);
    }

    // ---------- collegamento al servizio ----------

    private void conCtl(Consumer<MediaController> f) {
        main.post(() -> {
            if (ctl != null) { f.accept(ctl); return; }
            inAttesa.add(f);
            if (futuro != null) return;
            SessionToken t = new SessionToken(getContext(), new ComponentName(getContext(), PlaybackService.class));
            futuro = new MediaController.Builder(getContext(), t).buildAsync();
            futuro.addListener(() -> {
                try {
                    ctl = futuro.get();
                    ctl.addListener(ascolta);
                    for (Consumer<MediaController> g : inAttesa) g.accept(ctl);
                } catch (Exception e) {
                    futuro = null;
                } finally {
                    inAttesa.clear();
                }
            }, ContextCompat.getMainExecutor(getContext()));
        });
    }

    private final Player.Listener ascolta = new Player.Listener() {
        @Override public void onIsPlayingChanged(boolean isPlaying) {
            invia();
            if (isPlaying) avviaBattito(); else fermaBattito();
        }
        @Override public void onPlayWhenReadyChanged(boolean vuole, int motivo) { invia(); }
        @Override public void onMediaItemTransition(MediaItem m, int motivo) { invia(); }
        @Override public void onPlaybackStateChanged(int state) {
            invia();
            if (state == Player.STATE_ENDED && ctl != null && !PlaybackService.eRadio(ctl.getCurrentMediaItem())) {
                JSObject o = new JSObject();
                MediaItem m = ctl.getCurrentMediaItem();
                o.put("id", m != null ? m.mediaId : null);
                notifyListeners("fine", o);
            }
        }
        @Override public void onPlayerError(PlaybackException error) {
            JSObject o = new JSObject();
            o.put("errore", error.getErrorCodeName());
            o.put("riprova", PlaybackService.riprovo);
            notifyListeners("errore", o);
        }
    };

    private void avviaBattito() {
        fermaBattito();
        battito = new Runnable() {
            @Override public void run() { invia(); main.postDelayed(this, 1000); }
        };
        main.postDelayed(battito, 1000);
    }

    private void fermaBattito() {
        if (battito != null) main.removeCallbacks(battito);
        battito = null;
    }

    private JSObject stato() {
        JSObject o = new JSObject();
        if (ctl == null) { o.put("pronto", false); return o; }
        MediaItem m = ctl.getCurrentMediaItem();
        long d = ctl.getDuration();
        o.put("pronto", true);
        o.put("id", m != null ? m.mediaId : null);
        o.put("pos", ctl.getCurrentPosition() / 1000.0);
        o.put("dur", d > 0 ? d / 1000.0 : 0);
        o.put("playing", ctl.isPlaying());
        o.put("vuole", ctl.getPlayWhenReady());
        o.put("brano", PlaybackService.brano);
        // anche l'attesa tra un tentativo e l'altro della radio è un caricamento
        o.put("caricamento", ctl.getPlaybackState() == Player.STATE_BUFFERING || PlaybackService.riprovo && PlaybackService.eRadio(m));
        o.put("vel", ctl.getPlaybackParameters().speed);
        o.put("finito", ctl.getPlaybackState() == Player.STATE_ENDED);
        // dopo un errore (rete caduta) il lettore resta inattivo con playWhenReady ancora acceso: non sta suonando
        o.put("inattivo", ctl.getPlaybackState() == Player.STATE_IDLE);
        if (PlaybackService.eMusica(m)) {
            o.put("indice", ctl.getCurrentMediaItemIndex());
            o.put("casuale", ctl.getShuffleModeEnabled());
            int r = ctl.getRepeatMode();
            o.put("ripeti", r == Player.REPEAT_MODE_ONE ? "uno" : r == Player.REPEAT_MODE_ALL ? "tutti" : "no");
        }
        return o;
    }

    private void invia() { notifyListeners("stato", stato()); }

    // ---------- riproduzione ----------

    @PluginMethod
    public void carica(PluginCall call) {
        String url = call.getString("url");
        if (url == null) { call.reject("url mancante"); return; }
        if (call.getBoolean("radio", false)) { caricaRadio(call); return; }
        Uri uri = url.startsWith("/") ? Uri.fromFile(new File(url)) : Uri.parse(url);
        MediaMetadata.Builder md = new MediaMetadata.Builder()
                .setTitle(call.getString("titolo", ""))
                .setArtist(call.getString("autore", ""));
        String img = call.getString("img");
        if (img != null && !img.isEmpty()) md.setArtworkUri(Uri.parse(img));
        MediaItem item = new MediaItem.Builder()
                .setMediaId(call.getString("id", url))
                .setUri(uri)
                .setMediaMetadata(md.build())
                .build();
        double pos = call.getDouble("pos", 0.0);
        float vel = call.getFloat("vel", 1f);
        boolean play = call.getBoolean("play", true);
        conCtl(c -> {
            PlaybackService.attributi(false);
            c.setShuffleModeEnabled(false);
            c.setRepeatMode(Player.REPEAT_MODE_OFF);
            c.setMediaItem(item, (long) (pos * 1000));
            c.setPlaybackSpeed(vel);
            c.prepare();
            if (play) c.play();
            call.resolve();
        });
    }

    /** Radio in diretta; "elenco" = preferite raggiungibili con avanti e indietro (cuffie, notifica). */
    private void caricaRadio(PluginCall call) {
        List<MediaItem> elenco = new ArrayList<>();
        JSArray l = call.getArray("elenco", new JSArray());
        for (int i = 0; i < l.length(); i++) {
            org.json.JSONObject o = l.optJSONObject(i);
            if (o != null) elenco.add(PlaybackService.voceRadio(o.optString("id"), o.optString("url"), o.optString("titolo"), o.optString("img"), o.optBoolean("hls")));
        }
        MediaItem item = PlaybackService.voceRadio(call.getString("id", ""), call.getString("url", ""), call.getString("titolo", ""),
                call.getString("img", ""), call.getBoolean("hls", false));
        conCtl(c -> {
            PlaybackService.radio = elenco;
            PlaybackService.brano = "";
            PlaybackService.attributi(true);
            c.setShuffleModeEnabled(false);
            c.setRepeatMode(Player.REPEAT_MODE_OFF);
            c.setMediaItem(item);
            c.setPlaybackSpeed(1f);
            c.prepare();
            c.play();
            call.resolve();
        });
    }

    // ---------- statistiche d'ascolto contate dal servizio ----------

    /** Voci "giorno|id" -> [ms audio, ms veri], tolte dal telefono una volta lette (l'app le somma nei suoi dati). */
    @PluginMethod
    public void statistiche(PluginCall call) {
        JSArray l = new JSArray();
        for (java.util.Map.Entry<String, ?> en : PlaybackService.prendiStat(getContext()).entrySet()) {
            String[] k = en.getKey().split("\\|", 2), v = String.valueOf(en.getValue()).split(",");
            if (k.length < 2 || v.length < 2) continue;
            try {
                JSObject o = new JSObject();
                o.put("giorno", k[0]); o.put("id", k[1]);
                o.put("audio", Long.parseLong(v[0]) / 1000.0); o.put("vero", Long.parseLong(v[1]) / 1000.0);
                l.put(o);
            } catch (NumberFormatException ignorata) { }
        }
        JSObject r = new JSObject();
        r.put("lista", l);
        call.resolve(r);
    }

    // ---------- posizioni salvate dal servizio ----------

    @PluginMethod
    public void posizioni(PluginCall call) {
        JSArray l = new JSArray();
        for (java.util.Map.Entry<String, ?> en : getContext().getSharedPreferences(PlaybackService.POSIZIONI, 0).getAll().entrySet()) {
            String[] v = String.valueOf(en.getValue()).split("\\|");
            if (v.length < 2) continue;
            try {
                JSObject o = new JSObject();
                o.put("id", en.getKey());
                o.put("pos", Long.parseLong(v[0]) / 1000.0);
                o.put("t", Long.parseLong(v[1]));
                o.put("dur", v.length > 2 ? Long.parseLong(v[2]) / 1000.0 : 0);
                if (v.length > 3) o.put("i", Integer.parseInt(v[3])); // audiolibri: indice del file
                l.put(o);
            } catch (NumberFormatException ignorata) { /* voce rovinata: si salta */ }
        }
        JSObject r = new JSObject();
        r.put("lista", l);
        call.resolve(r);
    }

    /** "fatti" = id -> ora della voce letta: si toglie solo se nel frattempo il servizio non l'ha riscritta. */
    @PluginMethod
    public void posizioniLette(PluginCall call) {
        JSObject fatti = call.getObject("fatti", new JSObject());
        android.content.SharedPreferences sp = getContext().getSharedPreferences(PlaybackService.POSIZIONI, 0);
        android.content.SharedPreferences.Editor ed = sp.edit();
        java.util.Iterator<String> it = fatti.keys();
        while (it.hasNext()) {
            String id = it.next();
            String v = sp.getString(id, null);
            if (v == null) continue;
            String[] p = v.split("\\|");
            try { if (p.length > 1 && Long.parseLong(p[1]) <= fatti.optLong(id, 0)) ed.remove(id); }
            catch (NumberFormatException e) { ed.remove(id); }
        }
        ed.apply();
        call.resolve();
    }

    @PluginMethod public void play(PluginCall call) { conCtl(c -> { c.play(); call.resolve(); }); }
    @PluginMethod public void pausa(PluginCall call) { conCtl(c -> { c.pause(); call.resolve(); }); }

    @PluginMethod
    public void vai(PluginCall call) {
        double pos = call.getDouble("pos", 0.0);
        conCtl(c -> { c.seekTo((long) (pos * 1000)); invia(); call.resolve(); });
    }

    @PluginMethod
    public void salta(PluginCall call) {
        double sec = call.getDouble("sec", 0.0);
        conCtl(c -> {
            long p = Math.max(0, c.getCurrentPosition() + (long) (sec * 1000));
            long d = c.getDuration();
            if (d > 0) p = Math.min(p, d - 500);
            c.seekTo(p);
            invia();
            call.resolve();
        });
    }

    @PluginMethod
    public void velocita(PluginCall call) {
        float v = call.getFloat("vel", 1f);
        conCtl(c -> { c.setPlaybackSpeed(v); call.resolve(); });
    }

    /** Salti indietro/avanti usati da notifica, cuffie e Bluetooth. */
    @PluginMethod
    public void salti(PluginCall call) {
        int ind = call.getInt("indietro", 15);
        int av = call.getInt("avanti", 30);
        // letti dal servizio quando crea il player (valgono dal prossimo avvio della riproduzione)
        getContext().getSharedPreferences("sintonia", 0).edit().putInt("indietro", ind).putInt("avanti", av).apply();
        call.resolve();
    }

    @PluginMethod
    public void silenzi(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        conCtl(c -> {
            if (PlaybackService.player != null) PlaybackService.player.setSkipSilenceEnabled(on);
            call.resolve();
        });
    }

    /** Voce più forte: alza il volume percepito (LoudnessEnhancer di Android). */
    @PluginMethod
    public void voce(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        conCtl(c -> { PlaybackService.voceForte(on); call.resolve(); });
    }

    /** Capitoli scritti nel file audio (ID3 CHAP), disponibili dopo il caricamento. */
    @PluginMethod
    public void leggiCapitoli(PluginCall call) {
        String id = call.getString("id", "");
        conCtl(c -> {
            JSObject o = new JSObject();
            MediaItem m = c.getCurrentMediaItem();
            o.put("capitoli", m != null && m.mediaId.equals(id) ? PlaybackService.capitoli() : new JSArray());
            call.resolve(o);
        });
    }

    // ---------- musica sul telefono ----------

    private String aliasMusica() { return Build.VERSION.SDK_INT >= 33 ? "musica" : "musicaVecchia"; }

    /** Permesso di leggere la musica; chiedi=false lo controlla soltanto. */
    @PluginMethod
    public void musicaPermesso(PluginCall call) {
        if (getPermissionState(aliasMusica()) == PermissionState.GRANTED || !call.getBoolean("chiedi", true)) {
            permessoMusicaFatto(call);
            return;
        }
        requestPermissionForAlias(aliasMusica(), call, "permessoMusicaFatto");
    }

    @PermissionCallback
    private void permessoMusicaFatto(PluginCall call) {
        JSObject o = new JSObject();
        o.put("concesso", getPermissionState(aliasMusica()) == PermissionState.GRANTED);
        call.resolve(o);
    }

    @PluginMethod
    public void apriImpostazioniApp(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    // ---------- download ad app chiusa: HyperOS/MIUI chiudono tutto togliendo l'app dai recenti ----------

    static boolean eXiaomi() {
        String m = (Build.MANUFACTURER + " " + Build.BRAND).toLowerCase(java.util.Locale.ROOT);
        return m.contains("xiaomi") || m.contains("redmi") || m.contains("poco");
    }

    /** Telefono Xiaomi? Batteria già senza ottimizzazione per Sintonia? */
    @PluginMethod
    public void sfondo(PluginCall call) {
        JSObject o = new JSObject();
        o.put("xiaomi", eXiaomi());
        boolean libera = true;
        if (Build.VERSION.SDK_INT >= 23) {
            android.os.PowerManager pm = (android.os.PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            libera = pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        }
        o.put("batteriaLibera", libera);
        call.resolve(o);
    }

    private boolean prova(Intent i) {
        try {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            return true;
        } catch (Exception e) { return false; }
    }

    /** tipo: "autoavvio" (solo Xiaomi) o "batteria"; se la schermata non esiste si aprono le informazioni dell'app. */
    @PluginMethod
    public void apriSfondo(PluginCall call) {
        String tipo = call.getString("tipo", "batteria"), pkg = getContext().getPackageName();
        boolean fatto = false;
        if ("autoavvio".equals(tipo)) {
            fatto = prova(new Intent().setComponent(new android.content.ComponentName("com.miui.securitycenter",
                    "com.miui.permcenter.autostart.AutoStartManagementActivity")));
        } else if (eXiaomi()) {
            Intent i = new Intent().setComponent(new android.content.ComponentName("com.miui.powerkeeper",
                    "com.miui.powerkeeper.ui.HiddenAppsConfigActivity"));
            i.putExtra("package_name", pkg);
            i.putExtra("package_label", getContext().getApplicationInfo().loadLabel(getContext().getPackageManager()));
            fatto = prova(i);
        } else if (Build.VERSION.SDK_INT >= 23) {
            fatto = prova(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
        }
        if (!fatto) prova(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", pkg, null)));
        JSObject o = new JSObject();
        o.put("diretta", fatto);
        call.resolve(o);
    }

    /** Brani del telefono (MediaStore, solo quelli segnati come musica). */
    @PluginMethod
    public void musicaBrani(PluginCall call) {
        if (getPermissionState(aliasMusica()) != PermissionState.GRANTED) { call.reject("permesso"); return; }
        poolCopertine.submit(() -> {
            boolean nuovo = Build.VERSION.SDK_INT >= 29, generi = Build.VERSION.SDK_INT >= 30;
            String[] col = {
                    MediaStore.Audio.Media._ID, MediaStore.Audio.Media.TITLE, MediaStore.Audio.Media.ARTIST,
                    MediaStore.Audio.Media.ALBUM, MediaStore.Audio.Media.ALBUM_ID, MediaStore.Audio.Media.DURATION,
                    MediaStore.Audio.Media.TRACK, MediaStore.Audio.Media.YEAR,
                    nuovo ? MediaStore.Audio.Media.RELATIVE_PATH : MediaStore.Audio.Media.DATA,
                    MediaStore.Audio.Media.DATE_ADDED,
                    generi ? MediaStore.Audio.Media.GENRE : MediaStore.Audio.Media.TITLE };
            JSArray l = new JSArray();
            try (Cursor c = getContext().getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, col,
                    MediaStore.Audio.Media.IS_MUSIC + " != 0", null, null)) {
                while (c != null && c.moveToNext()) {
                    JSObject o = new JSObject();
                    o.put("id", c.getLong(0));
                    o.put("titolo", c.getString(1));
                    o.put("artista", c.getString(2));
                    o.put("album", c.getString(3));
                    o.put("albumId", c.getLong(4));
                    o.put("dur", c.getLong(5) / 1000.0);
                    o.put("traccia", c.getInt(6));
                    o.put("anno", c.getInt(7));
                    String p = c.getString(8);
                    if (p == null) p = "";
                    if (!nuovo) { // percorso completo del file: si tiene la cartella
                        int k = p.lastIndexOf('/');
                        p = k > 0 ? p.substring(0, k) : "";
                    }
                    o.put("cartella", p);
                    o.put("aggiunto", c.getLong(9));
                    if (generi) { String g = c.getString(10); o.put("genere", g != null ? g : ""); }
                    l.put(o);
                }
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
                return;
            }
            JSObject r = new JSObject();
            r.put("brani", l);
            call.resolve(r);
        });
    }

    /** Copertine degli album, salvate come miniature in files/album/<id>.jpg ("" se l'album non ne ha). */
    @PluginMethod
    public void musicaCopertine(PluginCall call) {
        JSArray ids = call.getArray("ids", new JSArray());
        JSArray brani = call.getArray("brani", new JSArray()); // un brano per album, se l'album non ha la sua miniatura
        // perBrano: brani senza un album vero (Android usa il nome della cartella): immagine del singolo file, chiave "b<id>"
        boolean perBrano = call.getBoolean("perBrano", false);
        poolCopertine.submit(() -> {
            JSObject r = new JSObject();
            File dir = new File(getContext().getFilesDir(), "album");
            if (!dir.exists()) dir.mkdirs();
            for (int i = 0; i < ids.length(); i++) {
                long id = perBrano ? -1 : ids.optLong(i, -1);
                if (id < 0 && !perBrano) continue;
                String k = perBrano ? "b" + brani.optLong(i, -1) : String.valueOf(id);
                File f = new File(dir, k + ".jpg");
                if (f.exists()) { r.put(k, f.getAbsolutePath()); continue; }
                try {
                    Bitmap b = null;
                    if (!perBrano) try {
                        if (Build.VERSION.SDK_INT >= 29) {
                            b = getContext().getContentResolver().loadThumbnail(
                                    ContentUris.withAppendedId(MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI, id), new Size(360, 360), null);
                        } else {
                            try (InputStream in = getContext().getContentResolver().openInputStream(
                                    ContentUris.withAppendedId(Uri.parse("content://media/external/audio/albumart"), id))) {
                                b = BitmapFactory.decodeStream(in);
                            }
                        }
                    } catch (Exception e) { b = null; }
                    long mid = brani.optLong(i, -1);
                    if (b == null && mid >= 0) { // immagine scritta nel file del brano
                        Uri bu = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, mid);
                        try { if (Build.VERSION.SDK_INT >= 29) b = getContext().getContentResolver().loadThumbnail(bu, new Size(360, 360), null); } catch (Exception e) { b = null; }
                        if (b == null) {
                            android.media.MediaMetadataRetriever mr = new android.media.MediaMetadataRetriever();
                            try {
                                mr.setDataSource(getContext(), bu);
                                byte[] pic = mr.getEmbeddedPicture();
                                if (pic != null) b = BitmapFactory.decodeByteArray(pic, 0, pic.length);
                            } catch (Exception e) { b = null; } finally { try { mr.release(); } catch (Exception e) { } }
                        }
                    }
                    if (b == null) throw new Exception("vuota");
                    int l = Math.min(b.getWidth(), b.getHeight());
                    Bitmap q = Bitmap.createBitmap(b, (b.getWidth() - l) / 2, (b.getHeight() - l) / 2, l, l);
                    if (l > 360) q = Bitmap.createScaledBitmap(q, 360, 360, true);
                    File tmp = new File(f.getPath() + ".tmp");
                    try (OutputStream out = new FileOutputStream(tmp)) { q.compress(Bitmap.CompressFormat.JPEG, 86, out); }
                    if (!tmp.renameTo(f)) throw new Exception("salvataggio");
                    r.put(k, f.getAbsolutePath());
                } catch (Exception e) {
                    r.put(k, "");
                }
            }
            JSObject o = new JSObject();
            o.put("cop", r);
            call.resolve(o);
        });
    }

    // ---------- audiolibri sul telefono (modello Voice) ----------

    private ActivityResultLauncher<Uri> sceltaCartella;
    private PluginCall chiamataCartella;

    /** Scelta di una cartella con la selezione di Android: il permesso di lettura resta anche dopo il riavvio. */
    @PluginMethod
    public void libriCartella(PluginCall call) {
        chiamataCartella = call;
        try { sceltaCartella.launch(null); } catch (Exception e) { chiamataCartella = null; call.reject("non disponibile"); }
    }

    private void cartellaScelta(Uri u) {
        PluginCall call = chiamataCartella; chiamataCartella = null;
        if (call == null) return;
        if (u == null) { call.reject("annullato"); return; }
        try {
            getContext().getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception e) { call.reject("permesso"); return; }
        JSObject o = new JSObject();
        o.put("uri", u.toString());
        o.put("nome", Libri.nomeCartella(u));
        call.resolve(o);
    }

    private ActivityResultLauncher<String[]> sceltaFileLibro;
    private PluginCall chiamataFileLibro;

    /** Un solo file come libro (es. un .m4b), con permesso di lettura persistente. */
    @PluginMethod
    public void libriFile(PluginCall call) {
        chiamataFileLibro = call;
        try { sceltaFileLibro.launch(new String[]{ "audio/*", "video/mp4", "application/octet-stream" }); }
        catch (Exception e) { chiamataFileLibro = null; call.reject("non disponibile"); }
    }

    private void fileLibroScelto(Uri u) {
        PluginCall call = chiamataFileLibro; chiamataFileLibro = null;
        if (call == null) return;
        if (u == null) { call.reject("annullato"); return; }
        try { getContext().getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); }
        catch (Exception e) { call.reject("permesso"); return; }
        String nome = "";
        try (android.database.Cursor c = getContext().getContentResolver().query(u, new String[]{ android.provider.OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) nome = c.getString(0);
        } catch (Exception ignorata) { }
        JSObject o = new JSObject();
        o.put("uri", u.toString());
        o.put("nome", nome == null || nome.isEmpty() ? "audio" : nome);
        call.resolve(o);
    }

    private ActivityResultLauncher<String> sceltaImmagine;
    private PluginCall chiamataImmagine;

    /** Copertina scelta dal telefono, copiata subito nei file dell'app (files/libri/<nome>). */
    @PluginMethod
    public void libriImmagine(PluginCall call) {
        chiamataImmagine = call;
        try { sceltaImmagine.launch("image/*"); } catch (Exception e) { chiamataImmagine = null; call.reject("non disponibile"); }
    }

    private void immagineScelta(Uri u) {
        PluginCall call = chiamataImmagine; chiamataImmagine = null;
        if (call == null) return;
        if (u == null) { call.reject("annullato"); return; }
        String nome = call.getString("nome", "copertina.jpg");
        poolCopertine.submit(() -> {
            File dest = new File(new File(getContext().getFilesDir(), "libri"), nome);
            if (dest.exists()) dest.delete();
            String p = Libri.copertina(getContext(), u, dest);
            if (p.isEmpty()) { call.reject("immagine"); return; }
            JSObject o = new JSObject();
            o.put("cop", p);
            call.resolve(o);
        });
    }

    /** Cartelle con il permesso ancora valido (dopo un ripristino da backup il permesso si perde). */
    @PluginMethod
    public void libriPermessi(PluginCall call) {
        JSArray l = new JSArray();
        for (android.content.UriPermission p : getContext().getContentResolver().getPersistedUriPermissions())
            if (p.isReadPermission()) l.put(p.getUri().toString());
        JSObject o = new JSObject();
        o.put("uri", l);
        call.resolve(o);
    }

    @PluginMethod
    public void libriTogliCartella(PluginCall call) {
        try { getContext().getContentResolver().releasePersistableUriPermission(Uri.parse(call.getString("uri", "")), Intent.FLAG_GRANT_READ_URI_PERMISSION); }
        catch (Exception ignorata) { }
        call.resolve();
    }

    /** File audio e immagini sotto la cartella (fino a 8 livelli). */
    @PluginMethod
    public void libriScansiona(PluginCall call) {
        String uri = call.getString("uri", "");
        poolCopertine.submit(() -> {
            JSArray voci = new JSArray(), immagini = new JSArray();
            try {
                Libri.scansiona(getContext(), Uri.parse(uri), voci, immagini);
            } catch (SecurityException e) { call.reject("permesso"); return; }
            catch (Exception e) { call.reject(String.valueOf(e.getMessage())); return; }
            JSObject o = new JSObject();
            o.put("voci", voci);
            o.put("immagini", immagini);
            call.resolve(o);
        });
    }

    /** Dati dei file: voci = [{uri, cop: nome del file della copertina o ""}] → {dati: {uri: {dur, titolo, autore, album, traccia, anno, cop}}}. */
    @PluginMethod
    public void libriDati(PluginCall call) {
        JSArray voci = call.getArray("voci", new JSArray());
        poolCopertine.submit(() -> {
            File dir = new File(getContext().getFilesDir(), "libri");
            JSObject r = new JSObject();
            for (int i = 0; i < voci.length(); i++) {
                org.json.JSONObject v = voci.optJSONObject(i);
                if (v == null) continue;
                String u = v.optString("uri", ""), cop = v.optString("cop", ""), nome = v.optString("nome", "");
                JSObject d = Libri.dati(getContext(), Uri.parse(u), cop.isEmpty() ? null : new File(dir, cop));
                if (!nome.isEmpty()) d.put("cap", CapitoliFile.leggi(getContext(), Uri.parse(u), nome)); // capitoli dentro il file
                r.put(u, d);
            }
            JSObject o = new JSObject();
            o.put("dati", r);
            call.resolve(o);
        });
    }

    /** Immagine della cartella copiata nei file dell'app (files/libri/<nome>). */
    @PluginMethod
    public void libriCopertina(PluginCall call) {
        String uri = call.getString("uri", ""), nome = call.getString("nome", "");
        poolCopertine.submit(() -> {
            JSObject o = new JSObject();
            o.put("cop", nome.isEmpty() ? "" : Libri.copertina(getContext(), Uri.parse(uri), new File(new File(getContext().getFilesDir(), "libri"), nome)));
            call.resolve(o);
        });
    }

    /** Per le prove: si sfoglia la libreria come fa Android Auto (MediaBrowser sulla stessa sessione). */
    @PluginMethod
    public void autoSfoglia(PluginCall call) {
        String id = call.getString("id", "radice");
        androidx.media3.session.MediaBrowser.Builder bb = new androidx.media3.session.MediaBrowser.Builder(getContext(),
                new SessionToken(getContext(), new android.content.ComponentName(getContext(), PlaybackService.class)));
        bb.setApplicationLooper(Looper.getMainLooper()); // poi si usa dal thread principale
        ListenableFuture<androidx.media3.session.MediaBrowser> f = bb.buildAsync();
        f.addListener(() -> {
            try {
                androidx.media3.session.MediaBrowser b = f.get();
                ListenableFuture<androidx.media3.session.LibraryResult<com.google.common.collect.ImmutableList<MediaItem>>> r = b.getChildren(id, 0, 200, null);
                r.addListener(() -> {
                    try {
                        JSArray l = new JSArray();
                        for (MediaItem m : r.get().value) {
                            JSObject o = new JSObject();
                            o.put("id", m.mediaId); o.put("t", String.valueOf(m.mediaMetadata.title));
                            o.put("sfogliabile", Boolean.TRUE.equals(m.mediaMetadata.isBrowsable)); o.put("suonabile", Boolean.TRUE.equals(m.mediaMetadata.isPlayable));
                            l.put(o);
                        }
                        JSObject o = new JSObject(); o.put("voci", l); call.resolve(o);
                    } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
                    b.release();
                }, ContextCompat.getMainExecutor(getContext()));
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        }, ContextCompat.getMainExecutor(getContext()));
    }

    /** Per le prove: si fa partire un elemento con il solo id, come quando lo si sceglie in auto. */
    @PluginMethod
    public void autoSuona(PluginCall call) {
        String id = call.getString("id", "");
        ListenableFuture<androidx.media3.session.MediaBrowser> f = new androidx.media3.session.MediaBrowser.Builder(getContext(),
                new SessionToken(getContext(), new android.content.ComponentName(getContext(), PlaybackService.class))).setApplicationLooper(Looper.getMainLooper()).buildAsync();
        f.addListener(() -> {
            try {
                androidx.media3.session.MediaBrowser b = f.get();
                b.setMediaItem(new MediaItem.Builder().setMediaId(id).build());
                b.prepare(); b.play();
                main.postDelayed(b::release, 3000);
                call.resolve();
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        }, ContextCompat.getMainExecutor(getContext()));
    }

    /** Libreria per Android Auto (files/auto.json); l'app la riscrive quando cambia. */
    @PluginMethod
    public void autoLibreria(PluginCall call) {
        try {
            ControlloWorker.scriviFile(new File(getContext().getFilesDir(), "auto.json"), call.getString("json", "{}"));
            main.post(() -> { // la sessione si usa dal thread principale
                if (PlaybackService.session instanceof androidx.media3.session.MediaLibraryService.MediaLibrarySession)
                    for (String k : new String[]{ "radice", "coda", "novita", "scaricate", "podcast", "radio", "libri" })
                        ((androidx.media3.session.MediaLibraryService.MediaLibrarySession) PlaybackService.session).notifyChildrenChanged(k, 0, null);
            });
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    /** Voce più chiara e volume uniforme (podcast e audiolibri); entrambi falsi = suono originale. */
    @PluginMethod
    public void elaborazione(PluginCall call) {
        boolean ch = call.getBoolean("chiara", false), un = call.getBoolean("uniforme", false);
        conCtl(c -> { PlaybackService.elaborazione(ch, un); call.resolve(); });
    }

    /** Audiobookshelf: server (host:porta) e token d'accesso del momento, per lo streaming e i download. Vuoti = scollegato. */
    @PluginMethod
    public void absToken(PluginCall call) {
        String url = call.getString("url", ""), host = "";
        try { if (!url.isEmpty()) { Uri u = Uri.parse(url); host = u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : ""); } } catch (Exception ignorata) { }
        getContext().getSharedPreferences(PlaybackService.ABS, 0).edit().putString("host", host).putString("token", call.getString("token", "")).apply();
        call.resolve();
    }

    /** Un libro = elenco di file (capitoli) uno dopo l'altro; id dei capitoli "<idLibro>:<indice>". */
    @PluginMethod
    public void caricaLibro(PluginCall call) {
        JSArray l = call.getArray("elenco", new JSArray());
        List<MediaItem> voci = new ArrayList<>();
        for (int i = 0; i < l.length(); i++) {
            org.json.JSONObject o = l.optJSONObject(i);
            if (o != null) voci.add(PlaybackService.voceLibro(o, call.getString("titolo", ""), call.getString("autore", ""), call.getString("img", "")));
        }
        if (voci.isEmpty()) { call.reject("elenco vuoto"); return; }
        int indice = Math.max(0, Math.min(call.getInt("indice", 0), voci.size() - 1));
        double pos = call.getDouble("pos", 0.0);
        boolean play = call.getBoolean("play", true);
        float vel = (float) (double) call.getDouble("vel", 1.0);
        conCtl(c -> {
            PlaybackService.attributi(false);
            c.setMediaItems(voci, indice, (long) (pos * 1000));
            c.setShuffleModeEnabled(false);
            c.setRepeatMode(Player.REPEAT_MODE_OFF);
            c.setPlaybackSpeed(vel);
            c.prepare();
            if (play) c.play();
            call.resolve();
        });
    }

    /** Capitolo (file) "indice" del libro caricato, dalla posizione "pos". */
    @PluginMethod
    public void libroVai(PluginCall call) {
        int indice = call.getInt("indice", 0);
        double pos = call.getDouble("pos", 0.0);
        conCtl(c -> {
            if (indice >= 0 && indice < c.getMediaItemCount()) c.seekTo(indice, (long) (pos * 1000));
            call.resolve();
        });
    }

    // ---------- scrittura dei dati corretti nei file (su richiesta) ----------
    // Android 11+: MediaStore.createWriteRequest mostra la conferma di sistema per i file di altre app.
    // Il file si copia in cache, si modifica con jaudiotagger e si riscrive con il ContentResolver.

    private ActivityResultLauncher<IntentSenderRequest> consensoScrittura;
    private PluginCall chiamataScrittura;

    @PluginMethod
    public void musicaScriviTag(PluginCall call) {
        if (Build.VERSION.SDK_INT < 30) { call.reject("versione", "versione"); return; }
        JSArray voci = call.getArray("voci", new JSArray());
        List<Uri> uris = new ArrayList<>();
        for (int i = 0; i < voci.length(); i++) {
            org.json.JSONObject o = voci.optJSONObject(i);
            if (o != null) uris.add(ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, o.optLong("id")));
        }
        if (uris.isEmpty()) { call.reject("vuoto"); return; }
        try {
            android.app.PendingIntent pi = MediaStore.createWriteRequest(getContext().getContentResolver(), uris);
            chiamataScrittura = call;
            consensoScrittura.launch(new IntentSenderRequest.Builder(pi.getIntentSender()).build());
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
        }
    }

    private void scritturaConcessa(ActivityResult res) {
        PluginCall call = chiamataScrittura; chiamataScrittura = null;
        if (call == null) return;
        if (res.getResultCode() != Activity.RESULT_OK) { JSObject o = new JSObject(); o.put("annullato", true); call.resolve(o); return; }
        poolCopertine.submit(() -> scriviTag(call));
    }

    private static void campo(org.jaudiotagger.tag.Tag t, org.jaudiotagger.tag.FieldKey k, String v) throws Exception {
        if (v != null && !v.isEmpty()) t.setField(k, v);
    }

    private void scriviTag(PluginCall call) {
        org.jaudiotagger.tag.TagOptionSingleton.getInstance().setAndroid(true);
        java.util.logging.Logger.getLogger("org.jaudiotagger").setLevel(java.util.logging.Level.OFF);
        android.content.ContentResolver cr = getContext().getContentResolver();
        JSArray voci = call.getArray("voci", new JSArray());
        String cop = call.getString("cop", "");
        byte[] img = null;
        if (cop != null && !cop.isEmpty()) { try { img = scaricaBytes(cop, 15 * 1024 * 1024); } catch (Exception e) { img = null; } }
        JSArray ok = new JSArray(), err = new JSArray();
        List<String> percorsi = new ArrayList<>();
        for (int i = 0; i < voci.length(); i++) {
            org.json.JSONObject v = voci.optJSONObject(i);
            if (v == null) continue;
            long id = v.optLong("id");
            Uri u = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id);
            String nome = "", dato = null;
            try (Cursor c = cr.query(u, new String[]{ MediaStore.Audio.Media.DISPLAY_NAME, MediaStore.Audio.Media.DATA }, null, null, null)) {
                if (c != null && c.moveToFirst()) { nome = c.getString(0); dato = c.getString(1); }
            } catch (Exception e) { }
            int p = nome == null ? -1 : nome.lastIndexOf('.');
            String est = p > 0 ? nome.substring(p).toLowerCase() : ".mp3";
            File tmp = new File(getContext().getCacheDir(), "tag" + id + est);
            try {
                try (InputStream in = cr.openInputStream(u); OutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[64 * 1024]; int n;
                    while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
                }
                org.jaudiotagger.audio.AudioFile af = org.jaudiotagger.audio.AudioFileIO.read(tmp);
                org.jaudiotagger.tag.Tag t = af.getTagOrCreateAndSetDefault();
                campo(t, org.jaudiotagger.tag.FieldKey.TITLE, v.optString("titolo"));
                campo(t, org.jaudiotagger.tag.FieldKey.ARTIST, v.optString("artista"));
                campo(t, org.jaudiotagger.tag.FieldKey.ALBUM, v.optString("album"));
                if (v.optInt("anno") > 0) campo(t, org.jaudiotagger.tag.FieldKey.YEAR, String.valueOf(v.optInt("anno")));
                if (v.optInt("n") > 0) campo(t, org.jaudiotagger.tag.FieldKey.TRACK, String.valueOf(v.optInt("n")));
                if (img != null) {
                    org.jaudiotagger.tag.images.Artwork a = org.jaudiotagger.tag.images.ArtworkFactory.getNew();
                    a.setBinaryData(img);
                    a.setMimeType(img.length > 3 && (img[0] & 0xff) == 0x89 ? "image/png" : "image/jpeg");
                    a.setPictureType(3); // copertina
                    a.setDescription("");
                    t.deleteArtworkField();
                    t.setField(a);
                }
                af.commit();
                try (InputStream in = new java.io.FileInputStream(tmp); OutputStream out = cr.openOutputStream(u, "wt")) {
                    byte[] buf = new byte[64 * 1024]; int n;
                    while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
                }
                ok.put(id);
                if (dato != null) percorsi.add(dato);
            } catch (Throwable e) {
                err.put(id + ": " + e);
            } finally {
                tmp.delete();
            }
        }
        String alb = call.getString("albumId", "");
        if (alb != null && alb.matches("\\d+")) new File(new File(getContext().getFilesDir(), "album"), alb + ".jpg").delete();
        if (!percorsi.isEmpty()) android.media.MediaScannerConnection.scanFile(getContext(), percorsi.toArray(new String[0]), null, null);
        JSObject r = new JSObject();
        r.put("scritti", ok.length());
        r.put("ok", ok);
        r.put("errori", err);
        call.resolve(r);
    }

    private static int modoRipeti(String r) {
        return "uno".equals(r) ? Player.REPEAT_MODE_ONE : "tutti".equals(r) ? Player.REPEAT_MODE_ALL : Player.REPEAT_MODE_OFF;
    }

    private static List<MediaItem> vociMusica(JSArray l) {
        List<MediaItem> v = new ArrayList<>();
        for (int i = 0; i < l.length(); i++) {
            org.json.JSONObject o = l.optJSONObject(i);
            if (o != null) v.add(PlaybackService.voceMusica(o));
        }
        return v;
    }

    /** Elenco di brani: avanti, indietro, casuale e ripetizione li gestisce Media3 (anche da cuffie e notifica). */
    @PluginMethod
    public void caricaMusica(PluginCall call) {
        List<MediaItem> voci = vociMusica(call.getArray("elenco", new JSArray()));
        if (voci.isEmpty()) { call.reject("elenco vuoto"); return; }
        int indice = Math.max(0, Math.min(call.getInt("indice", 0), voci.size() - 1));
        double pos = call.getDouble("pos", 0.0);
        boolean play = call.getBoolean("play", true);
        boolean casuale = call.getBoolean("casuale", false);
        int ripeti = modoRipeti(call.getString("ripeti", "no"));
        conCtl(c -> {
            PlaybackService.attributi(true);
            if (PlaybackService.player != null) PlaybackService.player.setSkipSilenceEnabled(false);
            PlaybackService.voceForte(false);
            PlaybackService.elaborazione(false, false); // la musica suona com'è
            c.setMediaItems(voci, indice, (long) (pos * 1000));
            c.setShuffleModeEnabled(casuale);
            c.setRepeatMode(ripeti);
            c.setPlaybackSpeed(1f);
            c.prepare();
            if (play) c.play();
            call.resolve();
        });
    }

    @PluginMethod
    public void musicaModo(PluginCall call) {
        boolean casuale = call.getBoolean("casuale", false);
        int ripeti = modoRipeti(call.getString("ripeti", "no"));
        conCtl(c -> { c.setShuffleModeEnabled(casuale); c.setRepeatMode(ripeti); invia(); call.resolve(); });
    }

    /** Passa al brano "indice" dell'elenco caricato. */
    @PluginMethod
    public void musicaVai(PluginCall call) {
        int indice = call.getInt("indice", 0);
        conCtl(c -> {
            if (indice >= 0 && indice < c.getMediaItemCount()) { c.seekTo(indice, 0); c.play(); }
            call.resolve();
        });
    }

    /** Precedente / successivo (come i tasti delle cuffie). */
    @PluginMethod
    public void musicaPasso(PluginCall call) {
        int verso = call.getInt("verso", 1);
        conCtl(c -> { if (verso < 0) c.seekToPrevious(); else c.seekToNext(); call.resolve(); });
    }

    // ---------- mance (solo versione del Play Store) ----------
    private Donazioni donazioni;
    private Donazioni donazioni() {
        if (donazioni == null) donazioni = new Donazioni(getContext(), o -> notifyListeners("donazione", o, true));
        return donazioni;
    }

    @PluginMethod
    public void donazioniProdotti(PluginCall call) {
        donazioni().prodotti(l -> { JSObject r = new JSObject(); r.put("prodotti", l); call.resolve(r); });
    }

    @PluginMethod
    public void donazioneCompra(PluginCall call) {
        String id = call.getString("id", "");
        donazioni().compra(getActivity(), id, ok -> { if (ok) call.resolve(); else call.reject("non disponibile"); });
    }

    /** Proprietà di un brano (Auxio): percorso, formato, dimensione, bitrate, frequenza di campionamento. */
    @PluginMethod
    public void musicaProprieta(PluginCall call) {
        long id = call.getLong("id", -1L);
        poolCopertine.submit(() -> {
            JSObject o = new JSObject();
            Uri u = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id);
            boolean nuovo = Build.VERSION.SDK_INT >= 29;
            String[] col = { MediaStore.Audio.Media.DISPLAY_NAME, nuovo ? MediaStore.Audio.Media.RELATIVE_PATH : MediaStore.Audio.Media.DATA,
                    MediaStore.Audio.Media.SIZE, MediaStore.Audio.Media.MIME_TYPE };
            try (Cursor c = getContext().getContentResolver().query(u, col, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    String nome = c.getString(0), p = c.getString(1);
                    o.put("percorso", nuovo ? (p == null ? "" : p) + (nome == null ? "" : nome) : p);
                    o.put("byte", c.getLong(2));
                    String mime = c.getString(3);
                    o.put("formato", mime == null ? "" : mime.replace("audio/", "").replace("mpeg", "MP3").replace("x-", "").toUpperCase());
                }
            } catch (Exception ignorata) { }
            android.media.MediaMetadataRetriever mr = new android.media.MediaMetadataRetriever();
            try {
                mr.setDataSource(getContext(), u);
                String br = mr.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_BITRATE);
                if (br != null) o.put("bitrate", Long.parseLong(br));
                if (Build.VERSION.SDK_INT >= 31) {
                    String sr = mr.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_SAMPLERATE);
                    if (sr != null) o.put("frequenza", Long.parseLong(sr));
                }
            } catch (Exception ignorata) { } finally { try { mr.release(); } catch (Exception e) { } }
            call.resolve(o);
        });
    }

    /** Condivide il file del brano con un'altra app. */
    @PluginMethod
    public void musicaCondividi(PluginCall call) {
        long id = call.getLong("id", -1L);
        Uri u = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id);
        Intent i = new Intent(Intent.ACTION_SEND).setType("audio/*").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent scegli = Intent.createChooser(i, call.getString("titolo", ""));
        scegli.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(scegli); call.resolve(); } catch (Exception e) { call.reject("nessuna app"); }
    }

    /** Coda: sposta un brano (trascinandolo nell'elenco). */
    @PluginMethod
    public void musicaSposta(PluginCall call) {
        int da = call.getInt("da", -1), a = call.getInt("a", -1);
        conCtl(c -> {
            int n = c.getMediaItemCount();
            if (da >= 0 && a >= 0 && da < n && a < n && da != a) c.moveMediaItem(da, a);
            invia(); call.resolve();
        });
    }

    /** Coda: toglie un brano (non quello in ascolto). */
    @PluginMethod
    public void musicaTogli(PluginCall call) {
        int i = call.getInt("i", -1);
        conCtl(c -> {
            if (i >= 0 && i < c.getMediaItemCount() && i != c.getCurrentMediaItemIndex()) c.removeMediaItem(i);
            invia(); call.resolve();
        });
    }

    /** Casuale acceso o spento dall'app: il brano in ascolto resta (senza interruzioni), gli altri cambiano ordine. */
    @PluginMethod
    public void musicaRimpiazza(PluginCall call) {
        List<MediaItem> prima = vociMusica(call.getArray("prima", new JSArray()));
        List<MediaItem> dopo = vociMusica(call.getArray("dopo", new JSArray()));
        conCtl(c -> {
            int i = c.getCurrentMediaItemIndex(), n = c.getMediaItemCount();
            c.setShuffleModeEnabled(false);
            if (i + 1 < n) c.removeMediaItems(i + 1, n);
            if (i > 0) c.removeMediaItems(0, i);
            if (!prima.isEmpty()) c.addMediaItems(0, prima);
            if (!dopo.isEmpty()) c.addMediaItems(c.getMediaItemCount(), dopo);
            invia(); call.resolve();
        });
    }

    /** Opzioni della musica (modello Auxio). */
    @PluginMethod
    public void musicaOpzioni(PluginCall call) {
        PlaybackService.riavvolgi = call.getBoolean("riavvolgi", true);
        PlaybackService.pausaRipeti = call.getBoolean("pausaRipeti", false);
        PlaybackService.cuffie = call.getBoolean("cuffie", false);
        PlaybackService.rg = call.getString("rg", "no");
        PlaybackService.preamp = call.getFloat("preamp", 0f);
        main.post(PlaybackService::applicaRg);
        call.resolve();
    }

    /** Aggiunge brani dopo quello in ascolto (dopo=true) o in fondo. */
    @PluginMethod
    public void musicaAggiungi(PluginCall call) {
        List<MediaItem> voci = vociMusica(call.getArray("elenco", new JSArray()));
        boolean dopo = call.getBoolean("dopo", true);
        int indice = call.getInt("indice", -1); // posizione precisa (Annulla dopo aver tolto un brano dalla coda)
        conCtl(c -> {
            if (!voci.isEmpty() && PlaybackService.eMusica(c.getCurrentMediaItem()))
                c.addMediaItems(indice >= 0 ? Math.min(indice, c.getMediaItemCount()) : dopo ? c.getCurrentMediaItemIndex() + 1 : c.getMediaItemCount(), voci);
            call.resolve();
        });
    }

    @PluginMethod
    public void ferma(PluginCall call) {
        conCtl(c -> { c.stop(); c.clearMediaItems(); call.resolve(); });
    }

    @PluginMethod
    public void leggiStato(PluginCall call) { conCtl(c -> call.resolve(stato())); }

    /** Timer di spegnimento: minuti > 0 mette in pausa dopo N minuti; fine=true alla fine della puntata;
     *  finoA >= 0 = pausa quando la posizione arriva lì (fine del capitolo, in secondi); scuoti = scuotendo si riparte. */
    @PluginMethod
    public void timer(PluginCall call) {
        int minuti = call.getInt("minuti", 0);
        boolean fine = call.getBoolean("fine", false);
        double fino = call.getDouble("finoA", -1.0);
        boolean sc = call.getBoolean("scuoti", true);
        conCtl(c -> {
            fermaTimer();
            if (PlaybackService.player != null) PlaybackService.player.setPauseAtEndOfMediaItems(fine);
            timerMinuti = minuti; scuoti = sc; timerScattato = 0;
            if (minuti > 0) avviaTimer(minuti);
            if (fino >= 0 && ctl.getCurrentMediaItem() != null) {
                String id = ctl.getCurrentMediaItem().mediaId;
                long fineMs = (long) (fino * 1000);
                finoA = new Runnable() {
                    @Override public void run() {
                        if (ctl == null || ctl.getCurrentMediaItem() == null || !id.equals(ctl.getCurrentMediaItem().mediaId)) { finoA = null; return; }
                        if (ctl.getCurrentPosition() >= fineMs - 250) {
                            ctl.pause(); finoA = null; notifyListeners("timer", new JSObject());
                            return;
                        }
                        main.postDelayed(this, 400);
                    }
                };
                main.post(finoA);
            }
            aggiornaScossa();
            call.resolve();
        });
    }

    /** Volume di nuovo pieno (con la normalizzazione della musica, se c'è). */
    private void volumePieno() {
        if (sfuma != null) main.removeCallbacks(sfuma);
        sfuma = null;
        if (PlaybackService.player != null) { PlaybackService.player.setVolume(1f); PlaybackService.applicaRg(); }
    }

    private void fermaTimer() {
        volumePieno();
        if (timer != null) main.removeCallbacks(timer);
        if (finoA != null) main.removeCallbacks(finoA);
        if (fineScossa != null) main.removeCallbacks(fineScossa);
        timer = null; finoA = null; fineScossa = null; timerMinuti = 0; timerScattato = 0;
        aggiornaScossa();
    }

    private void avviaTimer(int minuti) {
        if (timer != null) main.removeCallbacks(timer);
        if (fineScossa != null) main.removeCallbacks(fineScossa);
        timerScattato = 0;
        volumePieno();
        long totale = minuti * 60_000L, inizio = System.currentTimeMillis() + totale - SFUMATURA;
        sfuma = new Runnable() {
            @Override public void run() {
                if (PlaybackService.player == null) return;
                float resto = Math.max(0f, Math.min(1f, (inizio + SFUMATURA - System.currentTimeMillis()) / (float) SFUMATURA));
                PlaybackService.player.setVolume(Math.max(0.03f, resto * resto));
                if (resto > 0f) main.postDelayed(this, 250);
            }
        };
        if (totale > SFUMATURA) main.postDelayed(sfuma, totale - SFUMATURA);
        timer = () -> {
            if (ctl != null) ctl.pause();
            if (sfuma != null) main.removeCallbacks(sfuma);
            sfuma = null;
            // volume pieno poco dopo la pausa: la ripresa non deve partire muta
            main.postDelayed(() -> { if (sfuma == null && PlaybackService.player != null) { PlaybackService.player.setVolume(1f); PlaybackService.applicaRg(); } }, 400);
            timer = null; timerScattato = System.currentTimeMillis();
            notifyListeners("timer", new JSObject());
            fineScossa = () -> { fineScossa = null; timerScattato = 0; aggiornaScossa(); };
            main.postDelayed(fineScossa, FINESTRA_SCOSSA);
        };
        main.postDelayed(timer, minuti * 60_000L);
    }

    /** L'accelerometro si ascolta solo mentre il timer a minuti è attivo (o appena scattato). */
    private void aggiornaScossa() {
        boolean serve = scuoti && timerMinuti > 0 && (timer != null || timerScattato > 0);
        android.hardware.SensorManager sm = (android.hardware.SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sm == null) return;
        if (serve && scossa == null) {
            android.hardware.Sensor acc = sm.getDefaultSensor(android.hardware.Sensor.TYPE_ACCELEROMETER);
            if (acc == null) return;
            scossa = new android.hardware.SensorEventListener() {
                @Override public void onSensorChanged(android.hardware.SensorEvent e) {
                    double g = Math.sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2]) / 9.81;
                    long ora = System.currentTimeMillis();
                    if (g < 2.5 || ora - ultimaScossa < 1500) return;
                    ultimaScossa = ora;
                    prolunga();
                }
                @Override public void onAccuracyChanged(android.hardware.Sensor s, int a) { }
            };
            sm.registerListener(scossa, acc, android.hardware.SensorManager.SENSOR_DELAY_UI);
        } else if (!serve && scossa != null) {
            sm.unregisterListener(scossa);
            scossa = null;
        }
    }

    private void prolunga() {
        if (timerMinuti <= 0 || ctl == null) return;
        boolean riprendi = timer == null && timerScattato > 0;
        avviaTimer(timerMinuti);
        if (riprendi) ctl.play();
        aggiornaScossa();
        try {
            android.os.Vibrator v = (android.os.Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && Build.VERSION.SDK_INT >= 26) v.vibrate(android.os.VibrationEffect.createOneShot(60, android.os.VibrationEffect.DEFAULT_AMPLITUDE));
        } catch (Exception ignored) { }
        JSObject o = new JSObject();
        o.put("minuti", timerMinuti);
        o.put("ripreso", riprendi);
        notifyListeners("timerProlungato", o);
    }

    // ---------- download ----------

    private File cartella() { return ScaricaWorker.cartella(getContext()); }

    @PluginMethod
    public void scarica(PluginCall call) {
        String id = call.getString("id");
        String url = call.getString("url");
        if (id == null || url == null) { call.reject("id o url mancante"); return; }
        ScaricaWorker.avvia(getContext(), id, url, call.getString("tipo", ""), call.getString("titolo", ""), call.getBoolean("wifi", false));
        call.resolve();
    }

    @PluginMethod
    public void annullaDownload(PluginCall call) {
        String id = call.getString("id");
        if (id != null) ScaricaWorker.annulla(getContext(), id);
        call.resolve();
    }

    /** Download finiti mentre l'interfaccia era chiusa e download ancora in corso. */
    @PluginMethod
    public void statoDownload(PluginCall call) {
        poolCopertine.submit(() -> {
            JSObject r = new JSObject();
            JSArray finiti = new JSArray(), inCorso = new JSArray();
            try {
                org.json.JSONObject f = ScaricaWorker.finite(getContext());
                for (java.util.Iterator<String> it = f.keys(); it.hasNext(); ) {
                    String id = it.next();
                    if (!new File(f.getJSONObject(id).getString("file")).exists()) { ScaricaWorker.registrata(getContext(), id); continue; }
                    JSObject o = new JSObject();
                    o.put("id", id);
                    o.put("file", f.getJSONObject(id).getString("file"));
                    o.put("bytes", f.getJSONObject(id).getLong("bytes"));
                    finiti.put(o);
                }
                for (androidx.work.WorkInfo w : WorkManager.getInstance(getContext()).getWorkInfosByTag(ScaricaWorker.ETICHETTA).get()) {
                    if (w.getState().isFinished()) continue;
                    for (String e : w.getTags()) if (e.startsWith("id:")) inCorso.put(e.substring(3));
                }
            } catch (Exception ignored) { }
            r.put("finiti", finiti);
            r.put("inCorso", inCorso);
            call.resolve(r);
        });
    }

    /** L'interfaccia ha salvato la puntata scaricata. */
    @PluginMethod
    public void downloadRegistrato(PluginCall call) {
        try {
            ScaricaWorker.registrata(getContext(), call.getString("id", ""));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void elimina(PluginCall call) {
        String f = call.getString("file");
        boolean ok = false;
        if (f != null) {
            File file = new File(f);
            // solo dentro la cartella dell'app
            if (file.getAbsolutePath().startsWith(cartella().getAbsolutePath())
                    || file.getAbsolutePath().startsWith(cartellaCopertine().getAbsolutePath())) ok = file.delete();
        }
        JSObject o = new JSObject();
        o.put("ok", ok);
        call.resolve(o);
    }

    @PluginMethod
    public void spazio(PluginCall call) {
        File d = cartella();
        long usati = 0;
        File[] tutti = d.listFiles();
        if (tutti != null) for (File f : tutti) usati += f.length();
        StatFs fs = new StatFs(d.getAbsolutePath());
        JSObject o = new JSObject();
        o.put("usati", usati);
        o.put("liberi", fs.getAvailableBytes());
        call.resolve(o);
    }

    // ---------- copertine: miniatura quadrata salvata una volta sola ----------

    private File cartellaCopertine() {
        File d = new File(getContext().getFilesDir(), "copertine");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private static byte[] scaricaBytes(String indirizzo, int massimo) throws Exception {
        String u = indirizzo;
        for (int salti = 0; salti < 8; salti++) {
            HttpURLConnection con = (HttpURLConnection) new URL(u).openConnection();
            con.setInstanceFollowRedirects(false);
            con.setConnectTimeout(15000);
            con.setReadTimeout(20000);
            con.setRequestProperty("User-Agent", "Sintonia/1.0 (Android)");
            int code = con.getResponseCode();
            if (code >= 300 && code < 400) {
                String dove = con.getHeaderField("Location");
                con.disconnect();
                u = new URL(new URL(u), dove).toString();
                continue;
            }
            if (code != 200) { con.disconnect(); throw new Exception("HTTP " + code); }
            try (InputStream in = con.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buf = new byte[32 * 1024];
                int n, tot = 0;
                while ((n = in.read(buf)) != -1) {
                    tot += n;
                    if (tot > massimo) throw new Exception("immagine troppo grande");
                    out.write(buf, 0, n);
                }
                return out.toByteArray();
            } finally {
                con.disconnect();
            }
        }
        throw new Exception("troppi rimandi");
    }

    @PluginMethod
    public void copertina(PluginCall call) {
        String url = call.getString("url");
        String id = call.getString("id");
        int lato = call.getInt("lato", 360);
        boolean forza = call.getBoolean("forza", false);
        if (url == null || id == null || !id.matches("[A-Za-z0-9_-]+")) { call.reject("parametri"); return; }
        poolCopertine.submit(() -> {
            try {
                File f = new File(cartellaCopertine(), id + ".jpg");
                if (!f.exists() || forza) {
                    byte[] b = scaricaBytes(url, 20 * 1024 * 1024);
                    BitmapFactory.Options o = new BitmapFactory.Options();
                    o.inJustDecodeBounds = true;
                    BitmapFactory.decodeByteArray(b, 0, b.length, o);
                    if (o.outWidth <= 0 || o.outHeight <= 0) throw new Exception("non è un'immagine");
                    int campione = 1;
                    while (Math.min(o.outWidth, o.outHeight) / (campione * 2) >= lato) campione *= 2;
                    BitmapFactory.Options o2 = new BitmapFactory.Options();
                    o2.inSampleSize = campione;
                    Bitmap orig = BitmapFactory.decodeByteArray(b, 0, b.length, o2);
                    if (orig == null) throw new Exception("immagine non leggibile");
                    int l = Math.min(orig.getWidth(), orig.getHeight());
                    Bitmap quadrata = Bitmap.createBitmap(orig, (orig.getWidth() - l) / 2, (orig.getHeight() - l) / 2, l, l);
                    Bitmap finale = l > lato ? Bitmap.createScaledBitmap(quadrata, lato, lato, true) : quadrata;
                    File tmp = new File(f.getPath() + ".tmp");
                    try (OutputStream out = new FileOutputStream(tmp)) { finale.compress(Bitmap.CompressFormat.JPEG, 86, out); }
                    if (!tmp.renameTo(f)) throw new Exception("salvataggio non riuscito");
                }
                JSObject r = new JSObject();
                r.put("file", f.getAbsolutePath());
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
            }
        });
    }

    @PluginMethod
    public void fileMancanti(PluginCall call) {
        JSArray l = call.getArray("file"), m = new JSArray();
        try { for (int i = 0; i < l.length(); i++) { String f = l.getString(i); if (f != null && f.startsWith("/") && !new File(f).exists()) m.put(f); } }
        catch (Exception e) { call.reject(e.getMessage()); return; }
        JSObject o = new JSObject(); o.put("mancanti", m); call.resolve(o);
    }

    // ---------- Google Drive: solo la cartella nascosta dell'app (sincronizzazione) ----------
    // Nessun ID client nel codice: Google riconosce l'app da nome del pacchetto e impronta della firma (client Android
    // nel progetto Google Cloud). Il token dura circa un'ora; authorize lo rinnova da solo senza chiedere niente.

    private ActivityResultLauncher<IntentSenderRequest> consensoDrive;
    private PluginCall chiamataDrive;

    private AuthorizationRequest richiestaDrive() {
        return AuthorizationRequest.builder()
            .setRequestedScopes(java.util.Arrays.asList(new Scope("https://www.googleapis.com/auth/drive.appdata"), new Scope("email")))
            .build();
    }

    private void rispondiDrive(PluginCall call, AuthorizationResult r) {
        JSObject o = new JSObject();
        o.put("token", r.getAccessToken());
        try { com.google.android.gms.auth.api.signin.GoogleSignInAccount a = r.toGoogleSignInAccount(); if (a != null) o.put("email", a.getEmail()); } catch (Exception ignored) {}
        call.resolve(o);
    }

    @PluginMethod
    public void driveToken(PluginCall call) {
        boolean interattivo = call.getBoolean("interattivo", false);
        Identity.getAuthorizationClient(getActivity()).authorize(richiestaDrive())
            .addOnSuccessListener(r -> {
                if (r.hasResolution()) {
                    if (!interattivo || r.getPendingIntent() == null) { call.reject("consenso", "consenso"); return; }
                    chiamataDrive = call;
                    consensoDrive.launch(new IntentSenderRequest.Builder(r.getPendingIntent().getIntentSender()).build());
                } else rispondiDrive(call, r);
            })
            .addOnFailureListener(e -> {
                // 8 = errore interno di Play services: capita con l'app del Play Store anche con il client giusto.
                // Si riprova con il vecchio accesso Google (GoogleSignIn), che passa da un'altra strada.
                if (e instanceof ApiException && ((ApiException) e).getStatusCode() == com.google.android.gms.common.api.CommonStatusCodes.INTERNAL_ERROR) {
                    driveVecchio(call, interattivo, "google 8 " + dettaglio(e));
                } else call.reject((e instanceof ApiException ? "google " + ((ApiException) e).getStatusCode() + " " : "") + dettaglio(e), "errore");
            });
    }

    private static String dettaglio(Exception e) {
        String m = e.getMessage();
        if (m == null) return e.getClass().getSimpleName();
        return m.length() > 160 ? m.substring(0, 160) : m;
    }

    // ---------- vecchio accesso Google (riserva quando authorize dà 8) ----------
    private ActivityResultLauncher<Intent> accessoVecchio;
    private PluginCall chiamataVecchio;
    private String erroreNuovo;
    private static final String SCOPE_DRIVE = "https://www.googleapis.com/auth/drive.appdata";

    @SuppressWarnings("deprecation")
    private com.google.android.gms.auth.api.signin.GoogleSignInClient clientVecchio() {
        return com.google.android.gms.auth.api.signin.GoogleSignIn.getClient(getActivity(),
            new com.google.android.gms.auth.api.signin.GoogleSignInOptions.Builder(com.google.android.gms.auth.api.signin.GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestEmail().requestScopes(new Scope(SCOPE_DRIVE)).build());
    }

    @SuppressWarnings("deprecation")
    private void driveVecchio(PluginCall call, boolean interattivo, String errNuovo) {
        com.google.android.gms.auth.api.signin.GoogleSignInAccount a = com.google.android.gms.auth.api.signin.GoogleSignIn.getLastSignedInAccount(getContext());
        if (a != null && a.getAccount() != null && com.google.android.gms.auth.api.signin.GoogleSignIn.hasPermissions(a, new Scope(SCOPE_DRIVE))) {
            tokenVecchio(call, a, errNuovo); return;
        }
        if (!interattivo) { call.reject("consenso", "consenso"); return; }
        chiamataVecchio = call; erroreNuovo = errNuovo;
        accessoVecchio.launch(clientVecchio().getSignInIntent());
    }

    @SuppressWarnings("deprecation")
    private void accessoVecchioFinito(ActivityResult res) {
        PluginCall call = chiamataVecchio; chiamataVecchio = null;
        if (call == null) return;
        try {
            com.google.android.gms.auth.api.signin.GoogleSignInAccount a =
                com.google.android.gms.auth.api.signin.GoogleSignIn.getSignedInAccountFromIntent(res.getData()).getResult(ApiException.class);
            tokenVecchio(call, a, erroreNuovo);
        } catch (ApiException e) {
            int c = e.getStatusCode();
            if (c == 12501) call.reject("annullato " + c, "annullato");
            else call.reject("google " + c + " " + dettaglio(e) + " | " + erroreNuovo, "errore");
        } catch (Exception e) { call.reject("annullato " + res.getResultCode() + " " + dettaglio(e) + " | " + erroreNuovo, "annullato"); }
    }

    @SuppressWarnings("deprecation")
    private void tokenVecchio(PluginCall call, com.google.android.gms.auth.api.signin.GoogleSignInAccount a, String errNuovo) {
        new Thread(() -> {
            try {
                String t = GoogleAuthUtil.getToken(getContext(), a.getAccount(), "oauth2:" + SCOPE_DRIVE + " email");
                JSObject o = new JSObject(); o.put("token", t); o.put("email", a.getEmail()); call.resolve(o);
            } catch (Exception e) { call.reject("google " + dettaglio(e) + " | " + errNuovo, "errore"); }
        }).start();
    }

    private void consensoDriveFinito(ActivityResult res) {
        PluginCall call = chiamataDrive; chiamataDrive = null;
        if (call == null) return;
        // Anche quando la finestra di Google si chiude senza OK, nell'intent c'è spesso il motivo vero (per esempio 10 =
        // pacchetto o impronta non registrati): lo si legge prima di dire "annullato".
        if (res.getData() == null) { call.reject("annullato " + res.getResultCode(), "annullato"); return; }
        try { rispondiDrive(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(res.getData())); }
        catch (ApiException e) {
            int c = e.getStatusCode();
            if (c == com.google.android.gms.common.api.CommonStatusCodes.CANCELED || c == 12501) call.reject("annullato " + c, "annullato");
            else call.reject("google " + c + " " + dettaglio(e), "errore");
        }
        catch (Exception e) { call.reject("annullato " + res.getResultCode() + " " + e.getClass().getSimpleName(), "annullato"); }
    }

    /**
     * Spegnendo la sincronizzazione si toglie il permesso e l'account ricordato da Google: senza questo authorize riusa
     * sempre il primo account scelto e non si può passare a un altro. Si usa GoogleSignIn (deprecato ma condivide lo
     * stato con AuthorizationClient, che in questa versione non ha un modo per dimenticare l'account).
     */
    @PluginMethod
    @SuppressWarnings("deprecation")
    public void driveEsci(PluginCall call) {
        String t = call.getString("token");
        new Thread(() -> { try { if (t != null) GoogleAuthUtil.clearToken(getContext(), t); } catch (Exception ignored) {} }).start();
        com.google.android.gms.auth.api.signin.GoogleSignInClient c = com.google.android.gms.auth.api.signin.GoogleSignIn.getClient(getActivity(),
            new com.google.android.gms.auth.api.signin.GoogleSignInOptions.Builder(com.google.android.gms.auth.api.signin.GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestEmail().requestScopes(new Scope("https://www.googleapis.com/auth/drive.appdata")).build());
        c.revokeAccess().addOnCompleteListener(a -> c.signOut().addOnCompleteListener(b -> call.resolve()));
    }

    /** Il token è stato rifiutato da Drive: lo si toglie dalla cache così authorize ne dà uno nuovo. */
    @PluginMethod
    public void driveTokenScaduto(PluginCall call) {
        String t = call.getString("token");
        new Thread(() -> {
            try { if (t != null) GoogleAuthUtil.clearToken(getContext(), t); } catch (Exception ignored) {}
            call.resolve();
        }).start();
    }

    // ---------- salvataggio file (OPML, copia completa) ----------

    // Il contenuto arriva prima, con preparaFile, e resta qui. Non deve stare nella chiamata che apre la scelta
    // del file: mentre la scelta è aperta Capacitor salva i dati di quella chiamata nello stato dell'attività,
    // e qualche MB (la copia completa) supera il limite di Android: l'app si chiude e il file resta vuoto.
    private static String testoDaSalvare = null;

    @PluginMethod
    public void preparaFile(PluginCall call) {
        testoDaSalvare = call.getString("testo", "");
        call.resolve();
    }

    // Android 10+: salva direttamente in Download/Sintonia, senza la scelta del file. Così l'app non va in secondo
    // piano: su HyperOS un'app con una libreria grande veniva chiusa mentre la scelta era aperta e il file restava vuoto.
    @PluginMethod
    public void salvaInDownload(PluginCall call) {
        String testo = call.getString("testo");
        if (testo == null) testo = testoDaSalvare;
        testoDaSalvare = null;
        if (testo == null || testo.isEmpty()) { call.reject("contenuto vuoto"); return; }
        if (Build.VERSION.SDK_INT < 29) { JSObject o = new JSObject(); o.put("salvato", false); o.put("nonDisponibile", true); call.resolve(o); return; }
        String nome = call.getString("nome", "sintonia.txt");
        try {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.MediaColumns.DISPLAY_NAME, nome);
            cv.put(MediaStore.MediaColumns.MIME_TYPE, call.getString("mime", "application/octet-stream"));
            cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Sintonia");
            cv.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri uri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) throw new Exception("file non creato");
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                out.write(testo.getBytes(StandardCharsets.UTF_8));
            }
            cv.clear();
            cv.put(MediaStore.MediaColumns.IS_PENDING, 0);
            getContext().getContentResolver().update(uri, cv, null, null);
            String vero = nome;
            try (android.database.Cursor c = getContext().getContentResolver().query(uri, new String[] { MediaStore.MediaColumns.DISPLAY_NAME }, null, null, null)) {
                if (c != null && c.moveToFirst()) vero = c.getString(0);
            }
            JSObject o = new JSObject();
            o.put("salvato", true);
            o.put("percorso", Environment.DIRECTORY_DOWNLOADS + "/Sintonia/" + vero);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("Salvataggio non riuscito: " + e.getMessage());
        }
    }

    @PluginMethod
    public void salvaFile(PluginCall call) {
        if (call.getData().has("testo")) testoDaSalvare = call.getString("testo", "");
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(call.getString("mime", "application/octet-stream"));
        i.putExtra(Intent.EXTRA_TITLE, call.getString("nome", "sintonia.txt"));
        startActivityForResult(call, i, "fileScelto");
    }

    @ActivityCallback
    private void fileScelto(PluginCall call, ActivityResult r) {
        if (call == null) return;
        if (r.getResultCode() != Activity.RESULT_OK || r.getData() == null || r.getData().getData() == null) {
            testoDaSalvare = null;
            JSObject o = new JSObject();
            o.put("salvato", false);
            call.resolve(o);
            return;
        }
        String testo = testoDaSalvare;
        testoDaSalvare = null;
        if (testo == null || testo.isEmpty()) {
            call.reject("Salvataggio non riuscito: contenuto perso, riprova");
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(r.getData().getData(), "wt")) {
            out.write(testo.getBytes(StandardCharsets.UTF_8));
            JSObject o = new JSObject();
            o.put("salvato", true);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("Salvataggio non riuscito: " + e.getMessage());
        }
    }
}
