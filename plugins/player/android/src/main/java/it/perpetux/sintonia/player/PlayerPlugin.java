package it.perpetux.sintonia.player;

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
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.StatFs;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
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
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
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

    private final ExecutorService pool = Executors.newFixedThreadPool(2);
    private final ExecutorService poolCopertine = Executors.newFixedThreadPool(3);
    private final Map<String, Future<?>> scarichi = new ConcurrentHashMap<>();
    private final Map<String, Boolean> annullati = new ConcurrentHashMap<>();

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

    /** Controllo immediato (per provare le notifiche). */
    @PluginMethod
    public void controllaOra(PluginCall call) {
        WorkManager.getInstance(getContext()).enqueue(new OneTimeWorkRequest.Builder(ControlloWorker.class).build());
        call.resolve();
    }

    @Override
    public void load() {
        avvisoInAttesa = avvisoDa(getActivity().getIntent());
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
        o.put("caricamento", ctl.getPlaybackState() == Player.STATE_BUFFERING);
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

    private File cartella() {
        File d = getContext().getExternalFilesDir(Environment.DIRECTORY_PODCASTS);
        if (d == null) d = new File(getContext().getFilesDir(), "puntate");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private static String estensione(String url, String tipo) {
        if (tipo != null) {
            if (tipo.contains("mpeg")) return ".mp3";
            if (tipo.contains("mp4") || tipo.contains("m4a") || tipo.contains("aac")) return ".m4a";
            if (tipo.contains("ogg") || tipo.contains("opus")) return ".ogg";
        }
        String u = url.split("\\?")[0].toLowerCase();
        for (String e : new String[]{".mp3", ".m4a", ".m4b", ".aac", ".ogg", ".opus", ".mp4"}) if (u.endsWith(e)) return e;
        return ".mp3";
    }

    @PluginMethod
    public void scarica(PluginCall call) {
        String id = call.getString("id");
        String url = call.getString("url");
        if (id == null || url == null) { call.reject("id o url mancante"); return; }
        if (scarichi.containsKey(id)) { call.resolve(); return; }
        String tipo = call.getString("tipo");
        annullati.remove(id);
        scarichi.put(id, pool.submit(() -> esegui(id, url, tipo)));
        call.resolve();
    }

    private void esegui(String id, String indirizzo, String tipo) {
        File fine = new File(cartella(), id + estensione(indirizzo, tipo));
        File parziale = new File(fine.getPath() + ".part");
        HttpURLConnection con = null;
        try {
            long gia = parziale.exists() ? parziale.length() : 0;
            String u = indirizzo;
            int salti = 0;
            while (true) {
                con = (HttpURLConnection) new URL(u).openConnection();
                con.setInstanceFollowRedirects(false);
                con.setConnectTimeout(15000);
                con.setReadTimeout(30000);
                con.setRequestProperty("User-Agent", "Sintonia/0.1 (Android)");
                if (gia > 0) con.setRequestProperty("Range", "bytes=" + gia + "-");
                int code = con.getResponseCode();
                if (code >= 300 && code < 400 && salti < 8) {
                    String dove = con.getHeaderField("Location");
                    con.disconnect();
                    u = new URL(new URL(u), dove).toString();
                    salti++;
                    continue;
                }
                if (code == 200) gia = 0; // il server non riprende: si ricomincia
                else if (code != 206) throw new Exception("HTTP " + code);
                break;
            }
            long resto = con.getContentLengthLong();
            long totale = resto > 0 ? gia + resto : -1;
            try (InputStream in = con.getInputStream();
                 RandomAccessFile out = new RandomAccessFile(parziale, "rw")) {
                out.setLength(gia);
                out.seek(gia);
                byte[] buf = new byte[64 * 1024];
                long letti = gia;
                long ultimo = 0;
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (annullati.containsKey(id)) throw new InterruptedException("annullato");
                    out.write(buf, 0, n);
                    letti += n;
                    long ora = System.currentTimeMillis();
                    if (ora - ultimo > 500) {
                        ultimo = ora;
                        JSObject o = new JSObject();
                        o.put("id", id);
                        o.put("letti", letti);
                        o.put("totale", totale);
                        notifyListeners("download", o);
                    }
                }
            }
            if (fine.exists()) fine.delete();
            if (!parziale.renameTo(fine)) throw new Exception("rinomina fallita");
            JSObject o = new JSObject();
            o.put("id", id);
            o.put("fatto", true);
            o.put("file", fine.getAbsolutePath());
            o.put("bytes", fine.length());
            notifyListeners("download", o);
        } catch (InterruptedException e) {
            parziale.delete();
            JSObject o = new JSObject();
            o.put("id", id);
            o.put("annullato", true);
            notifyListeners("download", o);
        } catch (Exception e) {
            JSObject o = new JSObject();
            o.put("id", id);
            o.put("errore", e.getMessage() == null ? e.toString() : e.getMessage());
            notifyListeners("download", o);
        } finally {
            if (con != null) con.disconnect();
            scarichi.remove(id);
            annullati.remove(id);
        }
    }

    @PluginMethod
    public void annullaDownload(PluginCall call) {
        String id = call.getString("id");
        if (id != null && scarichi.containsKey(id)) annullati.put(id, true);
        call.resolve();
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
            con.setRequestProperty("User-Agent", "Sintonia/0.1 (Android)");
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

    // ---------- salvataggio file (OPML, copia completa) ----------

    @PluginMethod
    public void salvaFile(PluginCall call) {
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
            JSObject o = new JSObject();
            o.put("salvato", false);
            call.resolve(o);
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(r.getData().getData())) {
            out.write(call.getString("testo", "").getBytes(StandardCharsets.UTF_8));
            JSObject o = new JSObject();
            o.put("salvato", true);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("Salvataggio non riuscito: " + e.getMessage());
        }
    }
}
