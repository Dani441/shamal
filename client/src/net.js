// Talks to the server over one WebSocket, or to a Room running right here for solo play.
import { Room } from '../../shared/room.js';
export class Net {
  constructor(on) { this.on = on; this.off = 0; this.rtt = 0; this.ws = null; this.local = null; this.clock = 0; }
  get canOnline() { return !!(window.SHAMAL_SERVER || (location.protocol.startsWith('http') && !window.SHAMAL_SOLO)); }
  get online() { return !!this.ws && this.ws.readyState === 1; }
  now() { return this.local ? this.clock : Date.now() + this.off; }
  connect() {
    if (this.online) return Promise.resolve(); this.local = null; if (this.ready) return this.ready; return this.ready = new Promise((ok, no) => {
      let u = window.SHAMAL_SERVER || (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'; let ws; try { ws = new WebSocket(u); } catch (e) { this.ready = null; return no(e); } ws.binaryType = 'arraybuffer'; const to = setTimeout(() => ws.close(), 60000); let up = false, best = 1e9;
      ws.onopen = () => { clearTimeout(to); up = true; this.ws = ws; const ping = () => { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', c: Date.now() })); }; ping(); setTimeout(ping, 250); setTimeout(ping, 600); this.iv = setInterval(ping, 2000); ok(); };
      ws.onmessage = e => { if (typeof e.data !== 'string') return this.on.bin?.(new DataView(e.data)); const m = JSON.parse(e.data); if (m.t === 'pong') { const n = Date.now(), r = n - m.c; this.rtt = this.rtt ? this.rtt * .7 + r * .3 : r; if (r <= best + 8) { best = Math.min(best, r); const o = m.s + r / 2 - n; this.off = Math.abs(o - this.off) > 200 ? o : this.off * .6 + o * .4; } else best += 1; return; } this.on.msg(m); };
      ws.onclose = () => { clearTimeout(to); clearInterval(this.iv); const w = this.ws === ws; if (w) this.ws = null; this.ready = null; if (!up) no(new Error('no server')); else if (w && !this.local) this.on.lost?.(); }; ws.onerror = () => { };
    });
  }
  solo(name, look, set) { this.close(); this.clock = Date.now(); const r = this.local = new Room('SOLO', { solo: true, now: () => this.clock }); Object.assign(r.set, set || {}); r.reroll(); this.me = r.join(name, look, m => queueMicrotask(() => this.local === r && this.on.msg(JSON.parse(JSON.stringify(m)))), b => this.on.bin?.(new DataView(b.buffer))); }
  tick(dt) { if (this.local) { this.clock += dt * 1000; this.local.tick(); } }
  send(m) { if (this.local) this.local.msg(this.me, m); else if (this.online) this.ws.send(JSON.stringify(m)); }
  bin(b) { if (this.local) this.local.state_(this.me, b); else if (this.online && this.ws.bufferedAmount < 30000) this.ws.send(b); }
  leave() { if (this.local) this.local = null; else this.send({ t: 'leave' }); }
  close() { if (this.ws) { const w = this.ws; this.ws = null; this.ready = null; w.close(); } }
}
