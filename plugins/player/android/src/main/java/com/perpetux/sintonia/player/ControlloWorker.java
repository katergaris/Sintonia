package com.perpetux.sintonia.player;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.util.Xml;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;
import org.xmlpull.v1.XmlPullParser;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Controllo periodico (anche ad app chiusa) delle puntate nuove dei podcast con il campanello acceso.
 * Legge files/avvisi.json (scritto dall'app) e ricorda le puntate già notificate in files/avvisi-visti.json.
 */
public class ControlloWorker extends Worker {

    static final String CANALE = "nuove_puntate";

    public ControlloWorker(@NonNull Context context, @NonNull WorkerParameters params) { super(context, params); }

    static String leggiFile(File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) f.length()];
            int letti = 0, n;
            while (letti < b.length && (n = in.read(b, letti, b.length - letti)) > 0) letti += n;
            return new String(b, 0, letti, StandardCharsets.UTF_8);
        }
    }

    static void scriviFile(File f, String testo) throws Exception {
        File tmp = new File(f.getPath() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(testo.getBytes(StandardCharsets.UTF_8)); }
        if (!tmp.renameTo(f)) throw new Exception("rinomina");
    }

    private static InputStream apri(String indirizzo) throws Exception { return apri(indirizzo, null); }

    /** Con `cache` (SharedPreferences) la richiesta è condizionale: feed non cambiato = 304 = null, senza scaricarlo. */
    private static InputStream apri(String indirizzo, android.content.SharedPreferences cache) throws Exception {
        String u = indirizzo;
        for (int salti = 0; salti < 8; salti++) {
            HttpURLConnection con = (HttpURLConnection) new URL(u).openConnection();
            con.setInstanceFollowRedirects(false);
            con.setConnectTimeout(15000);
            con.setReadTimeout(20000);
            con.setRequestProperty("User-Agent", "Sintonia/1.0 (Android; podcast)");
            if (cache != null) {
                String et = cache.getString("e|" + indirizzo, null), lm = cache.getString("m|" + indirizzo, null);
                if (et != null) con.setRequestProperty("If-None-Match", et);
                if (lm != null) con.setRequestProperty("If-Modified-Since", lm);
            }
            int code = con.getResponseCode();
            if (code == 304) { con.disconnect(); return null; }
            if (code >= 300 && code < 400) {
                String dove = con.getHeaderField("Location");
                con.disconnect();
                u = new URL(new URL(u), dove).toString();
                continue;
            }
            if (code != 200) { con.disconnect(); throw new Exception("HTTP " + code); }
            if (cache != null) {
                String et = con.getHeaderField("ETag"), lm = con.getHeaderField("Last-Modified");
                android.content.SharedPreferences.Editor ed = cache.edit();
                if (et != null) ed.putString("e|" + indirizzo, et); else ed.remove("e|" + indirizzo);
                if (lm != null) ed.putString("m|" + indirizzo, lm); else ed.remove("m|" + indirizzo);
                ed.apply();
            }
            return con.getInputStream();
        }
        throw new Exception("troppi rimandi");
    }

    static class Uscita { String guid, titolo; long data; }

    /** Le 30 puntate più recenti del feed, in qualunque ordine le elenchi (senza data: le prime dell'elenco). */
    static List<Uscita> leggiFeed(String url) throws Exception { return leggiFeed(url, null); }

    /** Con `cache`: null se il feed non è cambiato dall'ultimo controllo. */
    static List<Uscita> leggiFeed(String url, android.content.SharedPreferences cache) throws Exception {
        List<Uscita> l = new ArrayList<>();
        try (InputStream in = apri(url, cache)) {
            if (in == null) return null;
            XmlPullParser x = Xml.newPullParser();
            x.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false);
            x.setInput(in, null);
            Uscita cor = null;
            String tag = null;
            int ev;
            while ((ev = x.next()) != XmlPullParser.END_DOCUMENT) {
                if (ev == XmlPullParser.START_TAG) {
                    tag = x.getName();
                    if ("item".equals(tag)) cor = new Uscita();
                    else if (cor != null && "enclosure".equals(tag) && cor.guid == null) cor.guid = x.getAttributeValue(null, "url");
                } else if (ev == XmlPullParser.TEXT && cor != null && tag != null) {
                    String t = x.getText().trim();
                    if (t.isEmpty()) continue;
                    if ("title".equals(tag) && cor.titolo == null)
                        cor.titolo = t.contains("&") ? androidx.core.text.HtmlCompat.fromHtml(t, androidx.core.text.HtmlCompat.FROM_HTML_MODE_LEGACY).toString() : t;
                    else if ("guid".equals(tag)) cor.guid = t;
                    else if ("pubDate".equals(tag)) cor.data = data(t);
                } else if (ev == XmlPullParser.END_TAG) {
                    if ("item".equals(x.getName()) && cor != null) { if (cor.guid != null) l.add(cor); cor = null; }
                    tag = null;
                }
            }
        }
        l.sort((a, b) -> Long.compare(b.data, a.data));
        return l.size() > 30 ? new ArrayList<>(l.subList(0, 30)) : l;
    }

    static long data(String s) {
        String[] formati = {"EEE, dd MMM yyyy HH:mm:ss Z", "EEE, d MMM yyyy HH:mm:ss Z", "dd MMM yyyy HH:mm:ss Z", "EEE, dd MMM yyyy HH:mm:ss zzz", "EEE, dd MMM yyyy HH:mm Z"};
        for (String f : formati) {
            try { return new SimpleDateFormat(f, Locale.US).parse(s.trim()).getTime(); } catch (Exception ignored) { }
        }
        return 0;
    }

    /** Testo nella lingua dell'app (scritto dall'interfaccia). */
    static String testo(Context c, String k, String italiano) { return c.getSharedPreferences("sintonia-testi", 0).getString(k, italiano); }

    static void creaCanale(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CANALE, testo(c, "canale", "Puntate nuove"), NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription(testo(c, "descrizione", "Avvisi quando esce una puntata dei podcast con il campanello acceso"));
            c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
    }

    private PendingIntent intento(Context c, String pid, String guid, String azione, int codice) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (i == null) i = new Intent();
        i.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        i.putExtra("sintonia_pid", pid);
        i.putExtra("sintonia_guid", guid);
        i.putExtra("sintonia_azione", azione);
        return PendingIntent.getActivity(c, codice, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        File conf = new File(c.getFilesDir(), "avvisi.json");
        File visti = new File(c.getFilesDir(), "avvisi-visti.json");
        if (!conf.exists()) return Result.success();
        try {
            JSONObject cfg = new JSONObject(leggiFile(conf));
            JSONArray pod = cfg.optJSONArray("podcast");
            if (pod == null || pod.length() == 0) return Result.success();
            JSONObject giaVisti = visti.exists() ? new JSONObject(leggiFile(visti)) : new JSONObject();
            creaCanale(c);
            // senza permesso non si segna niente come già notificato: l'avviso arriva quando il permesso torna
            if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) return Result.success();
            for (int i = 0; i < pod.length(); i++) {
                JSONObject p = pod.getJSONObject(i);
                String pid = p.getString("id");
                try {
                    Set<String> noti = new HashSet<>();
                    JSONArray g = p.optJSONArray("guid");
                    if (g != null) for (int j = 0; j < g.length(); j++) noti.add(g.getString(j));
                    JSONArray gv = giaVisti.optJSONArray(pid);
                    if (gv != null) for (int j = 0; j < gv.length(); j++) noti.add(gv.getString(j));
                    long dal = p.optLong("dal", 0) - 86400000L;
                    List<Uscita> uscite = leggiFeed(p.getString("url"), c.getSharedPreferences("sintonia-feed-cache", 0));
                    if (uscite == null) continue; // feed non cambiato: niente da notificare
                    JSONArray nuovi = gv != null ? gv : new JSONArray();
                    for (Uscita u : uscite) {
                        if (noti.contains(u.guid)) continue;
                        if (u.data != 0 && u.data < dal) continue;
                        nuovi.put(u.guid);
                        int id = (pid + u.guid).hashCode();
                        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CANALE)
                                .setSmallIcon(R.drawable.ic_sintonia_notifica)
                                .setContentTitle(p.optString("titolo", testo(c, "nuova", "Puntata nuova")))
                                .setContentText(u.titolo != null ? u.titolo : testo(c, "nuova", "Puntata nuova"))
                                .setStyle(new NotificationCompat.BigTextStyle().bigText(u.titolo))
                                .setColor(0xFFE2531F)
                                .setAutoCancel(true)
                                .setGroup("sintonia_nuove")
                                .setContentIntent(intento(c, pid, u.guid, "apri", id))
                                .addAction(0, testo(c, "ascolta", "Ascolta"), intento(c, pid, u.guid, "ascolta", id + 1));
                        String cop = p.optString("cop", "");
                        if (!cop.isEmpty() && new File(cop).exists()) {
                            Bitmap bm = BitmapFactory.decodeFile(cop);
                            if (bm != null) b.setLargeIcon(bm);
                        }
                        try { NotificationManagerCompat.from(c).notify(id, b.build()); } catch (SecurityException ignored) { }
                    }
                    // si ricordano al massimo le ultime 200 per podcast
                    while (nuovi.length() > 200) nuovi.remove(0);
                    giaVisti.put(pid, nuovi);
                } catch (Exception e) {
                    // un feed che non risponde non ferma gli altri; la prossima volta si rilegge intero
                    String u = p.optString("url", "");
                    c.getSharedPreferences("sintonia-feed-cache", 0).edit().remove("e|" + u).remove("m|" + u).apply();
                }
            }
            scriviFile(visti, giaVisti.toString());
            return Result.success();
        } catch (Exception e) {
            return Result.retry();
        }
    }
}
