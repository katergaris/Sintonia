// Feed, audio (con richieste parziali, lento o interrotto), radio ICY finta e catalogo radio. Comandi: /cmd?chiave=valore
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const D = path.resolve('dati'), st = { lento: 0, nuova: 0, radioGiu: 0, audioGiu: 0, radioConn: 0 };
const mp3 = fs.readFileSync(D + '/lungo.mp3');
const feed = (n, audio, ordine) => {
  let l = []; for (let i = 1; i <= 40; i++) l.push(i);
  if (st.nuova) l.push(41);
  if (ordine !== 'vecchie') l.reverse();
  return `<?xml version="1.0"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>${n}</title><itunes:image href="http://127.0.0.1:8765/cop/${n}.png"/><itunes:author>Utente A</itunes:author><description>Podcast finto ${n}</description>` +
    l.map(i => `<item><title>${n}: puntata ${i}</title><guid>${n}-${i}</guid><pubDate>${new Date(i === 41 ? Date.now() : Date.UTC(2026, 9, 1) + i * 864e5).toUTCString()}</pubDate><enclosure url="http://127.0.0.1:8765/audio/${audio}?n=${i}" type="audio/mpeg" length="${mp3.length}"/><itunes:duration>600</itunes:duration><description>&lt;p&gt;Note ${i}. 00:30 Tema &lt;a href="https://example.com"&gt;Sito&lt;/a&gt;&lt;/p&gt;</description></item>`).join('') + '</channel></rss>';
};
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), p = u.pathname; r.setHeader('access-control-allow-origin', '*');
  console.log(q.method, q.url, q.headers.range || '');
  if (p === '/cmd') { for (const [k, v] of u.searchParams) st[k] = +v; r.end(JSON.stringify(st)); return; }
  if (p.startsWith('/feed/')) { const n = decodeURIComponent(p.slice(6)); r.setHeader('content-type', 'application/rss+xml'); r.end(feed(n, n === 'Capitoli' ? 'capitoli.mp3' : 'lungo.mp3', n === 'Serie' ? 'vecchie' : '')); return; }
  if (p.startsWith('/radio/')) {
    if (st.radioGiu) { r.statusCode = 503; r.end(); return; }
    st.radioConn++; const ICY = 16000, meta = q.headers['icy-metadata'] === '1';
    r.writeHead(200, meta ? { 'content-type': 'audio/mpeg', 'icy-name': p.slice(7), 'icy-metaint': ICY } : { 'content-type': 'audio/mpeg' });
    let pos = 4096, t = 0;
    const g = setInterval(() => {
      if (st.radioGiu) { clearInterval(g); r.destroy(); return; }
      const pezzo = Buffer.alloc(ICY); for (let i = 0; i < ICY; i++) pezzo[i] = mp3[4096 + (pos++ % (mp3.length - 8192))];
      r.write(pezzo);
      if (meta) { const s = Buffer.from(`StreamTitle='Artista ${p.slice(7)} - Brano ${1 + Math.floor(t++ / 8)}';`), n = Math.ceil(s.length / 16), b = Buffer.alloc(1 + n * 16); b[0] = n; s.copy(b, 1); r.write(b); }
    }, 1500);
    q.on('close', () => clearInterval(g)); return;
  }
  // MusicBrainz, Cover Art Archive e iTunes finti per la correzione dei dati della musica
  if (p.startsWith('/mb/')) {
    r.setHeader('content-type', 'application/json');
    const rel = n => ({ id: 'r' + n, title: 'Album ' + n, date: '2020-05-01', 'artist-credit': [{ name: n === 1 ? 'Artista Uno' : 'Artista 2' }], 'release-group': { id: 'rg' + n, 'first-release-date': '2020-05-01' },
      media: [{ position: 1, tracks: [1, 2, 3].map(t => ({ title: 'Bràno ' + n + t, length: 20000, position: t })) }] });
    const m = /\/release\/r(\d)/.exec(p); if (m) { r.end(JSON.stringify(rel(+m[1]))); return; }
    const q = u.searchParams.get('query') || '', n = /Album (\d)/.exec(q);
    r.end(JSON.stringify({ releases: n ? [{ id: 'r' + n[1], score: 100 }] : [] })); return;
  }
  if (p.startsWith('/caa/')) { r.setHeader('content-type', 'application/json'); if (/release\/r2/.test(p)) r.end(JSON.stringify({ images: [{ front: true, image: 'http://127.0.0.1:8765/cop/caa2.png', thumbnails: { 500: 'http://127.0.0.1:8765/cop/caa2.png' } }] })); else { r.statusCode = 404; r.end('{}'); } return; }
  if (p.startsWith('/itunes')) { r.setHeader('content-type', 'application/json'); r.end('{"results":[]}'); return; }
  if (p.startsWith('/cop/')) { r.setHeader('content-type', 'image/png'); r.end(fs.readFileSync(D + '/cop' + (p.length % 4) + '.png')); return; }
  if (st.audioGiu && p.startsWith('/audio/')) { r.destroy(); return; }
  const f = p.startsWith('/audio/') ? D + '/' + path.basename(p) : p.startsWith('/hls/') ? D + '/hls/' + path.basename(p) : null;
  if (!f || !fs.existsSync(f)) { r.statusCode = 404; r.end(); return; }
  const b = fs.readFileSync(f); r.setHeader('content-type', f.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : f.endsWith('.ts') ? 'video/mp2t' : 'audio/mpeg'); r.setHeader('accept-ranges', 'bytes');
  let da = 0, a = b.length - 1; const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
  if (m) { da = +m[1]; if (m[2]) a = +m[2]; if (da >= b.length) { r.writeHead(416); r.end(); return; } r.writeHead(206, { 'content-range': `bytes ${da}-${a}/${b.length}`, 'content-length': a - da + 1 }); } else r.writeHead(200, { 'content-length': b.length });
  if (!st.lento || !p.startsWith('/audio/')) { r.end(b.subarray(da, a + 1)); return; }
  let i = da; const g = setInterval(() => { if (st.audioGiu) { clearInterval(g); r.destroy(); return; } const e = Math.min(a + 1, i + Math.ceil(st.lento / 10)); r.write(b.subarray(i, e)); i = e; if (i > a) { clearInterval(g); r.end(); } }, 100); q.on('close', () => clearInterval(g));
}).listen(8765);
