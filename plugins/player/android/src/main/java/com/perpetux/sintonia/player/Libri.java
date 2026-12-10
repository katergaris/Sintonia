package com.perpetux.sintonia.player;

import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.provider.DocumentsContract;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Audiolibri sul telefono (modello Voice): cartelle scelte con la selezione di Android (permesso persistente),
 * scansione dell'albero, dati dei file (durata, titolo, autore, copertina dentro il file), copertine salvate.
 * Come raggruppare i file in libri lo decide l'app (tre modi di Voice), qui si elencano solo i file.
 */
final class Libri {
    private Libri() { }

    static final Set<String> AUDIO = new HashSet<>(Arrays.asList(
            "m4b", "m4a", "mp3", "ogg", "oga", "opus", "flac", "aac", "wav", "mka", "wma", "mp4"));
    private static final Set<String> IMMAGINI = new HashSet<>(Arrays.asList("jpg", "jpeg", "png", "webp"));
    private static final int MASSIMO = 20000, PROFONDITA = 8;

    static String estensione(String nome) {
        int p = nome.lastIndexOf('.');
        return p < 0 ? "" : nome.substring(p + 1).toLowerCase(Locale.ROOT);
    }

    /** Nome leggibile della cartella scelta ("primary:Audiolibri/Gialli" → "Gialli"). */
    static String nomeCartella(Uri albero) {
        String id = DocumentsContract.getTreeDocumentId(albero);
        String dopo = id.contains(":") ? id.substring(id.indexOf(':') + 1) : id;
        if (dopo.isEmpty()) return id.replace(":", "");
        return dopo.contains("/") ? dopo.substring(dopo.lastIndexOf('/') + 1) : dopo;
    }

    /** File audio e immagini sotto la cartella: { uri, nome, cart: [percorso relativo], dim, mod }. */
    static void scansiona(Context c, Uri albero, JSArray voci, JSArray immagini) {
        visita(c, albero, DocumentsContract.getTreeDocumentId(albero), new ArrayList<>(), voci, immagini, 0);
    }

    private static void visita(Context c, Uri albero, String docId, List<String> percorso, JSArray voci, JSArray immagini, int livello) {
        if (livello > PROFONDITA || voci.length() >= MASSIMO) return;
        Uri figli = DocumentsContract.buildChildDocumentsUriUsingTree(albero, docId);
        String[] col = { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE, DocumentsContract.Document.COLUMN_LAST_MODIFIED };
        List<String[]> cartelle = new ArrayList<>();
        try (Cursor cur = c.getContentResolver().query(figli, col, null, null, null)) {
            if (cur == null) return;
            while (cur.moveToNext()) {
                String id = cur.getString(0), nome = cur.getString(1), mime = cur.getString(2);
                if (nome == null || nome.startsWith(".")) continue;
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) { cartelle.add(new String[]{ id, nome }); continue; }
                String est = estensione(nome);
                boolean audio = AUDIO.contains(est) || (mime != null && mime.startsWith("audio/"));
                boolean img = IMMAGINI.contains(est);
                if (!audio && !img) continue;
                JSObject o = new JSObject();
                o.put("uri", DocumentsContract.buildDocumentUriUsingTree(albero, id).toString());
                o.put("nome", nome);
                o.put("cart", new org.json.JSONArray(percorso));
                if (audio) {
                    o.put("dim", cur.isNull(3) ? 0 : cur.getLong(3));
                    o.put("mod", cur.isNull(4) ? 0 : cur.getLong(4));
                    voci.put(o);
                    if (voci.length() >= MASSIMO) return;
                } else immagini.put(o);
            }
        }
        for (String[] d : cartelle) {
            List<String> p = new ArrayList<>(percorso);
            p.add(d[1]);
            visita(c, albero, d[0], p, voci, immagini, livello + 1);
        }
    }

    /** Durata (s), titolo, autore, album, traccia, anno; con "cop" salva l'immagine dentro il file. */
    static JSObject dati(Context c, Uri u, File cop) {
        JSObject o = new JSObject();
        MediaMetadataRetriever mr = new MediaMetadataRetriever();
        try {
            mr.setDataSource(c, u);
            String d = mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            o.put("dur", d != null ? Long.parseLong(d) / 1000.0 : 0);
            o.put("titolo", pulito(mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE)));
            String aut = pulito(mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_AUTHOR));
            if (aut.isEmpty()) aut = pulito(mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUMARTIST));
            if (aut.isEmpty()) aut = pulito(mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST));
            o.put("autore", aut);
            o.put("album", pulito(mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM)));
            o.put("traccia", pulito(mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_CD_TRACK_NUMBER)));
            o.put("anno", pulito(mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_YEAR)));
            if (cop != null && !cop.exists()) {
                byte[] pic = mr.getEmbeddedPicture();
                if (pic != null) {
                    Bitmap b = BitmapFactory.decodeByteArray(pic, 0, pic.length);
                    if (b != null && salva(b, cop)) o.put("cop", cop.getAbsolutePath());
                }
            } else if (cop != null) o.put("cop", cop.getAbsolutePath());
        } catch (Exception e) {
            o.put("errore", true);
        } finally {
            try { mr.release(); } catch (Exception ignorata) { }
        }
        return o;
    }

    private static String pulito(String s) { return s == null ? "" : s.trim(); }

    /** Immagine della cartella (cover.jpg, folder.jpg…) copiata nei file dell'app, al massimo 600 px. */
    static String copertina(Context c, Uri src, File dest) {
        try {
            BitmapFactory.Options op = new BitmapFactory.Options();
            op.inJustDecodeBounds = true;
            try (InputStream in = c.getContentResolver().openInputStream(src)) { BitmapFactory.decodeStream(in, null, op); }
            int lato = Math.max(op.outWidth, op.outHeight), campione = 1;
            while (lato / (campione * 2) >= 600) campione *= 2;
            BitmapFactory.Options op2 = new BitmapFactory.Options();
            op2.inSampleSize = campione;
            Bitmap b;
            try (InputStream in = c.getContentResolver().openInputStream(src)) { b = BitmapFactory.decodeStream(in, null, op2); }
            return b != null && salva(b, dest) ? dest.getAbsolutePath() : "";
        } catch (Exception e) {
            return "";
        }
    }

    private static boolean salva(Bitmap b, File f) {
        try {
            int lato = Math.max(b.getWidth(), b.getHeight());
            if (lato > 600) b = Bitmap.createScaledBitmap(b, b.getWidth() * 600 / lato, b.getHeight() * 600 / lato, true);
            File dir = f.getParentFile();
            if (dir != null && !dir.exists()) dir.mkdirs();
            File tmp = new File(f.getPath() + ".tmp");
            try (OutputStream out = new FileOutputStream(tmp)) { b.compress(Bitmap.CompressFormat.JPEG, 86, out); }
            return tmp.renameTo(f);
        } catch (Exception e) {
            return false;
        }
    }
}
