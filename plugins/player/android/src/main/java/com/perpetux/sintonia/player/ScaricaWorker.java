package com.perpetux.sintonia.player;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Environment;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.ForegroundInfo;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import com.getcapacitor.JSObject;

import org.json.JSONObject;

import java.io.File;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

/**
 * Scarica una puntata anche ad app chiusa: riprende dal file .part, aspetta la rete e riprova da solo.
 * Le puntate finite restano in files/scaricati.json finché l'interfaccia non le ha registrate.
 */
public class ScaricaWorker extends Worker {

    static final String ETICHETTA = "sintonia-dl";
    private static final String CANALE = "download";
    private static final int TENTATIVI = 10;

    /** L'interfaccia, se è aperta. */
    static volatile Consumer<JSObject> ascolto;

    public ScaricaWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    /** Errore che non passa riprovando (puntata tolta, accesso negato). */
    private static class Definitivo extends Exception { Definitivo(String m) { super(m); } }

    static File cartella(Context c) {
        File d = c.getExternalFilesDir(Environment.DIRECTORY_PODCASTS);
        if (d == null) d = new File(c.getFilesDir(), "puntate");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    static void avvia(Context c, String id, String url, String tipo, String titolo, boolean wifi) {
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(ScaricaWorker.class)
                .setInputData(new Data.Builder().putString("id", id).putString("url", url).putString("tipo", tipo).putString("titolo", titolo).build())
                .setConstraints(new Constraints.Builder().setRequiredNetworkType(wifi ? NetworkType.UNMETERED : NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.LINEAR, 30, TimeUnit.SECONDS)
                .addTag(ETICHETTA).addTag("id:" + id)
                .build();
        WorkManager.getInstance(c).enqueueUniqueWork("sintonia-dl-" + id, ExistingWorkPolicy.KEEP, r);
    }

    static void annulla(Context c, String id) {
        WorkManager.getInstance(c).cancelUniqueWork("sintonia-dl-" + id);
        File[] l = cartella(c).listFiles((d, n) -> n.startsWith(id + ".") && n.endsWith(".part"));
        if (l != null) for (File f : l) f.delete();
        JSObject o = new JSObject();
        o.put("id", id);
        o.put("annullato", true);
        manda(o);
    }

    private static void manda(JSObject o) {
        Consumer<JSObject> a = ascolto;
        if (a != null) a.accept(o);
    }

    // ---------- puntate finite, in attesa che l'interfaccia le registri ----------

    private static File registro(Context c) { return new File(c.getFilesDir(), "scaricati.json"); }

    static synchronized JSONObject finite(Context c) {
        try {
            File f = registro(c);
            return f.exists() ? new JSONObject(ControlloWorker.leggiFile(f)) : new JSONObject();
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static synchronized void segnaFinita(Context c, String id, File file) throws Exception {
        JSONObject r = finite(c);
        r.put(id, new JSONObject().put("file", file.getAbsolutePath()).put("bytes", file.length()));
        ControlloWorker.scriviFile(registro(c), r.toString());
    }

    static synchronized void registrata(Context c, String id) throws Exception {
        JSONObject r = finite(c);
        if (r.remove(id) != null) ControlloWorker.scriviFile(registro(c), r.toString());
    }

    // ---------- notifica ----------

    private Notification notifica(int perc) {
        Context c = getApplicationContext();
        if (Build.VERSION.SDK_INT >= 26) {
            c.getSystemService(NotificationManager.class).createNotificationChannel(
                    new NotificationChannel(CANALE, ControlloWorker.testo(c, "download", "Download"), NotificationManager.IMPORTANCE_LOW));
        }
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CANALE)
                .setSmallIcon(R.drawable.ic_sintonia_notifica)
                .setContentTitle(getInputData().getString("titolo"))
                .setColor(0xFFE2531F)
                .setOngoing(true).setOnlyAlertOnce(true)
                .setGroup("sintonia_download")
                .setProgress(100, Math.max(perc, 0), perc < 0);
        Intent apri = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (apri != null) b.setContentIntent(PendingIntent.getActivity(c, 1, apri, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return b.build();
    }

    private int numeroNotifica() { return ("dl" + getInputData().getString("id")).hashCode(); }

    private void inPrimoPiano() {
        try {
            Notification n = notifica(-1);
            setForegroundAsync(Build.VERSION.SDK_INT >= 29
                    ? new ForegroundInfo(numeroNotifica(), n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
                    : new ForegroundInfo(numeroNotifica(), n)).get();
        } catch (Exception e) {
            // Android non lo permette in questo momento: si scarica lo stesso e, se viene fermato, si riprende dopo
        }
    }

    // ---------- scaricamento ----------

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

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        String id = getInputData().getString("id"), url = getInputData().getString("url"), tipo = getInputData().getString("tipo");
        if (id == null || url == null) return Result.failure();
        inPrimoPiano();
        File fine = new File(cartella(c), id + estensione(url, tipo));
        JSObject o = new JSObject();
        o.put("id", id);
        try {
            scarica(id, url, new File(fine.getPath() + ".part"), fine);
            segnaFinita(c, id, fine);
            o.put("fatto", true);
            o.put("file", fine.getAbsolutePath());
            o.put("bytes", fine.length());
            manda(o);
            return Result.success();
        } catch (Exception e) {
            if (isStopped()) { // annullato, oppure fermato da Android (che lo riprende da solo)
                return Result.retry();
            }
            if (e instanceof Definitivo || getRunAttemptCount() + 1 >= TENTATIVI) {
                o.put("errore", e.getMessage() == null ? e.toString() : e.getMessage());
                manda(o);
                return Result.failure();
            }
            o.put("attesa", true);
            manda(o);
            return Result.retry();
        }
    }

    private void scarica(String id, String indirizzo, File parziale, File fine) throws Exception {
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
                con.setRequestProperty("User-Agent", "Sintonia/1.0 (Android)");
                if (PlaybackService.perAbs(getApplicationContext(), android.net.Uri.parse(u)) && !PlaybackService.absToken(getApplicationContext()).isEmpty())
                    con.setRequestProperty("Authorization", "Bearer " + PlaybackService.absToken(getApplicationContext()));
                if (gia > 0) con.setRequestProperty("Range", "bytes=" + gia + "-");
                int code = con.getResponseCode();
                if (code >= 300 && code < 400 && salti < 8) {
                    String dove = con.getHeaderField("Location");
                    con.disconnect();
                    u = new URL(new URL(u), dove).toString();
                    salti++;
                    continue;
                }
                if (code == 416 && gia > 0) { // il pezzo già scaricato non va più bene: si ricomincia
                    con.disconnect();
                    gia = 0;
                    continue;
                }
                if (code == 200) gia = 0; // il server non riprende: si ricomincia
                else if (code == 401 || code == 403 || code == 404 || code == 410) throw new Definitivo("HTTP " + code);
                else if (code != 206) throw new Exception("HTTP " + code);
                break;
            }
            long resto = con.getContentLengthLong();
            long totale = resto > 0 ? gia + resto : -1;
            long letti = gia;
            try (InputStream in = con.getInputStream(); RandomAccessFile out = new RandomAccessFile(parziale, "rw")) {
                out.setLength(gia);
                out.seek(gia);
                byte[] buf = new byte[64 * 1024];
                long ultimo = 0, ultimaNotifica = 0;
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (isStopped()) throw new Exception("fermato");
                    out.write(buf, 0, n);
                    letti += n;
                    long ora = System.currentTimeMillis();
                    if (ora - ultimo > 500) {
                        ultimo = ora;
                        JSObject o = new JSObject();
                        o.put("id", id);
                        o.put("letti", letti);
                        o.put("totale", totale);
                        manda(o);
                    }
                    if (ora - ultimaNotifica > 1500) {
                        ultimaNotifica = ora;
                        try {
                            NotificationManagerCompat.from(getApplicationContext()).notify(numeroNotifica(), notifica(totale > 0 ? (int) (letti * 100 / totale) : -1));
                        } catch (SecurityException ignored) { }
                    }
                }
            }
            if (totale > 0 && letti < totale) throw new Exception("interrotto");
            if (isStopped()) throw new Exception("fermato");
            if (fine.exists()) fine.delete();
            if (!parziale.renameTo(fine)) throw new Exception("rinomina fallita");
        } finally {
            if (con != null) con.disconnect();
            // senza servizio in primo piano la notifica non la toglie nessuno
            NotificationManagerCompat.from(getApplicationContext()).cancel(numeroNotifica());
        }
    }
}
