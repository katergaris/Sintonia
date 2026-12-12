package com.perpetux.sintonia.player;

import android.content.Context;
import android.net.Uri;
import android.os.Bundle;

import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * Libreria per Android Auto (e per chi sfoglia la sessione): l'app scrive files/auto.json, qui si costruisce l'albero
 * Coda · Novità · Scaricate · Podcast (→ puntate) · Radio · Audiolibri e si trasforma un id scelto in auto in qualcosa da suonare.
 * auto.json = { t: {coda, novita, scaricate, podcast, radio, libri} (nomi nella lingua dell'app),
 *               ep: {eid: {t, p, img, url, pos, dur}}, coda: [eid], novita: [eid], scaricate: [eid],
 *               podcast: [{id, t, img, ep: [eid]}], radio: [{id, t, url, img, hls}], libri: [{id, t, a, img, file: [{url, t}], i, pos}] }
 */
final class AutoLibreria {
    private AutoLibreria() { }

    static final String RADICE = "radice";
    private static JSONObject dati;
    private static long letto;

    static synchronized JSONObject dati(Context c) {
        File f = new File(c.getFilesDir(), "auto.json");
        if (!f.exists()) return dati = new JSONObject();
        if (dati != null && f.lastModified() == letto) return dati;
        try { dati = new JSONObject(ControlloWorker.leggiFile(f)); letto = f.lastModified(); } catch (Exception e) { dati = new JSONObject(); }
        return dati;
    }

    private static Bundle stile(int figli) {
        Bundle b = new Bundle();
        b.putInt("android.media.browse.CONTENT_STYLE_BROWSABLE_HINT", figli);
        b.putInt("android.media.browse.CONTENT_STYLE_PLAYABLE_HINT", 1);
        return b;
    }

    private static MediaItem cartella(String id, String titolo, int stileFigli, String img) {
        MediaMetadata.Builder md = new MediaMetadata.Builder().setTitle(titolo).setIsBrowsable(true).setIsPlayable(false)
                .setMediaType(MediaMetadata.MEDIA_TYPE_FOLDER_MIXED).setExtras(stile(stileFigli));
        if (img != null && !img.isEmpty()) md.setArtworkUri(Uri.parse(img));
        return new MediaItem.Builder().setMediaId(id).setMediaMetadata(md.build()).build();
    }

    static MediaItem radice() { return cartella(RADICE, "Sintonia", 1, null); }

    private static String nome(JSONObject d, String k, String predefinito) { JSONObject t = d.optJSONObject("t"); return t != null ? t.optString(k, predefinito) : predefinito; }

    static List<MediaItem> figli(Context c, String id) {
        JSONObject d = dati(c);
        List<MediaItem> l = new ArrayList<>();
        if (RADICE.equals(id)) {
            if (d.optJSONArray("coda") != null && d.optJSONArray("coda").length() > 0) l.add(cartella("coda", nome(d, "coda", "Coda"), 1, null));
            l.add(cartella("novita", nome(d, "novita", "Novità"), 1, null));
            if (d.optJSONArray("scaricate") != null && d.optJSONArray("scaricate").length() > 0) l.add(cartella("scaricate", nome(d, "scaricate", "Scaricate"), 1, null));
            l.add(cartella("podcast", nome(d, "podcast", "Podcast"), 2, null));
            if (d.optJSONArray("radio") != null && d.optJSONArray("radio").length() > 0) l.add(cartella("radio", nome(d, "radio", "Radio"), 2, null));
            if (d.optJSONArray("libri") != null && d.optJSONArray("libri").length() > 0) l.add(cartella("libri", nome(d, "libri", "Audiolibri"), 2, null));
        } else if ("coda".equals(id) || "novita".equals(id) || "scaricate".equals(id)) {
            JSONArray a = d.optJSONArray(id);
            for (int i = 0; a != null && i < a.length(); i++) { MediaItem m = puntata(c, d, a.optString(i)); if (m != null) l.add(m); }
        } else if ("podcast".equals(id)) {
            JSONArray a = d.optJSONArray("podcast");
            for (int i = 0; a != null && i < a.length(); i++) { JSONObject p = a.optJSONObject(i); if (p != null) l.add(cartella("p:" + p.optString("id"), p.optString("t"), 1, p.optString("img"))); }
        } else if (id.startsWith("p:")) {
            JSONArray a = d.optJSONArray("podcast");
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject p = a.optJSONObject(i);
                if (p == null || !id.equals("p:" + p.optString("id"))) continue;
                JSONArray e = p.optJSONArray("ep");
                for (int k = 0; e != null && k < e.length(); k++) { MediaItem m = puntata(c, d, e.optString(k)); if (m != null) l.add(m); }
            }
        } else if ("radio".equals(id)) {
            JSONArray a = d.optJSONArray("radio");
            for (int i = 0; a != null && i < a.length(); i++) { JSONObject r = a.optJSONObject(i); if (r != null) l.add(radio(r)); }
        } else if ("libri".equals(id)) {
            JSONArray a = d.optJSONArray("libri");
            for (int i = 0; a != null && i < a.length(); i++) { JSONObject b = a.optJSONObject(i); if (b != null) l.add(libro(b)); }
        }
        return l;
    }

    private static MediaItem puntata(Context c, JSONObject d, String eid) {
        JSONObject ep = d.optJSONObject("ep"), e = ep != null ? ep.optJSONObject(eid) : null;
        if (e == null) return null;
        String url = e.optString("url", "");
        MediaMetadata.Builder md = new MediaMetadata.Builder().setTitle(e.optString("t")).setArtist(e.optString("p"))
                .setIsBrowsable(false).setIsPlayable(true).setMediaType(MediaMetadata.MEDIA_TYPE_PODCAST_EPISODE);
        String img = e.optString("img", "");
        if (!img.isEmpty()) md.setArtworkUri(Uri.parse(img));
        return new MediaItem.Builder().setMediaId(eid).setUri(url.startsWith("/") ? Uri.fromFile(new File(url)) : Uri.parse(url)).setMediaMetadata(md.build()).build();
    }

    private static MediaItem radio(JSONObject r) {
        MediaItem m = PlaybackService.voceRadio(r.optString("id"), r.optString("url"), r.optString("t"), r.optString("img"), r.optBoolean("hls"));
        return m.buildUpon().setMediaMetadata(m.mediaMetadata.buildUpon().setIsBrowsable(false).setIsPlayable(true).build()).build();
    }

    private static MediaItem libro(JSONObject b) {
        MediaMetadata.Builder md = new MediaMetadata.Builder().setTitle(b.optString("t")).setArtist(b.optString("a"))
                .setIsBrowsable(false).setIsPlayable(true).setMediaType(MediaMetadata.MEDIA_TYPE_AUDIO_BOOK);
        String img = b.optString("img", "");
        if (!img.isEmpty()) md.setArtworkUri(Uri.parse(img));
        return new MediaItem.Builder().setMediaId("libro:" + b.optString("id")).setMediaMetadata(md.build()).build();
    }

    /** Elemento sfogliabile o suonabile con questo id (per onGetItem). */
    static MediaItem voce(Context c, String id) {
        if (RADICE.equals(id)) return radice();
        JSONObject d = dati(c);
        if (id.startsWith("e")) return puntata(c, d, id);
        for (String k : new String[]{ "radio", "libri" }) {
            JSONArray a = d.optJSONArray(k);
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject x = a.optJSONObject(i);
                if (x == null) continue;
                if ("radio".equals(k) && id.equals(x.optString("id"))) return radio(x);
                if ("libri".equals(k) && id.equals("libro:" + x.optString("id"))) return libro(x);
            }
        }
        return null;
    }

    /** Radio preferite, per avanti e indietro durante l'ascolto in auto. */
    static List<MediaItem> radioPreferite(Context c) {
        List<MediaItem> l = new ArrayList<>();
        JSONArray a = dati(c).optJSONArray("radio");
        for (int i = 0; a != null && i < a.length(); i++) { JSONObject r = a.optJSONObject(i); if (r != null) l.add(radio(r)); }
        return l;
    }

    /** Un libro scelto in auto: i suoi file, dal capitolo e dal punto in cui si era (posizione del servizio, se più recente). */
    static Object[] fileLibro(Context c, String bid) {
        JSONArray a = dati(c).optJSONArray("libri");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject b = a.optJSONObject(i);
            if (b == null || !bid.equals(b.optString("id"))) continue;
            List<MediaItem> l = new ArrayList<>();
            JSONArray f = b.optJSONArray("file");
            for (int k = 0; f != null && k < f.length(); k++) {
                JSONObject x = f.optJSONObject(k);
                try { x.put("id", bid + ":" + k); x.put("titolo", x.optString("t")); } catch (Exception ignorata) { }
                l.add(PlaybackService.voceLibro(x, b.optString("t"), b.optString("a"), b.optString("img")));
            }
            int indice = b.optInt("i", 0); long pos = (long) (b.optDouble("pos", 0) * 1000);
            String[] p = c.getSharedPreferences(PlaybackService.POSIZIONI, 0).getString(bid, "").split("\\|");
            if (p.length > 3) { try { pos = Long.parseLong(p[0]); indice = Integer.parseInt(p[3]); } catch (Exception ignorata) { } }
            return new Object[]{ l, Math.max(0, Math.min(indice, l.size() - 1)), pos };
        }
        return null;
    }

    /** Punto da cui riprendere una puntata: posizione salvata dal servizio, altrimenti quella dell'app. */
    static long posizione(Context c, String eid) {
        String[] p = c.getSharedPreferences(PlaybackService.POSIZIONI, 0).getString(eid, "").split("\\|");
        if (p.length > 1) { try { return Long.parseLong(p[0]); } catch (Exception ignorata) { } }
        JSONObject ep = dati(c).optJSONObject("ep"), e = ep != null ? ep.optJSONObject(eid) : null;
        return e != null ? (long) (e.optDouble("pos", 0) * 1000) : 0;
    }
}
