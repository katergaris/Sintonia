package com.perpetux.sintonia.player;

import android.content.Context;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.FileInputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Capitoli scritti dentro i file degli audiolibri (Media3 non li legge per gli MP4):
 * - MP4/M4B: traccia dei capitoli QuickTime (trak di testo indicata da tref/chap) oppure capitoli Nero (moov/udta/chpl);
 * - MP3: frame ID3v2 CHAP con il titolo in TIT2.
 * Risultato: [{t: inizio in secondi, n: titolo}], vuoto se il file non ne ha (o ne ha uno solo).
 */
final class CapitoliFile {
    private CapitoliFile() { }

    private static final int MASSIMO_MOOV = 48 * 1024 * 1024;

    static JSONArray leggi(Context c, Uri u, String nome) {
        String est = Libri.estensione(nome == null ? "" : nome);
        try (ParcelFileDescriptor pfd = c.getContentResolver().openFileDescriptor(u, "r")) {
            if (pfd == null) return new JSONArray();
            try (FileInputStream in = new FileInputStream(pfd.getFileDescriptor()); FileChannel ch = in.getChannel()) {
                List<double[]> t = new ArrayList<>();
                List<String> n = new ArrayList<>();
                if (est.equals("mp3")) id3(ch, t, n);
                else if (est.equals("m4b") || est.equals("m4a") || est.equals("mp4") || est.equals("aac")) mp4(ch, t, n);
                JSONArray r = new JSONArray();
                if (t.size() < 2) return r;
                for (int i = 0; i < t.size(); i++) {
                    JSONObject o = new JSONObject();
                    o.put("t", Math.round(t.get(i)[0] * 1000) / 1000.0);
                    o.put("n", n.get(i).trim().isEmpty() ? "" : n.get(i).trim());
                    r.put(o);
                }
                return r;
            }
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static ByteBuffer leggiDa(FileChannel ch, long pos, int quanti) throws Exception {
        ByteBuffer b = ByteBuffer.allocate(quanti);
        while (b.hasRemaining()) { int k = ch.read(b, pos + b.position()); if (k < 0) break; }
        b.flip();
        return b;
    }

    // ---------------- MP4 ----------------

    private static void mp4(FileChannel ch, List<double[]> t, List<String> n) throws Exception {
        long pos = 0, fine = ch.size();
        while (pos + 8 <= fine) {
            ByteBuffer h = leggiDa(ch, pos, 16);
            if (h.remaining() < 8) return;
            long dim = h.getInt() & 0xFFFFFFFFL;
            String tipo = tipo(h);
            int testa = 8;
            if (dim == 1) { dim = h.getLong(); testa = 16; } else if (dim == 0) dim = fine - pos;
            if (dim < testa) return;
            if (tipo.equals("moov")) {
                if (dim > MASSIMO_MOOV) return;
                ByteBuffer moov = leggiDa(ch, pos + testa, (int) (dim - testa));
                if (!quicktime(ch, moov, t, n)) { t.clear(); n.clear(); nero(moov, t, n); }
                return;
            }
            pos += dim;
        }
    }

    private static String tipo(ByteBuffer b) {
        byte[] x = new byte[4]; b.get(x);
        return new String(x, StandardCharsets.ISO_8859_1);
    }

    /** Figli diretti di un contenitore: [inizio del contenuto, fine, tipo] relativi al buffer. */
    private static List<Object[]> figli(ByteBuffer b, int da, int a) {
        List<Object[]> l = new ArrayList<>();
        int p = da;
        while (p + 8 <= a) {
            long dim = b.getInt(p) & 0xFFFFFFFFL;
            byte[] x = new byte[4];
            for (int k = 0; k < 4; k++) x[k] = b.get(p + 4 + k);
            int testa = 8;
            if (dim == 1) { dim = b.getLong(p + 8); testa = 16; } else if (dim == 0) dim = a - p;
            if (dim < testa || p + dim > a) break;
            l.add(new Object[]{ p + testa, (int) (p + dim), new String(x, StandardCharsets.ISO_8859_1) });
            p += (int) dim;
        }
        return l;
    }

    private static Object[] figlio(ByteBuffer b, int da, int a, String tipo) {
        for (Object[] f : figli(b, da, a)) if (tipo.equals(f[2])) return f;
        return null;
    }

    /** Capitoli Nero: moov/udta/chpl, inizi in unità di 100 ns. */
    private static void nero(ByteBuffer m, List<double[]> t, List<String> n) {
        Object[] udta = figlio(m, 0, m.limit(), "udta");
        if (udta == null) return;
        Object[] chpl = figlio(m, (int) udta[0], (int) udta[1], "chpl");
        if (chpl == null) return;
        int p = (int) chpl[0], a = (int) chpl[1];
        int versione = m.get(p) & 0xFF;
        p += 4;
        if (versione > 0) p += 4;
        if (p >= a) return;
        int quanti = m.get(p++) & 0xFF;
        for (int i = 0; i < quanti && p + 9 <= a; i++) {
            long inizio = m.getLong(p); p += 8;
            int l = m.get(p++) & 0xFF;
            if (p + l > a) break;
            byte[] s = new byte[l];
            for (int k = 0; k < l; k++) s[k] = m.get(p + k);
            p += l;
            t.add(new double[]{ inizio / 10_000_000.0 });
            n.add(new String(s, StandardCharsets.UTF_8));
        }
    }

    /** Traccia dei capitoli QuickTime: la trak audio indica con tref/chap l'id della traccia di testo coi titoli. */
    private static boolean quicktime(FileChannel ch, ByteBuffer m, List<double[]> t, List<String> n) throws Exception {
        List<Object[]> trak = new ArrayList<>();
        for (Object[] f : figli(m, 0, m.limit())) if ("trak".equals(f[2])) trak.add(f);
        long idCap = -1;
        for (Object[] tr : trak) {
            Object[] tref = figlio(m, (int) tr[0], (int) tr[1], "tref");
            if (tref == null) continue;
            Object[] chap = figlio(m, (int) tref[0], (int) tref[1], "chap");
            if (chap != null && (int) chap[1] - (int) chap[0] >= 4) { idCap = m.getInt((int) chap[0]) & 0xFFFFFFFFL; break; }
        }
        if (idCap < 0) return false;
        for (Object[] tr : trak) {
            Object[] tkhd = figlio(m, (int) tr[0], (int) tr[1], "tkhd");
            if (tkhd == null) continue;
            int p = (int) tkhd[0], v = m.get(p) & 0xFF;
            long id = m.getInt(p + (v == 1 ? 20 : 12)) & 0xFFFFFFFFL;
            if (id != idCap) continue;
            Object[] mdia = figlio(m, (int) tr[0], (int) tr[1], "mdia");
            if (mdia == null) return false;
            Object[] mdhd = figlio(m, (int) mdia[0], (int) mdia[1], "mdhd");
            Object[] minf = figlio(m, (int) mdia[0], (int) mdia[1], "minf");
            if (mdhd == null || minf == null) return false;
            int q = (int) mdhd[0], vm = m.get(q) & 0xFF;
            long scala = m.getInt(q + (vm == 1 ? 20 : 12)) & 0xFFFFFFFFL;
            Object[] stbl = figlio(m, (int) minf[0], (int) minf[1], "stbl");
            if (stbl == null || scala == 0) return false;
            int s0 = (int) stbl[0], s1 = (int) stbl[1];
            Object[] stts = figlio(m, s0, s1, "stts"), stsz = figlio(m, s0, s1, "stsz"), stsc = figlio(m, s0, s1, "stsc");
            Object[] stco = figlio(m, s0, s1, "stco"), co64 = figlio(m, s0, s1, "co64");
            if (stts == null || stsz == null || stsc == null || (stco == null && co64 == null)) return false;
            // durate dei campioni
            List<Long> durate = new ArrayList<>();
            int p1 = (int) stts[0] + 4, e1 = m.getInt(p1); p1 += 4;
            for (int i = 0; i < e1; i++) { long cnt = m.getInt(p1) & 0xFFFFFFFFL, d = m.getInt(p1 + 4) & 0xFFFFFFFFL; p1 += 8; for (long k = 0; k < cnt && durate.size() < 2000; k++) durate.add(d); }
            // dimensioni
            int p2 = (int) stsz[0] + 4; long uguale = m.getInt(p2) & 0xFFFFFFFFL; int nc = m.getInt(p2 + 4); p2 += 8;
            int quanti = Math.min(nc, Math.min(durate.size(), 2000));
            long[] dim = new long[quanti];
            for (int i = 0; i < quanti; i++) dim[i] = uguale != 0 ? uguale : m.getInt(p2 + i * 4) & 0xFFFFFFFFL;
            // blocchi
            List<Long> blocchi = new ArrayList<>();
            if (stco != null) { int p3 = (int) stco[0] + 4, e3 = m.getInt(p3); p3 += 4; for (int i = 0; i < e3; i++) blocchi.add(m.getInt(p3 + i * 4) & 0xFFFFFFFFL); }
            else { int p3 = (int) co64[0] + 4, e3 = m.getInt(p3); p3 += 4; for (int i = 0; i < e3; i++) blocchi.add(m.getLong(p3 + i * 8)); }
            int p4 = (int) stsc[0] + 4, e4 = m.getInt(p4); p4 += 4;
            long[][] reg = new long[e4][2];
            for (int i = 0; i < e4; i++) { reg[i][0] = m.getInt(p4 + i * 12) & 0xFFFFFFFFL; reg[i][1] = m.getInt(p4 + i * 12 + 4) & 0xFFFFFFFFL; }
            // posizione di ogni campione nel file
            long[] off = new long[quanti];
            int camp = 0;
            for (int b = 0; b < blocchi.size() && camp < quanti; b++) {
                long perBlocco = 1;
                for (long[] r : reg) if (r[0] <= b + 1) perBlocco = r[1];
                long o = blocchi.get(b);
                for (long k = 0; k < perBlocco && camp < quanti; k++) { off[camp] = o; o += dim[camp]; camp++; }
            }
            long tempo = 0;
            for (int i = 0; i < quanti; i++) {
                String titolo = "";
                if (dim[i] >= 2 && dim[i] < 4096) {
                    ByteBuffer x = leggiDa(ch, off[i], (int) dim[i]);
                    int l = Math.min(x.getShort(0) & 0xFFFF, x.limit() - 2);
                    byte[] s = new byte[Math.max(0, l)];
                    for (int k = 0; k < s.length; k++) s[k] = x.get(2 + k);
                    titolo = s.length >= 2 && (s[0] & 0xFF) == 0xFE && (s[1] & 0xFF) == 0xFF ? new String(s, 2, s.length - 2, StandardCharsets.UTF_16BE)
                            : s.length >= 2 && (s[0] & 0xFF) == 0xFF && (s[1] & 0xFF) == 0xFE ? new String(s, 2, s.length - 2, StandardCharsets.UTF_16LE)
                            : new String(s, StandardCharsets.UTF_8);
                }
                t.add(new double[]{ tempo / (double) scala });
                n.add(titolo);
                tempo += durate.get(i);
            }
            return t.size() >= 2;
        }
        return false;
    }

    // ---------------- MP3: ID3v2 CHAP ----------------

    private static int sicuro(ByteBuffer b, int p) { return (b.get(p) & 0x7F) << 21 | (b.get(p + 1) & 0x7F) << 14 | (b.get(p + 2) & 0x7F) << 7 | (b.get(p + 3) & 0x7F); }

    private static void id3(FileChannel ch, List<double[]> t, List<String> n) throws Exception {
        ByteBuffer h = leggiDa(ch, 0, 10);
        if (h.remaining() < 10 || h.get(0) != 'I' || h.get(1) != 'D' || h.get(2) != '3') return;
        int ver = h.get(3) & 0xFF, tot = sicuro(h, 6);
        if (tot <= 0 || tot > 32 * 1024 * 1024) return;
        ByteBuffer b = leggiDa(ch, 10, tot);
        int p = 0;
        if ((h.get(5) & 0x40) != 0 && b.limit() >= 4) p += ver == 4 ? sicuro(b, 0) : (b.getInt(0) + 4); // intestazione estesa
        List<Object[]> capi = new ArrayList<>();
        while (p + 10 <= b.limit()) {
            if (b.get(p) == 0) break;
            byte[] id = new byte[4]; for (int k = 0; k < 4; k++) id[k] = b.get(p + k);
            int dim = ver == 4 ? sicuro(b, p + 4) : b.getInt(p + 4);
            if (dim <= 0 || p + 10 + dim > b.limit()) break;
            if ("CHAP".equals(new String(id, StandardCharsets.ISO_8859_1))) {
                int q = p + 10, fine = q + dim;
                while (q < fine && b.get(q) != 0) q++;
                q++;
                if (q + 16 <= fine) {
                    long inizio = b.getInt(q) & 0xFFFFFFFFL;
                    q += 16;
                    String titolo = "";
                    while (q + 10 <= fine) { // sotto-frame
                        byte[] sid = new byte[4]; for (int k = 0; k < 4; k++) sid[k] = b.get(q + k);
                        int sd = ver == 4 ? sicuro(b, q + 4) : b.getInt(q + 4);
                        if (sd <= 0 || q + 10 + sd > fine) break;
                        if ("TIT2".equals(new String(sid, StandardCharsets.ISO_8859_1))) titolo = testoId3(b, q + 10, sd);
                        q += 10 + sd;
                    }
                    capi.add(new Object[]{ inizio, titolo });
                }
            }
            p += 10 + dim;
        }
        capi.sort((x, y) -> Long.compare((long) x[0], (long) y[0]));
        for (Object[] c : capi) { t.add(new double[]{ (long) c[0] / 1000.0 }); n.add((String) c[1]); }
    }

    private static String testoId3(ByteBuffer b, int p, int dim) {
        int cod = b.get(p) & 0xFF;
        byte[] s = new byte[dim - 1];
        for (int k = 0; k < s.length; k++) s[k] = b.get(p + 1 + k);
        String r = cod == 1 ? new String(s, StandardCharsets.UTF_16) : cod == 2 ? new String(s, StandardCharsets.UTF_16BE)
                : cod == 3 ? new String(s, StandardCharsets.UTF_8) : new String(s, StandardCharsets.ISO_8859_1);
        int z = r.indexOf('\u0000');
        return z >= 0 ? r.substring(0, z) : r;
    }
}
