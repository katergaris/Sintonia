#!/usr/bin/env python3
"""File finti con capitoli per provare CapitoliFile.java sull'emulatore (solo le strutture, niente audio vero).
Uso: python3 capitoli-finti.py CARTELLA  →  cap-nero.m4b, cap-qt.m4b, cap.mp3"""
import struct, sys, os
D = sys.argv[1]; os.makedirs(D, exist_ok=True)
def box(t, *c): b = b''.join(c); return struct.pack('>I', 8 + len(b)) + t + b
def full(t, v, *c): return box(t, struct.pack('>I', v << 24), *c)
ftyp = box(b'ftyp', b'M4B ', struct.pack('>I', 0), b'M4B mp42isom')
# 1) capitoli Nero: moov/udta/chpl (versione 1, inizi in 100 ns)
nomi = [('Apertura', 0), ('Seconda parte', 90.5), ('Finale', 300)]
chpl = struct.pack('>B3xI', 1, 0) + bytes([len(nomi)]) + b''.join(struct.pack('>Q', int(t * 1e7)) + bytes([len(n.encode())]) + n.encode() for n, t in nomi)
open(os.path.join(D, 'cap-nero.m4b'), 'wb').write(ftyp + box(b'moov', box(b'udta', box(b'chpl', chpl))))
# 2) traccia capitoli QuickTime: trak 1 (audio) con tref/chap → trak 2 (testo); campioni in mdat
testi = [('Inizio', 60000), ('Àncora', 120000), ('Coda', 30000)]  # durata in ms (timescale 1000)
campioni = [struct.pack('>H', len(n.encode())) + n.encode() for n, _ in testi]
mdat_dati = b''.join(campioni)
inizio_mdat = len(ftyp) + 8
offs, o = [], inizio_mdat
for c in campioni: offs.append(o); o += len(c)
tkhd = lambda i: full(b'tkhd', 0, struct.pack('>IIII', 0, 0, i, 0), b'\0' * 64)
trak1 = box(b'trak', tkhd(1), box(b'tref', box(b'chap', struct.pack('>I', 2))))
stts = full(b'stts', 0, struct.pack('>I', len(testi)), b''.join(struct.pack('>II', 1, d) for _, d in testi))
stsz = full(b'stsz', 0, struct.pack('>II', 0, len(campioni)), b''.join(struct.pack('>I', len(c)) for c in campioni))
stsc = full(b'stsc', 0, struct.pack('>I', 1), struct.pack('>III', 1, 1, 1))
stco = full(b'stco', 0, struct.pack('>I', len(offs)), b''.join(struct.pack('>I', x) for x in offs))
mdhd = full(b'mdhd', 0, struct.pack('>IIII', 0, 0, 1000, 210000), b'\0' * 4)
trak2 = box(b'trak', tkhd(2), box(b'mdia', mdhd, box(b'minf', box(b'stbl', stts, stsz, stsc, stco))))
open(os.path.join(D, 'cap-qt.m4b'), 'wb').write(ftyp + box(b'mdat', mdat_dati) + box(b'moov', trak1, trak2))
# 3) mp3 con ID3v2.3 CHAP (+ TIT2 in UTF-8 e UTF-16)
def fr(i, b): return i + struct.pack('>IH', len(b), 0) + b
def chap(eid, a, z, tit, cod):
    t = (b'\x03' + tit.encode()) if cod == 3 else (b'\x01' + b'\xff\xfe' + tit.encode('utf-16-le'))
    return fr(b'CHAP', eid + b'\0' + struct.pack('>IIII', a, z, 0xFFFFFFFF, 0xFFFFFFFF) + fr(b'TIT2', t))
frames = chap(b'c2', 45000, 99000, 'Secondo', 3) + chap(b'c1', 0, 45000, 'Primo', 1) + chap(b'c3', 99000, 150000, 'Terzo è qui', 3)
def sicuro(n): return bytes([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f])
open(os.path.join(D, 'cap.mp3'), 'wb').write(b'ID3\x03\x00\x00' + sicuro(len(frames)) + frames + b'\xff\xfb\x90\x00' + b'\0' * 400)
print('ok')
