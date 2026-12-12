package com.perpetux.sintonia.player;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.widget.RemoteViews;

import androidx.annotation.NonNull;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;

import com.google.common.util.concurrent.ListenableFuture;

import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Widget del mini lettore (4×1; WidgetLettoreGrande = 4×2): copertina, titolo, salto indietro, play/pausa, salto avanti.
 * Il servizio scrive titolo, sottotitolo, copertina e stato in "sintonia-widget" e chiama aggiorna(); i tocchi arrivano qui
 * e passano al lettore con un MediaController (che avvia il servizio se serve). La copertina in rete si scarica in background.
 */
public class WidgetLettore extends AppWidgetProvider {
    static final String PREF = "sintonia-widget", AZIONE = "com.perpetux.sintonia.WIDGET";
    private static final ExecutorService rete = Executors.newSingleThreadExecutor();
    private static String copUrl;
    private static Bitmap copBmp;

    protected int layout() { return R.layout.widget_lettore; }
    protected int dimCop() { return 144; }

    @Override
    public void onUpdate(@NonNull Context c, @NonNull AppWidgetManager m, @NonNull int[] ids) { disegna(c, m, ids, layout(), getClass(), dimCop()); }

    /** Dal servizio: nuovo titolo o nuovo stato. */
    static void aggiorna(Context c, String titolo, String sotto, String img, boolean suona) {
        SharedPreferences sp = c.getSharedPreferences(PREF, 0);
        if (titolo.equals(sp.getString("titolo", "")) && sotto.equals(sp.getString("sotto", "")) && img.equals(sp.getString("img", "")) && suona == sp.getBoolean("suona", false)) return;
        sp.edit().putString("titolo", titolo).putString("sotto", sotto).putString("img", img).putBoolean("suona", suona).apply();
        ridisegna(c);
    }

    static void ridisegna(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        disegna(c, m, m.getAppWidgetIds(new ComponentName(c, WidgetLettore.class)), R.layout.widget_lettore, WidgetLettore.class, 144);
        disegna(c, m, m.getAppWidgetIds(new ComponentName(c, WidgetLettoreGrande.class)), R.layout.widget_lettore_grande, WidgetLettoreGrande.class, 288);
    }

    private static PendingIntent comando(Context c, Class<?> cl, String cmd, int k) {
        Intent i = new Intent(c, cl).setAction(AZIONE).putExtra("cmd", cmd);
        return PendingIntent.getBroadcast(c, k, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static void disegna(Context c, AppWidgetManager m, int[] ids, int lay, Class<?> cl, int dim) {
        if (ids == null || ids.length == 0) return;
        SharedPreferences sp = c.getSharedPreferences(PREF, 0);
        RemoteViews v = new RemoteViews(c.getPackageName(), lay);
        String tit = sp.getString("titolo", "");
        v.setTextViewText(R.id.w_tit, tit.isEmpty() ? "Sintonia" : tit);
        v.setTextViewText(R.id.w_sotto, sp.getString("sotto", ""));
        v.setImageViewResource(R.id.w_pp, sp.getBoolean("suona", false) ? R.drawable.ic_w_pausa : R.drawable.ic_w_play);
        Bitmap b = copertina(c, sp.getString("img", ""), dim);
        if (b != null) v.setImageViewBitmap(R.id.w_cop, b); else v.setImageViewResource(R.id.w_cop, R.drawable.ic_sintonia_notifica);
        Intent apri = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (apri != null) v.setOnClickPendingIntent(R.id.w_tutto, PendingIntent.getActivity(c, 0, apri, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        v.setOnClickPendingIntent(R.id.w_pp, comando(c, cl, "pp", 1));
        v.setOnClickPendingIntent(R.id.w_ind, comando(c, cl, "indietro", 2));
        v.setOnClickPendingIntent(R.id.w_av, comando(c, cl, "avanti", 3));
        m.updateAppWidget(ids, v);
    }

    /** Copertina: file sul telefono subito; dalla rete in background, poi si ridisegna. */
    private static Bitmap copertina(Context c, String img, int dim) {
        if (img == null || img.isEmpty()) return null;
        if (img.equals(copUrl) && copBmp != null) return copBmp;
        if (img.startsWith("http")) {
            final String u = img;
            rete.submit(() -> {
                try {
                    HttpURLConnection con = (HttpURLConnection) new URL(u).openConnection();
                    con.setConnectTimeout(10000); con.setReadTimeout(15000);
                    Bitmap b;
                    try (InputStream in = con.getInputStream()) { b = BitmapFactory.decodeStream(in); }
                    if (b != null) { copUrl = u; copBmp = scala(b, 288); new Handler(Looper.getMainLooper()).post(() -> ridisegna(c)); }
                } catch (Exception ignorata) { }
            });
            return null;
        }
        try {
            Bitmap b;
            if (img.startsWith("content:")) { try (InputStream in = c.getContentResolver().openInputStream(Uri.parse(img))) { b = BitmapFactory.decodeStream(in); } }
            else b = BitmapFactory.decodeFile(img.startsWith("file:") ? Uri.parse(img).getPath() : img);
            if (b != null) { copUrl = img; copBmp = scala(b, 288); }
            return copBmp;
        } catch (Exception e) { return null; }
    }

    private static Bitmap scala(Bitmap b, int lato) {
        int l = Math.min(b.getWidth(), b.getHeight());
        Bitmap q = Bitmap.createBitmap(b, (b.getWidth() - l) / 2, (b.getHeight() - l) / 2, l, l);
        return l > lato ? Bitmap.createScaledBitmap(q, lato, lato, true) : q;
    }

    /** Tocchi: play/pausa, indietro, avanti (precedente/successivo diventano salti, come dalle cuffie). */
    @Override
    public void onReceive(@NonNull Context c, @NonNull Intent i) {
        super.onReceive(c, i);
        if (!AZIONE.equals(i.getAction())) return;
        String cmd = i.getStringExtra("cmd");
        PendingResult fine = goAsync();
        Context app = c.getApplicationContext();
        ListenableFuture<MediaController> f = new MediaController.Builder(app, new SessionToken(app, new ComponentName(app, PlaybackService.class))).buildAsync();
        f.addListener(() -> {
            try {
                MediaController ctl = f.get();
                if (ctl.getMediaItemCount() == 0) {
                    Intent apri = app.getPackageManager().getLaunchIntentForPackage(app.getPackageName());
                    if (apri != null) { apri.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); app.startActivity(apri); }
                } else if ("pp".equals(cmd)) { if (ctl.isPlaying()) ctl.pause(); else { ctl.prepare(); ctl.play(); } }
                else if ("indietro".equals(cmd)) ctl.seekToPrevious();
                else if ("avanti".equals(cmd)) ctl.seekToNext();
                new Handler(Looper.getMainLooper()).postDelayed(() -> { ctl.release(); fine.finish(); }, 800);
            } catch (Exception e) { fine.finish(); }
        }, androidx.core.content.ContextCompat.getMainExecutor(app));
    }
}
