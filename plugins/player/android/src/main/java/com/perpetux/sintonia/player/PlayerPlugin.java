package com.perpetux.sintonia.player;

import android.app.Activity;
import android.content.ComponentName;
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
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifiche")
})
public class PlayerPlugin extends Plugin {

    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaController ctl;
    private ListenableFuture<MediaController> futuro;
    private final List<Consumer<MediaController>> inAttesa = new ArrayList<>();
    private Runnable battito;
    private Runnable timer;

    private final ExecutorService poolCopertine = Executors.newFixedThreadPool(3);

    // ---------- tasto indietro di Android: lo gestisce l'interfaccia ----------

    private JSObject avvisoInAttesa;

    private static JSObject avvisoDa(Intent i) {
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
                int ore = Math.max(1, call.getInt("ore", 1));
                PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(ControlloWorker.class, ore, TimeUnit.HOURS)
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
            c.setMediaItem(item);
            c.setPlaybackSpeed(1f);
            c.prepare();
            c.play();
            call.resolve();
        });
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

    @PluginMethod
    public void ferma(PluginCall call) {
        conCtl(c -> { c.stop(); c.clearMediaItems(); call.resolve(); });
    }

    @PluginMethod
    public void leggiStato(PluginCall call) { conCtl(c -> call.resolve(stato())); }

    /** Timer di spegnimento: minuti > 0 mette in pausa dopo N minuti; fine=true alla fine della puntata. */
    @PluginMethod
    public void timer(PluginCall call) {
        int minuti = call.getInt("minuti", 0);
        boolean fine = call.getBoolean("fine", false);
        conCtl(c -> {
            if (timer != null) main.removeCallbacks(timer);
            timer = null;
            if (PlaybackService.player != null) PlaybackService.player.setPauseAtEndOfMediaItems(fine);
            if (minuti > 0) {
                timer = () -> { if (ctl != null) ctl.pause(); timer = null; notifyListeners("timer", new JSObject()); };
                main.postDelayed(timer, minuti * 60_000L);
            }
            call.resolve();
        });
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
            .addOnFailureListener(e -> call.reject(e instanceof ApiException ? "google " + ((ApiException) e).getStatusCode() : String.valueOf(e.getMessage()), "errore"));
    }

    private void consensoDriveFinito(ActivityResult res) {
        PluginCall call = chiamataDrive; chiamataDrive = null;
        if (call == null) return;
        if (res.getResultCode() != Activity.RESULT_OK || res.getData() == null) { call.reject("annullato", "annullato"); return; }
        try { rispondiDrive(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(res.getData())); }
        catch (ApiException e) { call.reject("google " + e.getStatusCode(), "errore"); }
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
