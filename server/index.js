import http from 'http'; import { readFileSync, existsSync } from 'fs'; import { join, extname, dirname } from 'path'; import { fileURLToPath } from 'url'; import { brotliCompressSync, gzipSync, constants } from 'zlib'; import { createHash } from 'crypto'; import { WebSocketServer } from 'ws'; import { Room, MAXP, CAR_BYTES } from '../shared/room.js';
const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist'), PORT = process.env.PORT || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' }, files = new Map();
for (const f of ['index.html', 'game.js', 'style.css']) { const p = join(DIST, f); if (!existsSync(p)) { console.error('Missing dist/. Run "npm run build" first.'); process.exit(1); } const b = readFileSync(p); files.set('/' + f, { b, br: brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }), gz: gzipSync(b), type: TYPES[extname(f)], tag: '"' + createHash('sha1').update(b).digest('hex').slice(0, 16) + '"' }); }
const rooms = new Map(), code = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let c; do c = Array.from({ length: 4 }, () => A[Math.random() * A.length | 0]).join(''); while (rooms.has(c)); return c; };
const server = http.createServer((q, r) => {
  const u = (q.url || '/').split('?')[0]; if (u === '/healthz') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ ok: true, rooms: rooms.size })); }
  const f = files.get(u === '/' ? '/index.html' : u); if (!f || (q.method !== 'GET' && q.method !== 'HEAD')) { r.writeHead(404); return r.end('Not found'); }
  const h = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', vary: 'accept-encoding' }; if (q.headers['if-none-match'] === f.tag) { r.writeHead(304, h); return r.end(); }
  const ae = q.headers['accept-encoding'] || ''; let b = f.b; if (/\bbr\b/.test(ae)) { b = f.br; h['content-encoding'] = 'br'; } else if (/gzip/.test(ae)) { b = f.gz; h['content-encoding'] = 'gzip'; } h['content-length'] = b.length; r.writeHead(200, h); r.end(q.method === 'HEAD' ? undefined : b);
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, perMessageDeflate: false });
wss.on('connection', ws => {
  let room = null, me = null, tokens = 90, last = Date.now(); ws.alive = true; ws.on('pong', () => ws.alive = true); ws.on('error', () => { });
  const send = m => { if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(JSON.stringify(m)); }, bin = b => { if (ws.readyState === 1 && ws.bufferedAmount < 2e5) ws.send(b); };
  const leave = () => { if (room && me) { room.leave(me.id); if (!room.humans().length) rooms.delete(room.code); } room = me = null; };
  const enter = (r, m) => { leave(); const p = r.join(m.name, m.look, send, bin); if (!p) return send({ t: 'err', m: 'That lobby is full.' }); room = r; me = p; };
  ws.on('message', (d, isBin) => {
    const n = Date.now(); tokens = Math.min(90, tokens + (n - last) * .06); last = n; if (--tokens < 0) return; if (me?.gone) { room = me = null; }
    if (isBin) { if (room && me && d[0] === 1 && d.length <= 1 + MAXP * CAR_BYTES) room.state_(me, d); return; }
    let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') { if (me) me.seen = n; return send({ t: 'pong', c: +m.c || 0, s: n }); }
    if (m.t === 'list') return send({ t: 'list', rooms: [...rooms.values()].filter(r => r.pub).slice(0, 40).map(r => r.info()), online: wss.clients.size });
    if (m.t === 'quick') { const r = [...rooms.values()].filter(r => r.pub && r.humans().length < MAXP).sort((a, b) => (a.state === 'lobby' ? 0 : 1) - (b.state === 'lobby' ? 0 : 1) || b.humans().length - a.humans().length)[0]; if (r) return enter(r, m); m.t = 'create'; m.pub = true; }
    if (m.t === 'create') { if (rooms.size > 200) return send({ t: 'err', m: 'The server is full. Try again in a minute.' }); const c = code(), r = new Room(c, { pub: !!m.pub }); rooms.set(c, r); return enter(r, m); }
    if (m.t === 'join') { const r = rooms.get(String(m.code || '').toUpperCase()); return r ? enter(r, m) : send({ t: 'err', m: 'No lobby with that code. Check it with whoever sent it.' }); }
    if (m.t === 'leave') { leave(); return send({ t: 'left' }); }
    if (room && me) room.msg(me, m);
  });
  ws.on('close', leave);
});
setInterval(() => { for (const [c, r] of rooms) { try { r.tick(); } catch (e) { console.error('room', c, e); } if (!r.humans().length) rooms.delete(c); } }, 16);
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 20000);
server.listen(PORT, () => console.log('SHAMAL listening on', PORT));
